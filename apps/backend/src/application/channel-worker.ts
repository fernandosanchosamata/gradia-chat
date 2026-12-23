import { randomUUID } from 'node:crypto';
import type { AppConfig } from '../config/config.js';
import type { Logger } from '../infrastructure/observability/logger.js';
import { PostgresDatabase } from '../infrastructure/postgres/database.js';
import { createCatalogService } from '../modules/catalog/catalog-service.js';
import { createCommercialControlService } from '../modules/commercial-control/commercial-service.js';
import { createConversationEngine, type ConversationEngineDependencies } from '../modules/conversation-engine/engine.js';
import { createConversationMemory, memoryClaim } from '../modules/conversation-engine/native-memory.js';
import { projectAcceptedOffers } from '../modules/conversation-engine/accepted-offers.js';
import { createKnowledgeService } from '../modules/knowledge/knowledge-service.js';
import { createPgVectorKnowledgeStore } from '../modules/knowledge/knowledge-vector-store.js';
import { claimChannelStep, checkpointTurn, findChannelHead, type ChannelTarget } from '../modules/jobs/channel-job-repository.js';
import { dispatchMessage, reconcileDispatch, type TestConnection } from '../modules/channels/send-gate.js';
import { createTurnTraceStore } from '../modules/tracing/turn-trace-repository.js';

export type ChannelModels = Pick<ConversationEngineDependencies, 'semanticModel' | 'commercialModel'> & {
  embeddingProvider: Parameters<typeof createKnowledgeService>[0]['embeddingProvider'];
  modelInfo?: {
    semanticModel: string;
    commercialModel: string;
  };
  llmBudget?: ConversationEngineDependencies['llmBudget'];
  llmOptions?: ConversationEngineDependencies['llmOptions'];
};

// One durable step per invocation. The transport that wakes this worker is
// independent of the webhook. No implicit polling or provider credentials.
export function createChannelExecutor(config: AppConfig, models: ChannelModels, logger?: Logger) {
  const worker = randomUUID();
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
    traceStore: createTurnTraceStore(db),
    ...(models.modelInfo ? { modelInfo: models.modelInfo } : {}),
    ...(models.llmBudget ? { llmBudget: models.llmBudget } : {}),
    ...(models.llmOptions ? { llmOptions: models.llmOptions } : {}),
    ...(logger ? { logger } : {}),
  });
  return {
    head(target: ChannelTarget, includeFuture: boolean) {
      return db.withTenant(target.tenantId, client => findChannelHead(client, target, includeFuture));
    },
    async run(target: TestConnection, jobId?: string) {
      const budget = AbortSignal.timeout(40_000);
      const { tenantId } = target;
      const job = await db.withTenant(tenantId, client => claimChannelStep(
        client, tenantId, worker, memoryClaim(memory), target.conversationId,
        jobId === undefined ? undefined : { accountId: target.accountId, jobId },
      ));
      if (!job || job === 'checkpointed') return job;
      if (job.kind === 'process_turn') {
        const result = await engine.processClaimedTurn(job.context, budget);
        await db.withTenant(tenantId, client => checkpointTurn(client, job, result));
        return result;
      }
      const outcome = await dispatchMessage(db, job, target);
      if (outcome !== 'stale') {
        await projectAcceptedOffers(db, memory, tenantId, job.conversationId);
      }
      return outcome;
    },
    async reconcile(tenantId: string, messageId: string, outcome: 'accepted' | 'failed') {
      const conversation = await reconcileDispatch(db, tenantId, messageId, outcome);
      if (conversation) await projectAcceptedOffers(db, memory, tenantId, conversation);
      return conversation !== null;
    },
    async close() {
      await Promise.all([vectorStore.disconnect(), native.close(), db.close()]);
    },
  };
}

export function createChannelWorker(config: AppConfig, models: ChannelModels, connection: TestConnection) {
  const executor = createChannelExecutor(config, models);
  const target = Object.freeze({ ...connection });
  return {
    async runNext() {
      const result = await executor.run(target);
      return result === 'checkpointed' ? null : result;
    },
    reconcile: (messageId: string, outcome: 'accepted' | 'failed') =>
      executor.reconcile(target.tenantId, messageId, outcome),
    close: executor.close,
  };
}
