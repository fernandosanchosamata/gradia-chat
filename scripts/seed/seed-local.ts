import { existsSync, readFileSync } from 'node:fs';
import { dirname, isAbsolute, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createClient } from '@supabase/supabase-js';
import pg from 'pg';

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');

const TENANT_ALPHA = '11111111-1111-4111-8111-111111111111';
const TENANT_BETA = '22222222-2222-4222-8222-222222222222';
const ASSISTANT_ALPHA = 'a1111111-1111-4111-8111-111111111111';
const ASSISTANT_BETA = 'a2222222-2222-4222-8222-222222222222';
const CONNECTION_ALPHA = 'c1111111-1111-4111-8111-111111111111';
const CONNECTION_BETA = 'c2222222-2222-4222-8222-222222222222';

const syntheticUsers = [
  { email: 'admin.alpha@gradia.test', tenantId: TENANT_ALPHA, role: 'admin' as const },
  { email: 'operator.alpha@gradia.test', tenantId: TENANT_ALPHA, role: 'operator' as const },
  { email: 'admin.beta@gradia.test', tenantId: TENANT_BETA, role: 'admin' as const },
  { email: 'operator.beta@gradia.test', tenantId: TENANT_BETA, role: 'operator' as const },
];

const platformAdminEmail = 'superadmin@gradia.test';

function loadLocalEnvironment(): void {
  if (process.env.NODE_ENV === 'production') return;

  const explicit = process.env.GRADIA_ENV_FILE;
  const candidates = explicit
    ? [resolve(repoRoot, explicit)]
    : [join(repoRoot, '.env.local'), join(repoRoot, '.env')];

  for (const candidate of candidates) {
    if (existsSync(candidate)) {
      process.loadEnvFile(candidate);
      return;
    }
  }
}

function requireEnv(name: string): string {
  const value = process.env[name]?.trim();
  if (!value) throw new Error(`Falta la variable de entorno obligatoria ${name}`);
  return value;
}

function isLocalHost(hostname: string): boolean {
  return hostname === '127.0.0.1' || hostname === 'localhost' || hostname === '::1';
}

function sslFor(connectionString: string): pg.ClientConfig['ssl'] {
  const hostname = new URL(connectionString).hostname;
  if (isLocalHost(hostname)) return false;
  const caPath = process.env.MIGRATION_DATABASE_CA_PATH?.trim();
  if (!caPath) return { rejectUnauthorized: true };
  const resolvedCaPath = isAbsolute(caPath) ? caPath : resolve(repoRoot, caPath);
  try {
    return { rejectUnauthorized: true, ca: readFileSync(resolvedCaPath, 'utf8') };
  } catch {
    throw new Error('No se pudo leer MIGRATION_DATABASE_CA_PATH');
  }
}

async function ensureAuthUsers(): Promise<Map<string, string>> {
  const url = requireEnv('SUPABASE_URL');
  const serviceRoleKey = requireEnv('SUPABASE_SERVICE_ROLE_KEY');
  const password = requireEnv('SEED_SYNTHETIC_PASSWORD');

  if (password.length < 24) {
    throw new Error('SEED_SYNTHETIC_PASSWORD debe tener al menos 24 caracteres para el entorno local');
  }

  const admin = createClient(url, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  const usersByEmail = new Map<string, string>();
  let page = 1;

  for (;;) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 1000 });
    if (error) throw new Error(`No se pudieron listar usuarios Auth: ${error.message}`);
    for (const user of data.users) {
      if (user.email) usersByEmail.set(user.email.toLowerCase(), user.id);
    }
    if (data.users.length < 1000) break;
    page += 1;
  }

  const emails = [...syntheticUsers.map((user) => user.email), platformAdminEmail];

  for (const email of emails) {
    const existingId = usersByEmail.get(email.toLowerCase());
    if (existingId) {
      const { error } = await admin.auth.admin.updateUserById(existingId, {
        password,
        email_confirm: true,
        user_metadata: { synthetic: true, purpose: 'gradia-local-seed' },
      });
      if (error) throw new Error(`No se pudo actualizar el usuario sintético ${email}: ${error.message}`);
      continue;
    }

    const { data, error } = await admin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: { synthetic: true, purpose: 'gradia-local-seed' },
    });
    if (error || !data.user) {
      throw new Error(`No se pudo crear el usuario sintético ${email}: ${error?.message ?? 'sin usuario'}`);
    }
    usersByEmail.set(email.toLowerCase(), data.user.id);
  }

  const ids = new Map<string, string>();
  for (const email of emails) {
    const id = usersByEmail.get(email.toLowerCase());
    if (!id) throw new Error(`No se resolvió el ID sintético para ${email}`);
    ids.set(email, id);
  }
  return ids;
}

async function seedDatabase(userIds: Map<string, string>): Promise<void> {
  const connectionString = process.env.MIGRATION_DATABASE_URL?.trim() || process.env.DB_URL?.trim();
  if (!connectionString) {
    throw new Error('Define MIGRATION_DATABASE_URL (o DB_URL en local) para sembrar datos');
  }

  const hostname = new URL(connectionString).hostname;
  if (!isLocalHost(hostname) && process.env.ALLOW_SYNTHETIC_SEED !== '1') {
    throw new Error(
      'El seed solo se ejecuta en una base local; para un entorno sintético remoto define ALLOW_SYNTHETIC_SEED=1',
    );
  }

  const client = new pg.Client({
    connectionString,
    application_name: 'gradia-synthetic-seed',
    ssl: sslFor(connectionString),
  });

  await client.connect();
  try {
    await client.query('begin');
    await client.query('set local role gradia_provisioner');

    await client.query(
      `insert into app.tenants (id, name, status)
       values ($1, $2, 'active'), ($3, $4, 'active')
       on conflict (id) do update set name = excluded.name, status = excluded.status`,
      [
        TENANT_ALPHA,
        'Negocio Sintético Alfa',
        TENANT_BETA,
        'Negocio Sintético Beta',
      ],
    );

    await client.query(
      `insert into app.assistants (
         id, tenant_id, name, language, business_name, business_description,
         business_activity, business_goal, tone, formality, response_length,
         use_emojis, custom_instructions, enabled
       ) values
         ($1, $2, 'Asistente Alfa', 'es', 'Almacén Alfa (sintético)',
          'Negocio sintético de artículos de oficina para pruebas locales.',
          'Venta de artículos de oficina', 'Ayudar a elegir productos y resolver dudas',
          'cercano', 'neutral', 'breve', true,
          'Datos sintéticos; no usar información real.', false),
         ($3, $4, 'Asistente Beta', 'en', 'Beta Studio (synthetic)',
          'Synthetic design studio used for local multi-tenant tests.',
          'Design services', 'Explain services and availability',
          'formal', 'formal', 'detallada', false,
          'Synthetic data only; never use real customer information.', false)
       on conflict (tenant_id) do update set
         name = excluded.name,
         language = excluded.language,
         business_name = excluded.business_name,
         business_description = excluded.business_description,
         business_activity = excluded.business_activity,
         business_goal = excluded.business_goal,
         tone = excluded.tone,
         formality = excluded.formality,
         response_length = excluded.response_length,
         use_emojis = excluded.use_emojis,
         custom_instructions = excluded.custom_instructions,
         enabled = excluded.enabled,
         config_revision = assistants.config_revision + 1`,
      [ASSISTANT_ALPHA, TENANT_ALPHA, ASSISTANT_BETA, TENANT_BETA],
    );

    await client.query(
      `insert into app.channel_connections (
         id, tenant_id, assistant_id, channel, provider,
         external_connection_key, external_account_id, credential_ref, status
       )
       select $1, $2, a.id, 'whatsapp', 'zernio',
              'synthetic-alpha-connection', 'synthetic-account-alpha',
              'local-synthetic-ref:alpha:v1', 'disabled'
       from app.assistants a where a.tenant_id = $2
       on conflict (tenant_id) do update set
         assistant_id = excluded.assistant_id,
         external_connection_key = excluded.external_connection_key,
         external_account_id = excluded.external_account_id,
         credential_ref = excluded.credential_ref,
         status = excluded.status,
         config_revision = channel_connections.config_revision + 1`,
      [CONNECTION_ALPHA, TENANT_ALPHA],
    );

    await client.query(
      `insert into app.channel_connections (
         id, tenant_id, assistant_id, channel, provider,
         external_connection_key, external_account_id, credential_ref, status
       )
       select $1, $2, a.id, 'whatsapp', 'zernio',
              'synthetic-beta-connection', 'synthetic-account-beta',
              'local-synthetic-ref:beta:v1', 'disabled'
       from app.assistants a where a.tenant_id = $2
       on conflict (tenant_id) do update set
         assistant_id = excluded.assistant_id,
         external_connection_key = excluded.external_connection_key,
         external_account_id = excluded.external_account_id,
         credential_ref = excluded.credential_ref,
         status = excluded.status,
         config_revision = channel_connections.config_revision + 1`,
      [CONNECTION_BETA, TENANT_BETA],
    );

    for (const user of syntheticUsers) {
      const userId = userIds.get(user.email);
      if (!userId) throw new Error(`Falta el usuario sintético ${user.email}`);
      await client.query(
        `insert into app.tenant_members (tenant_id, user_id, role, status)
         values ($1, $2, $3, 'active')
         on conflict (user_id) do update set
           tenant_id = excluded.tenant_id,
           role = excluded.role,
           status = excluded.status`,
        [user.tenantId, userId, user.role],
      );
    }

    const platformAdminId = userIds.get(platformAdminEmail);
    if (!platformAdminId) throw new Error('Falta el superadministrador sintético');
    await client.query(
      `insert into app.platform_admins (user_id, status)
       values ($1, 'active')
       on conflict (user_id) do update set status = excluded.status`,
      [platformAdminId],
    );

    await client.query('commit');
    console.log(
      `Seed sintético aplicado: 2 negocios, ${syntheticUsers.length} miembros, 1 platform_admin, 2 asistentes y 2 conexiones deshabilitadas`,
    );
  } catch (error) {
    await client.query('rollback').catch(() => undefined);
    throw error;
  } finally {
    await client.end();
  }
}

async function main(): Promise<void> {
  loadLocalEnvironment();
  if (process.env.NODE_ENV === 'production') {
    throw new Error('El seed sintético no se ejecuta con NODE_ENV=production');
  }

  const userIds = await ensureAuthUsers();
  await seedDatabase(userIds);
}

main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : 'error desconocido';
  console.error(`Seed fallido: ${message}`);
  process.exitCode = 1;
});
