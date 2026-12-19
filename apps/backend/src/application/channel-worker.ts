import { randomUUID } from 'node:crypto';
import type { AppConfig } from '../config/config.js';
import { PostgresDatabase } from '../infrastructure/postgres/database.js';
import { createCatalogService } from '../modules/catalog/catalog-service.js';
import { createCommercialControlService } from '../modules/commercial-control/commercial-service.js';
import { createConversationEngine, type ConversationEngineDependencies } from '../modules/conversation-engine/engine.js';
import { createConversationMemory, memoryClaim } from '../modules/conversation-engine/native-memory.js';
import { projectAcceptedOffers } from '../modules/conversation-engine/accepted-offers.js';
import { createKnowledgeService } from '../modules/knowledge/knowledge-service.js';
import { createPgVectorKnowledgeStore } from '../modules/knowledge/knowledge-vector-store.js';
import { claimChannelJob, checkpointTurn } from '../modules/jobs/channel-job-repository.js';
import { dispatchMessage, reconcileDispatch, type TestConnection } from '../modules/channels/send-gate.js';

type Models = Pick<ConversationEngineDependencies, 'semanticModel' | 'commercialModel'> & {
  embeddingProvider: Parameters<typeof createKnowledgeService>[0]['embeddingProvider'];
};

// One durable step per invocation. The transport that wakes this worker is
// independent of the webhook. No implicit polling or provider credentials.
export function createChannelWorker(config: AppConfig, models: Models, connection: TestConnection) {
  const worker = randomUUID();
  const target = Object.freeze({ ...connection });
  const { tenantId } = target;
  const db = new PostgresDatabase(config.database);
  // Native storage must not compete for the last connection held by a WM guard.
  const native = new PostgresDatabase(config.database);
  const memory = createConversationMemory(native.pool);
  const vectorStore = createPgVectorKnowledgeStore(config.database);
  const engine = createConversationEngine({
    db, memory,
    semanticModel: models.semanticModel,
    commercialModel: models.commercialModel,
    catalogService: createCatalogService(db),
    commercialControl: createCommercialControlService(db),
    knowledgeService: createKnowledgeService({ db, vectorStore, embeddingProvider: models.embeddingProvider }),
  });
  return {
    async runNext() {
      const job = await db.withTenant(tenantId, client => claimChannelJob(client, tenantId, worker, memoryClaim(memory), target.conversationId));
      if (!job) return null;
      if (job.kind === 'process_turn') {
        const result = await engine.processClaimedTurn(job.context);
        await db.withTenant(tenantId, client => checkpointTurn(client, job, result));
        return result;
      }
      const outcome = await dispatchMessage(db, job, target);
      if (outcome !== 'stale') {
        await projectAcceptedOffers(db, memory, tenantId, job.conversationId);
      }
      return outcome;
    },
    async reconcile(messageId: string, outcome: 'accepted' | 'failed') {
      const conversation = await reconcileDispatch(db, tenantId, messageId, outcome);
      if (conversation) await projectAcceptedOffers(db, memory, tenantId, conversation);
      return conversation !== null;
    },
    async close() {
      await Promise.all([vectorStore.disconnect(), native.close(), db.close()]);
    },
  };
}
