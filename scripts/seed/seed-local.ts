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

interface SyntheticCatalogItem {
  id: string;
  tenantId: string;
  kind: 'product' | 'service';
  name: string;
  description: string;
  priceAmount: string | null;
  currency: string;
  commercialConditions: string;
  active: boolean;
  visibility: 'public' | 'internal';
}

interface SyntheticCatalogVariant {
  id: string;
  tenantId: string;
  itemId: string;
  name: string;
  publicLabel: string | null;
  description: string;
  priceAmount: string | null;
  active: boolean;
  visibility: 'public' | 'internal';
}

const syntheticCatalogItems: SyntheticCatalogItem[] = [
  {
    id: 'd1111111-1111-4111-8111-111111111101',
    tenantId: TENANT_ALPHA,
    kind: 'product',
    name: 'Cuaderno ecológico A5',
    description: 'Cuaderno sintético de tapa reciclada para pruebas locales.',
    priceAmount: '12.5000',
    currency: 'PEN',
    commercialConditions: 'Precio sintético de prueba; no incluye envío ni descuentos.',
    active: true,
    visibility: 'public',
  },
  {
    id: 'd1111111-1111-4111-8111-111111111102',
    tenantId: TENANT_ALPHA,
    kind: 'service',
    name: 'Plan de suministros de oficina',
    description: 'Plan sintético de reposición mensual para oficina.',
    priceAmount: '99.0000',
    currency: 'PEN',
    commercialConditions: 'Condiciones sintéticas de prueba; no conceden descuentos ni disponibilidad.',
    active: true,
    visibility: 'public',
  },
  {
    id: 'd1111111-1111-4111-8111-111111111103',
    tenantId: TENANT_ALPHA,
    kind: 'product',
    name: 'Producto descontinuado de prueba',
    description: 'Producto inactivo que no debe ofrecerse.',
    priceAmount: '5.0000',
    currency: 'PEN',
    commercialConditions: 'Condición sintética de producto inactivo.',
    active: false,
    visibility: 'public',
  },
  {
    id: 'd1111111-1111-4111-8111-111111111104',
    tenantId: TENANT_ALPHA,
    kind: 'service',
    name: 'Servicio interno de prueba',
    description: 'Servicio interno que no debe ofrecerse públicamente.',
    priceAmount: '75.0000',
    currency: 'PEN',
    commercialConditions: 'Uso interno sintético.',
    active: true,
    visibility: 'internal',
  },
  {
    id: 'd1111111-1111-4111-8111-111111111105',
    tenantId: TENANT_ALPHA,
    kind: 'product',
    name: 'Muestra de papel reciclado',
    description: 'Muestra sintética de papel reciclado para pruebas locales.',
    priceAmount: '0.0000',
    currency: 'PEN',
    commercialConditions: 'Muestra sintética sin costo; el importe cero es un precio informado.',
    active: true,
    visibility: 'public',
  },
  {
    id: 'd2222222-2222-4222-8222-222222222201',
    tenantId: TENANT_BETA,
    kind: 'service',
    name: 'Diseño de identidad visual',
    description: 'Servicio sintético de identidad visual para pruebas locales.',
    priceAmount: '500.0000',
    currency: 'USD',
    commercialConditions: 'Condiciones sintéticas de estudio; no incluyen impuestos ni descuentos.',
    active: true,
    visibility: 'public',
  },
  {
    id: 'd2222222-2222-4222-8222-222222222202',
    tenantId: TENANT_BETA,
    kind: 'product',
    name: 'Plantilla de presentaciones',
    description: 'Plantilla sintética editable para presentaciones.',
    priceAmount: '25.0000',
    currency: 'USD',
    commercialConditions: 'Licencia sintética de prueba; no permite reventa.',
    active: true,
    visibility: 'public',
  },
  {
    id: 'd2222222-2222-4222-8222-222222222203',
    tenantId: TENANT_BETA,
    kind: 'service',
    name: 'Servicio interno de estudio',
    description: 'Servicio interno que no debe ofrecerse públicamente.',
    priceAmount: '900.0000',
    currency: 'USD',
    commercialConditions: 'Uso interno sintético.',
    active: true,
    visibility: 'internal',
  },
];

const syntheticCatalogVariants: SyntheticCatalogVariant[] = [
  {
    id: 'e1111111-1111-4111-8111-111111111201',
    tenantId: TENANT_ALPHA,
    itemId: 'd1111111-1111-4111-8111-111111111102',
    name: 'Básico',
    publicLabel: 'Plan Básico',
    description: 'Incluye papelería esencial sintética.',
    priceAmount: '49.0000',
    active: true,
    visibility: 'public',
  },
  {
    id: 'e1111111-1111-4111-8111-111111111202',
    tenantId: TENANT_ALPHA,
    itemId: 'd1111111-1111-4111-8111-111111111102',
    name: 'Ampliado',
    publicLabel: 'Plan Ampliado',
    description: 'Incluye papelería y cuadernos sintéticos.',
    priceAmount: '89.0000',
    active: true,
    visibility: 'public',
  },
  {
    id: 'e1111111-1111-4111-8111-111111111203',
    tenantId: TENANT_ALPHA,
    itemId: 'd1111111-1111-4111-8111-111111111102',
    name: 'Plan interno especializado',
    publicLabel: 'Plan Especializado',
    description: 'Proyección pública de un plan interno sintético.',
    priceAmount: '129.0000',
    active: true,
    visibility: 'internal',
  },
  {
    id: 'e1111111-1111-4111-8111-111111111204',
    tenantId: TENANT_ALPHA,
    itemId: 'd1111111-1111-4111-8111-111111111102',
    name: 'Plan Descontinuado',
    publicLabel: 'Plan Descontinuado',
    description: 'Variante inactiva de prueba.',
    priceAmount: '39.0000',
    active: false,
    visibility: 'public',
  },
  {
    id: 'e1111111-1111-4111-8111-111111111205',
    tenantId: TENANT_ALPHA,
    itemId: 'd1111111-1111-4111-8111-111111111102',
    name: 'Plan a medida',
    publicLabel: 'Plan a Medida',
    description: 'Precio sintético pendiente de cotización.',
    priceAmount: null,
    active: true,
    visibility: 'public',
  },
  {
    id: 'e1111111-1111-4111-8111-111111111206',
    tenantId: TENANT_ALPHA,
    itemId: 'd1111111-1111-4111-8111-111111111102',
    name: 'Borrador interno sin proyección',
    publicLabel: null,
    description: 'No debe ofrecerse.',
    priceAmount: '10.0000',
    active: true,
    visibility: 'internal',
  },
  {
    id: 'e2222222-2222-4222-8222-222222222301',
    tenantId: TENANT_BETA,
    itemId: 'd2222222-2222-4222-8222-222222222201',
    name: 'Esencial',
    publicLabel: 'Esencial',
    description: 'Paquete sintético esencial.',
    priceAmount: '350.0000',
    active: true,
    visibility: 'public',
  },
  {
    id: 'e2222222-2222-4222-8222-222222222302',
    tenantId: TENANT_BETA,
    itemId: 'd2222222-2222-4222-8222-222222222201',
    name: 'Integral',
    publicLabel: 'Integral',
    description: 'Paquete sintético integral.',
    priceAmount: '750.0000',
    active: true,
    visibility: 'public',
  },
  {
    id: 'e2222222-2222-4222-8222-222222222303',
    tenantId: TENANT_BETA,
    itemId: 'd2222222-2222-4222-8222-222222222201',
    name: 'Integral legado',
    publicLabel: 'Integral legado',
    description: 'Variante inactiva de prueba.',
    priceAmount: '200.0000',
    active: false,
    visibility: 'public',
  },
];

interface SyntheticKnowledgeDocument {
  id: string;
  tenantId: string;
  title: string;
  content: string;
  active: boolean;
}

const syntheticKnowledgeDocuments: SyntheticKnowledgeDocument[] = [
  {
    id: 'f1111111-1111-4111-8111-111111111101',
    tenantId: TENANT_ALPHA,
    title: 'Horario y atención',
    content:
      '## Horario de atención\nAtendemos de lunes a viernes de 9:00 a 18:00 y sábados de 9:00 a 13:00.\n\n## Preguntas frecuentes\n¿Atienden los sábados? Sí, de 9:00 a 13:00.\n¿Puedo escribir fuera de horario? Sí, responderemos en el siguiente horario de atención.',
    active: true,
  },
  {
    id: 'f1111111-1111-4111-8111-111111111102',
    tenantId: TENANT_ALPHA,
    title: 'Envíos y entregas',
    content:
      '## Envíos a domicilio\nLos pedidos se entregan en un plazo de 24 horas hábiles en la ciudad.\n\n## Preguntas frecuentes\n¿Cuánto tarda un envío? El envío a domicilio se entrega en 24 horas hábiles.\n¿Hacen envíos fuera de la ciudad? Consulta disponibilidad con atención humana.',
    active: true,
  },
  {
    id: 'f1111111-1111-4111-8111-111111111103',
    tenantId: TENANT_ALPHA,
    title: 'Promoción antigua',
    content:
      'Promoción antigua inactiva con 50% de descuento solo para pruebas. Este documento no debe recuperarse.',
    active: false,
  },
  {
    id: 'f2222222-2222-4222-8222-222222222201',
    tenantId: TENANT_BETA,
    title: 'Design process',
    content:
      '## Design process\nWe begin with a discovery interview, then a concept workshop and a visual identity proposal.\n\n## Frequently asked questions\nHow long does the process take? The visual identity process takes four weeks.\nWhat does the proposal include? It includes a logo, color palette and basic brand guide.',
    active: true,
  },
  {
    id: 'f2222222-2222-4222-8222-222222222202',
    tenantId: TENANT_BETA,
    title: 'Studio conditions',
    content:
      '## Studio hours\nWe work Monday to Thursday from 10:00 to 17:00.\n\n## Revisions\nEach proposal includes two revision rounds.',
    active: true,
  },
];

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

    for (const item of syntheticCatalogItems) {
      await client.query(
        `insert into app.catalog_items (
           id, tenant_id, kind, name, description, price_amount, currency,
           commercial_conditions, active, visibility
         ) values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
         on conflict (id) do update set
           tenant_id = excluded.tenant_id,
           kind = excluded.kind,
           name = excluded.name,
           description = excluded.description,
           price_amount = excluded.price_amount,
           currency = excluded.currency,
           commercial_conditions = excluded.commercial_conditions,
           active = excluded.active,
           visibility = excluded.visibility`,
        [
          item.id,
          item.tenantId,
          item.kind,
          item.name,
          item.description,
          item.priceAmount,
          item.currency,
          item.commercialConditions,
          item.active,
          item.visibility,
        ],
      );
    }

    for (const variant of syntheticCatalogVariants) {
      await client.query(
        `insert into app.catalog_variants (
           id, tenant_id, item_id, name, public_label, description, price_amount,
           active, visibility
         ) values ($1, $2, $3, $4, $5, $6, $7, $8, $9)
         on conflict (id) do update set
           tenant_id = excluded.tenant_id,
           item_id = excluded.item_id,
           name = excluded.name,
           public_label = excluded.public_label,
           description = excluded.description,
           price_amount = excluded.price_amount,
           active = excluded.active,
           visibility = excluded.visibility`,
        [
          variant.id,
          variant.tenantId,
          variant.itemId,
          variant.name,
          variant.publicLabel,
          variant.description,
          variant.priceAmount,
          variant.active,
          variant.visibility,
        ],
      );
    }

    for (const document of syntheticKnowledgeDocuments) {
      await client.query(
        `insert into app.knowledge_documents (
           id, tenant_id, title, content, active, content_revision, indexed_revision,
           index_status, indexed_at, index_error_code
         ) values ($1, $2, $3, $4, $5, 1, null, $6, null, null)
         on conflict (id) do nothing`,
        [
          document.id,
          document.tenantId,
          document.title,
          document.content,
          document.active,
          document.active ? 'pending' : 'inactive',
        ],
      );
      if (document.active) {
        await client.query(
          `insert into app.jobs (
             tenant_id, kind, dedupe_key, document_id, document_revision, status
           ) values ($1, 'index_document', $2, $3, 1, 'pending')
           on conflict (tenant_id, dedupe_key) do nothing`,
          [document.tenantId, `index_document:${document.id}:1`, document.id],
        );
      }
    }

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
      `Seed sintético aplicado: 2 negocios, ${syntheticUsers.length} miembros, 1 platform_admin, 2 asistentes, 2 conexiones deshabilitadas, ${syntheticCatalogItems.length} ítems de catálogo, ${syntheticCatalogVariants.length} variantes y ${syntheticKnowledgeDocuments.length} documentos de conocimiento (${syntheticKnowledgeDocuments.filter((document) => document.active).length} activos)`,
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
