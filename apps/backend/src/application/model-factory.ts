import type { MastraModelConfig } from '@mastra/core/llm';
import type { AppConfig } from '../config/config.js';
import { createOpenRouterEmbeddings } from '../modules/knowledge/openrouter-embeddings.js';
import type { LlmBudgetService } from '../modules/tracing/llm-budget.js';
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
export function createRealModels(config: AppConfig, budget?: LlmBudgetService): RealModelSet {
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
  const providerOptions = llm.providerId === 'openrouter' &&
    llm.providerMaxPricePrompt !== null && llm.providerMaxPriceCompletion !== null
    ? {
        [llm.providerId]: {
          provider: {
            max_price: {
              prompt: llm.providerMaxPricePrompt,
              completion: llm.providerMaxPriceCompletion,
            },
            allow_fallbacks: llm.allowFallbacks,
          },
        },
      }
    : undefined;
  const llmOptions = {
    semantic: {
      modelSettings: { maxOutputTokens: llm.semanticMaxTokens },
      ...(providerOptions ? { providerOptions } : {}),
    },
    commercial: {
      modelSettings: { maxOutputTokens: llm.commercialMaxTokens },
      ...(providerOptions ? { providerOptions } : {}),
    },
  };
  return {
    models: {
      semanticModel,
      commercialModel,
      embeddingProvider: createOpenRouterEmbeddings({
        apiKey: llm.embeddingApiKey,
        reserve: async () => {
          if (!budget) return;
          if (!await budget.reserveEmbedding()) throw new Error('llm_budget_exhausted');
        },
        record: async (usage) => {
          if (budget) await budget.settleEmbedding(usage.cost, usage.prompt_tokens);
        },
      }),
      modelInfo: {
        semanticModel: `${llm.providerId}/${llm.semanticModel}`,
        commercialModel: `${llm.providerId}/${llm.commercialModel}`,
      },
      ...(budget ? { llmBudget: budget } : {}),
      llmOptions,
    },
    info: {
      semanticModel: `${llm.providerId}/${llm.semanticModel}`,
      commercialModel: `${llm.providerId}/${llm.commercialModel}`,
      embeddingModel: 'openai/text-embedding-3-small',
    },
  };
}
