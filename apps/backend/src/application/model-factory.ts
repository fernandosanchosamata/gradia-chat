import type { MastraModelConfig } from '@mastra/core/llm';
import type { AppConfig } from '../config/config.js';
import { createOpenRouterEmbeddings } from '../modules/knowledge/openrouter-embeddings.js';
import type { ChannelModels } from './channel-worker.js';

export interface RealModelSet {
  models: ChannelModels;
  info: {
    semanticModel: string;
    commercialModel: string;
    embeddingModel: string;
  };
}

function chatModelConfig(input: {
  providerId: string;
  modelId: string;
  apiKey: string;
  url: string;
}): MastraModelConfig {
  return {
    providerId: input.providerId,
    modelId: input.modelId,
    apiKey: input.apiKey,
    url: input.url,
    api: 'chat',
  } as unknown as MastraModelConfig;
}

/**
 * Fábrica de modelos reales para el canal. No sustituye fallos por modelos
 * sintéticos: si falta configuración falla cerrado al construir el worker.
 */
export function createRealModels(config: AppConfig): RealModelSet {
  const { llm } = config;
  if (!llm.apiKey) throw new Error('llm_api_key_missing');
  if (!llm.semanticModel || !llm.commercialModel) throw new Error('llm_models_missing');
  if (!llm.embeddingApiKey) throw new Error('embedding_api_key_missing');
  const semanticModel = chatModelConfig({
    providerId: llm.providerId,
    modelId: llm.semanticModel,
    apiKey: llm.apiKey,
    url: llm.baseUrl,
  });
  const commercialModel = chatModelConfig({
    providerId: llm.providerId,
    modelId: llm.commercialModel,
    apiKey: llm.apiKey,
    url: llm.baseUrl,
  });
  return {
    models: {
      semanticModel,
      commercialModel,
      embeddingProvider: createOpenRouterEmbeddings({
        apiKey: llm.embeddingApiKey,
        reserve: () => undefined,
        record: () => undefined,
      }),
      modelInfo: {
        semanticModel: `${llm.providerId}/${llm.semanticModel}`,
        commercialModel: `${llm.providerId}/${llm.commercialModel}`,
      },
    },
    info: {
      semanticModel: `${llm.providerId}/${llm.semanticModel}`,
      commercialModel: `${llm.providerId}/${llm.commercialModel}`,
      embeddingModel: 'openai/text-embedding-3-small',
    },
  };
}
