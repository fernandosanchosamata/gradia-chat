import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadConfig } from '../../apps/backend/src/config/config.js';
import { loadLocalEnvironment } from '../../apps/backend/src/config/load-env.js';
import { PostgresDatabase } from '../../apps/backend/src/infrastructure/postgres/database.js';
import { createDeterministicEmbeddingProvider } from '../../apps/backend/src/modules/knowledge/knowledge-embeddings.js';
import { createKnowledgeService } from '../../apps/backend/src/modules/knowledge/knowledge-service.js';
import { createPgVectorKnowledgeStore } from '../../apps/backend/src/modules/knowledge/knowledge-vector-store.js';

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');

const TENANTS = [
  '11111111-1111-4111-8111-111111111111',
  '22222222-2222-4222-8222-222222222222',
] as const;

async function main(): Promise<void> {
  process.chdir(repoRoot);
  loadLocalEnvironment();
  if (process.env.NODE_ENV === 'production') {
    throw new Error('El indexador local no se ejecuta con NODE_ENV=production');
  }
  const config = loadConfig(process.env);
  const db = new PostgresDatabase(config.database);
  const vectorStore = createPgVectorKnowledgeStore(config.database);
  const service = createKnowledgeService({
    db,
    vectorStore,
    embeddingProvider: createDeterministicEmbeddingProvider(),
  });

  try {
    const outcomes = [];
    for (const tenantId of TENANTS) {
      const tenantOutcomes = await service.processPendingIndexJobs(tenantId, 'local-indexer');
      outcomes.push({ tenantId, outcomes: tenantOutcomes });
    }
    console.log(JSON.stringify({ indexed: outcomes }, null, 2));
  } finally {
    await vectorStore.disconnect();
    await db.close();
  }
}

main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : 'error desconocido';
  console.error(`Indexación local fallida: ${message}`);
  process.exitCode = 1;
});
