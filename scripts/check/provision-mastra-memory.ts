import { existsSync, readFileSync } from 'node:fs';
import { dirname, isAbsolute, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { PostgresStore } from '@mastra/pg';
import pg from 'pg';

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');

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

function isLocalHost(hostname: string): boolean {
  return hostname === '127.0.0.1' || hostname === 'localhost' || hostname === '::1';
}

function buildSslConfig(connectionString: string): pg.ClientConfig['ssl'] | boolean {
  const hostname = new URL(connectionString).hostname;
  const mode = process.env.MIGRATION_DATABASE_SSL?.trim();
  if (mode === 'disable') {
    if (!isLocalHost(hostname)) {
      throw new Error('MIGRATION_DATABASE_SSL=disable solo se admite para bases locales');
    }
    return false;
  }
  if (mode === 'verify-full' || !isLocalHost(hostname)) {
    const caPath = process.env.MIGRATION_DATABASE_CA_PATH?.trim();
    if (!caPath) return { rejectUnauthorized: true };
    const resolvedPath = isAbsolute(caPath) ? caPath : resolve(repoRoot, caPath);
    return { rejectUnauthorized: true, ca: readFileSync(resolvedPath, 'utf8') };
  }
  return false;
}

async function main(): Promise<void> {
  loadLocalEnvironment();
  const connectionString =
    process.env.MIGRATION_DATABASE_URL?.trim() || process.env.DB_URL?.trim();
  if (!connectionString) {
    throw new Error('Define MIGRATION_DATABASE_URL (o DB_URL en local) para provisionar Mastra');
  }
  const ssl = buildSslConfig(connectionString);
  const pool = new pg.Pool({
    connectionString,
    ssl: ssl === false ? false : ssl,
    max: 1,
    application_name: 'gradia-mastra-memory-provisioner',
  });

  try {
    const store = new PostgresStore({
      id: 'gradia-mastra-memory-provisioner',
      pool,
      schemaName: 'app_mastra',
    });
    await store.init();

    const client = await pool.connect();
    try {
      await client.query('revoke all on schema app_mastra from public');
      await client.query('grant usage on schema app_mastra to gradia_runtime, gradia_provisioner');
      await client.query('revoke all on all tables in schema app_mastra from public');
      await client.query('revoke all on all sequences in schema app_mastra from public');
      await client.query(
        'grant select, insert, update, delete on all tables in schema app_mastra to gradia_runtime, gradia_provisioner',
      );
      await client.query(
        'grant usage, select on all sequences in schema app_mastra to gradia_runtime, gradia_provisioner',
      );
      for (const role of ['anon', 'authenticated', 'service_role']) {
        const exists = await client.query('select 1 from pg_roles where rolname = $1', [role]);
        if (exists.rowCount === 1) {
          await client.query(`revoke all on schema app_mastra from ${role}`);
          await client.query(`revoke all on all tables in schema app_mastra from ${role}`);
          await client.query(`revoke all on all sequences in schema app_mastra from ${role}`);
        }
      }
    } finally {
      client.release();
    }
  } finally {
    await pool.end();
  }

  console.log('Mastra PostgresStore provisionado en esquema app_mastra');
}

main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : 'error desconocido';
  console.error(`Provisión Mastra fallida: ${message}`);
  process.exitCode = 1;
});
