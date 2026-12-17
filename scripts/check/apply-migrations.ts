import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, isAbsolute, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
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

function requireEnv(name: string): string {
  const value = process.env[name]?.trim();
  if (!value) throw new Error(`Falta la variable de entorno obligatoria ${name}`);
  return value;
}

function isLocalHost(hostname: string): boolean {
  return hostname === '127.0.0.1' || hostname === 'localhost' || hostname === '::1';
}

function buildSslConfig(connectionString: string): pg.ClientConfig['ssl'] {
  const mode = process.env.MIGRATION_DATABASE_SSL?.trim();
  let hostname = '';
  try {
    hostname = new URL(connectionString).hostname;
  } catch {
    throw new Error('MIGRATION_DATABASE_URL no es una URL válida');
  }

  if (mode === 'disable') {
    if (!isLocalHost(hostname)) {
      throw new Error('MIGRATION_DATABASE_SSL=disable solo se admite para bases locales');
    }
    return false;
  }

  if (mode === 'verify-full' || !isLocalHost(hostname)) {
    const caPath = process.env.MIGRATION_DATABASE_CA_PATH?.trim();
    if (!caPath) return { rejectUnauthorized: true };
    const resolvedCaPath = isAbsolute(caPath) ? caPath : resolve(repoRoot, caPath);
    try {
      return { rejectUnauthorized: true, ca: readFileSync(resolvedCaPath, 'utf8') };
    } catch {
      throw new Error('No se pudo leer MIGRATION_DATABASE_CA_PATH');
    }
  }

  return false;
}

function quoteLiteral(value: string): string {
  return `'${value.replaceAll("'", "''")}'`;
}

async function ensureLedger(client: pg.Client): Promise<void> {
  await client.query('create schema if not exists app_internal');
  await client.query('revoke all on schema app_internal from public');
  await client.query(`
    create table if not exists app_internal.schema_migrations (
      version text primary key,
      checksum text not null,
      applied_at timestamptz not null default now()
    )
  `);
  await client.query('revoke all on app_internal.schema_migrations from public');
}

async function main(): Promise<void> {
  loadLocalEnvironment();

  const connectionString = process.env.MIGRATION_DATABASE_URL?.trim() || process.env.DB_URL?.trim();
  if (!connectionString) {
    throw new Error('Define MIGRATION_DATABASE_URL (o DB_URL en local) para aplicar migraciones');
  }

  const client = new pg.Client({
    connectionString,
    application_name: 'gradia-migrator',
    ssl: buildSslConfig(connectionString),
  });

  await client.connect();
  let lockAcquired = false;

  try {
    await client.query("select pg_advisory_lock(hashtextextended('gradia:schema_migrations', 0))");
    lockAcquired = true;
    await ensureLedger(client);

    const migrationsDir = join(repoRoot, 'supabase', 'migrations');
    const files = readdirSync(migrationsDir)
      .filter((file) => file.endsWith('.sql'))
      .sort((a, b) => a.localeCompare(b));

    if (files.length === 0) {
      throw new Error('No hay migraciones en supabase/migrations');
    }

    const applied = await client.query<{ version: string; checksum: string }>(
      'select version, checksum from app_internal.schema_migrations order by version',
    );
    const appliedByVersion = new Map(applied.rows.map((row) => [row.version, row.checksum]));

    const pending: string[] = [];

    for (const file of files) {
      const sql = readFileSync(join(migrationsDir, file), 'utf8');
      const checksum = createHash('sha256').update(sql).digest('hex');
      const previousChecksum = appliedByVersion.get(file);

      if (previousChecksum && previousChecksum !== checksum) {
        throw new Error(
          `La migración ya aplicada ${file} cambió de contenido; crea una migración nueva en lugar de editarla`,
        );
      }
      if (!previousChecksum) pending.push(file);
    }

    for (const file of pending) {
      const sql = readFileSync(join(migrationsDir, file), 'utf8');
      const checksum = createHash('sha256').update(sql).digest('hex');

      await client.query('begin');
      try {
        await client.query(sql);
        await client.query(
          'insert into app_internal.schema_migrations (version, checksum) values ($1, $2)',
          [file, checksum],
        );
        await client.query('commit');
        console.log(`Aplicada: ${file}`);
      } catch (error) {
        await client.query('rollback');
        const message = error instanceof Error ? error.message : 'error desconocido';
        throw new Error(`No se pudo aplicar ${file}: ${message}`);
      }
    }

    const runtimePassword = process.env.LOCAL_RUNTIME_DB_PASSWORD?.trim();
    if (runtimePassword) {
      if (process.env.NODE_ENV === 'production') {
        throw new Error('LOCAL_RUNTIME_DB_PASSWORD no se admite en producción');
      }
      await client.query(
        `alter role gradia_runtime with login password ${quoteLiteral(runtimePassword)}`,
      );
      console.log('Rol gradia_runtime actualizado para el entorno local');
    }

    console.log(
      pending.length === 0
        ? 'Migraciones al día; no había migraciones pendientes'
        : `Migraciones aplicadas: ${pending.length}`,
    );
  } finally {
    if (lockAcquired) {
      await client.query("select pg_advisory_unlock(hashtextextended('gradia:schema_migrations', 0))");
    }
    await client.end();
  }
}

main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : 'error desconocido';
  console.error(`Migración fallida: ${message}`);
  process.exitCode = 1;
});
