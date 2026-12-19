import type { AppConfig } from '../config/config.js';
import type { Logger } from '../infrastructure/observability/logger.js';
import { createGoogleChannelTransport } from '../infrastructure/google-channel-transport.js';
import { createDeterministicEmbeddingProvider } from '../modules/knowledge/knowledge-embeddings.js';
import {
  asAgentModel, createDeterministicCommercialModel, createDeterministicSemanticModel,
} from '../modules/conversation-engine/deterministic-models.js';
import { createSyntheticChannelTasks } from './channel-tasks.js';

// Only the transport is live. This allowlist never resolves a customer or a provider key.
export function createStagingChannel(config: AppConfig, logger: Logger) {
  if (config.nodeEnv !== 'production' || process.env.K_SERVICE !== 'gradia-chat-backend' ||
      new URL(config.supabase.url).hostname !== 'eqjnmaaeraudnkxfcqoi.supabase.co') {
    throw new Error('staging_channel_scope');
  }
  const transport = createGoogleChannelTransport({
    queue: 'projects/gradia-chat-staging/locations/us-east4/queues/gradia-a08-channel',
    origin: 'https://gradia-chat-backend-893518776041.us-east5.run.app',
    deliveryEmail: 'gradia-a08-delivery@gradia-chat-staging.iam.gserviceaccount.com',
    subjects: { execute: '110377086489525454708', sweep: '118031133796015599044' },
  });
  return createSyntheticChannelTasks(config, {
    ...transport,
    targets: [{
      key: 'e2361722-6281-4939-a0b7-51b580ae262d',
      tenantId: '11111111-1111-4111-8111-111111111111',
      accountId: 'synthetic-account-alpha', conversationId: 'synthetic-d03-staging',
    }],
    models: {
      semanticModel: asAgentModel(createDeterministicSemanticModel()),
      commercialModel: asAgentModel(createDeterministicCommercialModel()),
      embeddingProvider: createDeterministicEmbeddingProvider(),
    },
    fetchImpl: async () => {
      logger.info('channel_task.synthetic_receipt');
      return new Response(null, { status: 200 });
    },
  }, logger);
}
