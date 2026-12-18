import { existsSync, readFileSync } from 'node:fs';
import { dirname, isAbsolute, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { PgVector } from '@mastra/pg';
import pg from 'pg';
import {
  KNOWLEDGE_EMBEDDING_DIMENSIONS,
  KNOWLEDGE_VECTOR_INDEX,
  KNOWLEDGE_VECTOR_METRIC,
  KNOWLEDGE_VECTOR_SCHEMA,
} from '../../apps/backend/src/modules/knowledge/knowledge-contracts.js';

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
    throw new Error('Define MIGRATION_DATABASE_URL (o DB_URL en local) para provisionar PgVector');
  }
  const ssl = buildSslConfig(connectionString);

  const vector = new PgVector({
    id: 'gradia-knowledge-vector-provisioner',
    connectionString,
    schemaName: KNOWLEDGE_VECTOR_SCHEMA,
    ssl: ssl === false ? false : ssl,
    pgPoolOptions: { max: 1, application_name: 'gradia-knowledge-vector-provisioner' },
  });
  try {
    await vector.createIndex({
      indexName: KNOWLEDGE_VECTOR_INDEX,
      dimension: KNOWLEDGE_EMBEDDING_DIMENSIONS,
      metric: KNOWLEDGE_VECTOR_METRIC,
      indexConfig: { type: 'hnsw', hnsw: { m: 16, efConstruction: 64 } },
      metadataIndexes: ['tenantId', 'documentId', 'revision'],
    });
  } finally {
    await vector.disconnect();
  }

  const client = new pg.Client({
    connectionString,
    ssl: ssl === false ? false : ssl,
    application_name: 'gradia-knowledge-vector-grants',
  });
  await client.connect();
  try {
    await client.query(`revoke all on schema ${KNOWLEDGE_VECTOR_SCHEMA} from public`);
    await client.query(
      `grant usage on schema ${KNOWLEDGE_VECTOR_SCHEMA} to gradia_runtime, gradia_provisioner`,
    );
    await client.query(
      `revoke all on all tables in schema ${KNOWLEDGE_VECTOR_SCHEMA} from public`,
    );
    await client.query(
      `grant select, insert, update, delete on all tables in schema ${KNOWLEDGE_VECTOR_SCHEMA} to gradia_runtime`,
    );
    await client.query(
      `grant usage, select on all sequences in schema ${KNOWLEDGE_VECTOR_SCHEMA} to gradia_runtime`,
    );
    await client.query(
      `grant select, insert, update, delete on all tables in schema ${KNOWLEDGE_VECTOR_SCHEMA} to gradia_provisioner`,
    );
    const apiRoles = ['anon', 'authenticated', 'service_role'];
    for (const role of apiRoles) {
      const exists = await client.query('select 1 from pg_roles where rolname = $1', [role]);
      if (exists.rowCount === 1) {
        await client.query(`revoke all on schema ${KNOWLEDGE_VECTOR_SCHEMA} from ${role}`);
        await client.query(
          `revoke all on all tables in schema ${KNOWLEDGE_VECTOR_SCHEMA} from ${role}`,
        );
        await client.query(
          `revoke all on all sequences in schema ${KNOWLEDGE_VECTOR_SCHEMA} from ${role}`,
        );
      }
    }
  } finally {
    await client.end();
  }

  console.log(
    `PgVector provisionado: ${KNOWLEDGE_VECTOR_SCHEMA}.${KNOWLEDGE_VECTOR_INDEX} (${KNOWLEDGE_EMBEDDING_DIMENSIONS} dims, ${KNOWLEDGE_VECTOR_METRIC})`,
  );
}

main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : 'error desconocido';
  console.error(`Provisión PgVector fallida: ${message}`);
  process.exitCode = 1;
});
