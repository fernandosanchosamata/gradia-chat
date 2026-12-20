import { afterEach, expect, it, vi } from 'vitest';
import { createOpenRouterEmbeddings, D05_MODEL } from '../../modules/knowledge/openrouter-embeddings.js';

afterEach(() => { vi.unstubAllGlobals(); });

function fixture() {
  const reserve = vi.fn();
  const record = vi.fn();
  const transport = vi.fn();
  vi.stubGlobal('fetch',transport);
  const provider = createOpenRouterEmbeddings({apiKey:'mock',reserve,record});
  return { reserve, record, transport, provider };
}

it('D05 ordena vectores, exige 1536 dimensiones y registra costo antes de publicar', async () => {
  const { provider,transport,record,reserve } = fixture();
  const data = [1,0].map(index => ({ index, embedding:Array(1536).fill(index+1) }));
  transport.mockResolvedValue(Response.json({data,usage:{prompt_tokens:12,cost:0.000001}}));
  const result = await provider.embedBatch(['uno','dos']);
  expect(result.map(x=>x[0])).toEqual([1,2]);
  expect(JSON.parse(transport.mock.calls[0]![1].body)).toMatchObject({
    model:D05_MODEL, dimensions:1536, provider:{data_collection:'deny',max_price:{prompt:0.02}},
  });
  expect(reserve).toHaveBeenCalledTimes(1);
  expect(record).toHaveBeenCalledWith({prompt_tokens:12,cost:0.000001});
});

it('D05 no usa la red al agotar el presupuesto ni con entradas excesivas', async () => {
  const { provider,transport,reserve } = fixture();
  await expect(provider.embed('x'.repeat(8000))).rejects.toThrow('embedding_input_invalid');
  reserve.mockImplementation(()=>{throw Error('batch_budget');});
  await expect(provider.embed('texto')).rejects.toThrow('batch_budget');
  expect(transport).not.toHaveBeenCalled();
});

it('D05 rechaza resultados incompletos, sin costo, nulos o con índice inválido', async () => {
  const { provider,transport } = fixture();
  const usage = {prompt_tokens:1,cost:0.00000002};
  for (const result of [
    {usage, data:[]},
    {usage, data:[{index:0,embedding:[1]}]},
    {usage, data:[{index:0,embedding:Array(1536).fill(0)}]},
    {usage, data:[{index:1,embedding:Array(1536).fill(1)}]},
    {data:[{index:0,embedding:Array(1536).fill(1)}]},
  ]) {
    transport.mockResolvedValueOnce(Response.json(result));
    await expect(provider.embed('prueba')).rejects.toThrow(/embedding_/);
  }
});
