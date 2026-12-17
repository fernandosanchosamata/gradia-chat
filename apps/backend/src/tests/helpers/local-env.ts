import { createClient } from '@supabase/supabase-js';
import pg from 'pg';
import { loadConfig } from '../../config/config.js';
import type { AppConfig } from '../../config/config.js';
import { loadLocalEnvironment } from '../../config/load-env.js';

export const TENANT_ALPHA = '11111111-1111-4111-8111-111111111111';
export const TENANT_BETA = '22222222-2222-4222-8222-222222222222';

export const SYNTHETIC_ACCOUNTS = {
  adminAlpha: { email: 'admin.alpha@gradia.test', tenantId: TENANT_ALPHA, role: 'admin' },
  operatorAlpha: { email: 'operator.alpha@gradia.test', tenantId: TENANT_ALPHA, role: 'operator' },
  adminBeta: { email: 'admin.beta@gradia.test', tenantId: TENANT_BETA, role: 'admin' },
  operatorBeta: { email: 'operator.beta@gradia.test', tenantId: TENANT_BETA, role: 'operator' },
  platformAdmin: { email: 'superadmin@gradia.test', role: 'platform_admin' },
} as const;

export type SyntheticAccount = (typeof SYNTHETIC_ACCOUNTS)[keyof typeof SYNTHETIC_ACCOUNTS];

export function loadIntegrationConfig(): AppConfig {
  loadLocalEnvironment();
  return loadConfig(process.env);
}

export function requireIntegrationEnv(name: string): string {
  loadLocalEnvironment();
  const value = process.env[name]?.trim();
  if (!value) {
    throw new Error(
      `Falta ${name}. La prueba de integración requiere el stack local autorizado y .env.local (ver .env.example).`,
    );
  }
  return value;
}

export function getSeedPassword(): string {
  return requireIntegrationEnv('SEED_SYNTHETIC_PASSWORD');
}

function sslForUrl(connectionString: string): pg.ClientConfig['ssl'] {
  const hostname = new URL(connectionString).hostname;
  const local = hostname === '127.0.0.1' || hostname === 'localhost' || hostname === '::1';
  return local ? false : { rejectUnauthorized: true };
}

export function createAdminPool(): pg.Pool {
  const connectionString = requireIntegrationEnv('MIGRATION_DATABASE_URL');
  return new pg.Pool({
    connectionString,
    ssl: sslForUrl(connectionString),
    max: 4,
    application_name: 'gradia-tests-admin',
  });
}

export function createRuntimeClient(): pg.Client {
  const connectionString = requireIntegrationEnv('DATABASE_URL');
  return new pg.Client({
    connectionString,
    ssl: sslForUrl(connectionString),
    application_name: 'gradia-tests-runtime',
  });
}

export function createRuntimePool(max = 4): pg.Pool {
  const connectionString = requireIntegrationEnv('DATABASE_URL');
  return new pg.Pool({
    connectionString,
    ssl: sslForUrl(connectionString),
    max,
    application_name: 'gradia-tests-runtime-pool',
  });
}

export interface SignedInSyntheticUser {
  userId: string;
  accessToken: string;
}

export async function signInSynthetic(account: SyntheticAccount): Promise<SignedInSyntheticUser> {
  const url = requireIntegrationEnv('SUPABASE_URL');
  const anonKey = requireIntegrationEnv('SUPABASE_ANON_KEY');
  const password = getSeedPassword();
  const client = createClient(url, anonKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });

  const { data, error } = await client.auth.signInWithPassword({
    email: account.email,
    password,
  });
  if (error || !data.session || !data.user) {
    throw new Error(`No se pudo iniciar sesión con el usuario sintético ${account.email}`);
  }
  return { userId: data.user.id, accessToken: data.session.access_token };
}

export async function expectInvalidPasswordRejected(account: SyntheticAccount): Promise<void> {
  const url = requireIntegrationEnv('SUPABASE_URL');
  const anonKey = requireIntegrationEnv('SUPABASE_ANON_KEY');
  const client = createClient(url, anonKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  const { data, error } = await client.auth.signInWithPassword({
    email: account.email,
    password: `wrong-${'x'.repeat(24)}`,
  });
  if (!error && data.session) {
    throw new Error('Supabase Auth aceptó una contraseña inválida en el entorno local');
  }
}

export async function userIdByEmail(pool: pg.Pool, email: string): Promise<string> {
  const result = await pool.query<{ id: string }>(
    'select id from auth.users where lower(email) = lower($1) limit 1',
    [email],
  );
  const row = result.rows[0];
  if (!row) throw new Error(`No existe el usuario sintético ${email}; ejecuta el seed local`);
  return row.id;
}
