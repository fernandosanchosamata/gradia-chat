import { z } from 'zod';
import type { EmbeddingProvider } from './knowledge-embeddings.js';
import { KNOWLEDGE_EMBEDDING_DIMENSIONS as dimensions } from './knowledge-contracts.js';

export const D05_MODEL = 'openai/text-embedding-3-small';
const response = z.object({
  data: z.array(z.object({
    index: z.number().int().nonnegative(),
    embedding: z.array(z.number().finite()).length(dimensions),
  })),
  usage: z.object({ prompt_tokens: z.number().int().nonnegative(), cost: z.number().nonnegative() }),
});

export function createOpenRouterEmbeddings(options: {
  apiKey: string;
  reserve: () => void | Promise<void>;
  record: (usage: { prompt_tokens: number; cost: number }) => void | Promise<void>;
}): EmbeddingProvider {
  if (!options.apiKey.trim()) throw Error('missing_embedding_key');
  async function embedBatch(input: readonly string[]) {
    if (!input.length) return [];
    if (input.some(x => !x.trim()) || Buffer.byteLength(JSON.stringify(input)) > 7000) {
      throw Error('embedding_input_invalid');
    }
    await options.reserve();
    const result = await fetch('https://openrouter.ai/api/v1/embeddings', {
      method: 'POST', redirect: 'error', signal: AbortSignal.timeout(30000),
      headers: { Authorization: 'Bearer ' + options.apiKey, 'Content-Type': 'application/json' },
      body: JSON.stringify({ model: D05_MODEL, input, dimensions, encoding_format: 'float',
        provider: { data_collection: 'deny', max_price: {prompt: 0.02} } }),
    });
    if (!result.ok) throw Error('embedding_http_' + result.status);
    const parsed = response.safeParse(await result.json());
    if (!parsed.success) throw Error('embedding_response_invalid');
    const { data, usage } = parsed.data;
    await options.record(usage);
    data.sort((a,b) => a.index - b.index);
    if (data.length !== input.length || data.some((row,i) => row.index !== i || !row.embedding.some(v => v !== 0))) {
      throw Error('embedding_vector_invalid');
    }
    return data.map(row => row.embedding);
  }
  return {
    id: D05_MODEL, dimensions, embedBatch, defaultMinScore: 0.45,
    async embed(text) { return (await embedBatch([text]))[0]!; },
  };
}
