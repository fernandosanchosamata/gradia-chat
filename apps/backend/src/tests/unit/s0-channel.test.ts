import { describe, expect, it } from 'vitest';
import { loadConfig } from '../../config/config.js';
import { createRealModels } from '../../application/model-factory.js';
import { createEnvSecretResolver } from '../../modules/channels/credential-resolver.js';
import { createContactAllowlist } from '../../modules/channels/contact-allowlist.js';
import { liveChannelDestinationFor } from '../../application/live-channel.js';
import { createHmac } from 'node:crypto';
import { createZernioWebhookService } from '../../modules/channels/zernio-webhook-service.js';
import type { PostgresDatabase } from '../../infrastructure/postgres/database.js';

const TENANT = '11111111-1111-4111-8111-111111111111';
const baseEnv: NodeJS.ProcessEnv = {
  NODE_ENV: 'test',
  DATABASE_URL: 'postgresql://gradia_runtime:secret@127.0.0.1:54322/postgres',
  DATABASE_SSL: 'disable',
  SUPABASE_URL: 'http://127.0.0.1:54321',
  SUPABASE_ANON_KEY: 'a'.repeat(40),
  CORS_ALLOWED_ORIGINS: 'http://127.0.0.1:5173',
};

describe('S0 · configuración de canal real, credenciales y modelos', () => {
  it('carga allowlist live y la valida', () => {
    const config = loadConfig({
      ...baseEnv,
      A08_CHANNEL_MODE: 'live',
      A08_ALLOWED_CONTACTS: `${TENANT}|acc-1|51999999999,${TENANT}|acc-1|51999999999`,
      LLM_API_KEY: 'sk-test',
      LLM_SEMANTIC_MODEL: 'openai/semantic',
      LLM_COMMERCIAL_MODEL: 'openai/commercial',
    });
    expect(config.channel.mode).toBe('live');
    expect(config.channel.allowlist).toEqual([
      { tenantId: TENANT, accountId: 'acc-1', contactKey: '51999999999' },
    ]);
    expect(config.llm.semanticModel).toBe('openai/semantic');
    expect(() =>
      loadConfig({ ...baseEnv, A08_CHANNEL_MODE: 'live', A08_ALLOWED_CONTACTS: 'bad' }),
    ).toThrow(/A08_ALLOWED_CONTACTS/);
    expect(() => loadConfig({ ...baseEnv, A08_CHANNEL_MODE: 'other' })).toThrow(/A08_CHANNEL_MODE/);
    expect(() => loadConfig({ ...baseEnv, LLM_BASE_URL: 'http://insecure.test/v1' })).toThrow(
      /LLM_BASE_URL/,
    );
  });

  it('resuelve credenciales solo por referencia a variable de entorno válida', () => {
    const resolve = createEnvSecretResolver({ ZERNIO_ALPHA_KEY: 'secret-value' });
    expect(resolve('ZERNIO_ALPHA_KEY')).toBe('secret-value');
    expect(resolve('env:ZERNIO_ALPHA_KEY')).toBe('secret-value');
    expect(resolve('secret:ZERNIO_ALPHA_KEY')).toBe('secret-value');
    expect(resolve('local-synthetic-ref:alpha:v1')).toBeNull();
    expect(resolve('env:ZERNIO_MISSING')).toBeNull();
    expect(resolve('env:lowercase')).toBeNull();
  });

  it('aplica la allowlist por tenant, cuenta y contacto', () => {
    const allowed = createContactAllowlist([
      { tenantId: TENANT, accountId: 'acc-1', contactKey: '51999999999' },
    ]);
    expect(allowed(TENANT, 'acc-1', '51999999999')).toBe(true);
    expect(allowed(TENANT, 'acc-1', '51000000000')).toBe(false);
    expect(allowed(TENANT, 'acc-2', '51999999999')).toBe(false);
    expect(allowed('22222222-2222-4222-8222-222222222222', 'acc-1', '51999999999')).toBe(false);
    const byPhone = createContactAllowlist([
      { tenantId: TENANT, accountId: 'acc-1', contactKey: '+51924332770' },
    ]);
    expect(byPhone(TENANT, 'acc-1', 'zernio-conv-id', '+51924332770')).toBe(true);
    expect(byPhone(TENANT, 'acc-1', 'zernio-conv-id', '+51999999999')).toBe(false);
  });

  it('construye modelos reales configurables y falla cerrado sin credenciales', () => {
    const config = loadConfig({
      ...baseEnv,
      LLM_API_KEY: 'sk-test',
      LLM_SEMANTIC_MODEL: 'openai/semantic',
      LLM_COMMERCIAL_MODEL: 'openai/commercial',
    });
    const real = createRealModels(config);
    expect(real.models.semanticModel).toMatchObject({
      providerId: 'openrouter',
      modelId: 'openai/semantic',
      apiKey: 'sk-test',
      url: 'https://openrouter.ai/api/v1',
    });
    expect(real.models.commercialModel).toMatchObject({ modelId: 'openai/commercial' });
    expect(real.info.semanticModel).toBe('openrouter/openai/semantic');
    expect(real.models.llmOptions).toEqual({
      semantic: {
        modelSettings: { maxOutputTokens: 4096 },
        providerOptions: {
          openrouter: {
            provider: { max_price: { prompt: 0.2, completion: 0.5 }, allow_fallbacks: false },
          },
        },
      },
      commercial: {
        modelSettings: { maxOutputTokens: 1500 },
        providerOptions: {
          openrouter: {
            provider: { max_price: { prompt: 0.2, completion: 0.5 }, allow_fallbacks: false },
          },
        },
      },
    });

    expect(() => createRealModels(loadConfig(baseEnv))).toThrow(/llm_api_key_missing/);
    expect(() =>
      createRealModels(loadConfig({ ...baseEnv, LLM_API_KEY: 'sk-test' })),
    ).toThrow(/llm_models_missing/);
  });

  it('aplica hooks de presupuesto a embeddings y expone el limite al motor', async () => {
    const config = loadConfig({
      ...baseEnv,
      LLM_API_KEY: 'sk-test',
      LLM_SEMANTIC_MODEL: 'openai/semantic',
      LLM_COMMERCIAL_MODEL: 'openai/commercial',
      LLM_BUDGET_MAX_USD: '1',
      LLM_SEMANTIC_MAX_TOKENS: '2048',
      LLM_COMMERCIAL_MAX_TOKENS: '900',
      LLM_ALLOW_FALLBACKS: 'true',
    });
    expect(config.llm.budgetMaxUsd).toBe(1);
    let reserved = 0;
    let settled: number[] = [];
    const originalFetch = globalThis.fetch;
    globalThis.fetch = (async () => new Response(JSON.stringify({
      data: [{ index: 0, embedding: Array.from({ length: 1536 }, () => 0.001) }],
      usage: { prompt_tokens: 3, cost: 0.00001 },
    }), { status: 200, headers: { 'content-type': 'application/json' } })) as typeof fetch;
    try {
      const budget = {
        reserveChat: async () => true,
        reserveEmbedding: async () => { reserved += 1; return true; },
        settleEmbedding: async (cost: number) => { settled.push(cost); },
      };
      const real = createRealModels(config, budget);
      expect(real.models.llmBudget).toBe(budget);
      expect(real.models.llmOptions?.semantic?.modelSettings).toEqual({ maxOutputTokens: 2048 });
      expect(real.models.llmOptions?.commercial?.modelSettings).toEqual({ maxOutputTokens: 900 });
      expect(
        (real.models.llmOptions?.semantic?.providerOptions?.openrouter as {
          provider: { allow_fallbacks: boolean };
        }).provider.allow_fallbacks,
      ).toBe(true);
      await real.models.embeddingProvider.embed('consulta');
      expect(reserved).toBe(1);
      expect(settled).toEqual([0.00001]);
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  it('corta reservas del guard de presupuesto cuando se supera el tope', async () => {
    const calls: unknown[][] = [];
    const fakeDb = {
      pool: {
        query: async (sql: string, params: unknown[]) => {
          calls.push(params);
          if (sql.includes('insert into app.llm_budget_usage')) {
            const [, reserve, limit] = params as [string, number, number];
            return { rowCount: reserve <= limit ? 1 : 0, rows: [] };
          }
          return { rowCount: 1, rows: [] };
        },
      },
    } as unknown as PostgresDatabase;
    const { createLlmBudgetService } = await import('../../modules/tracing/llm-budget.js');
    const budget = createLlmBudgetService(fakeDb, {
      budgetKey: 'test',
      maxUsd: 1,
      chatReserveUsd: 0.01,
      embeddingReserveUsd: 0.001,
    });
    expect(await budget.reserveChat('semantic')).toBe(true);
    await budget.settleEmbedding(0.00001, 3);
    expect(calls[0]).toEqual(['test', 0.01, 1]);
    expect(calls[1]).toEqual(['test', 'embedding', 'embedding', 0.00001, 3, 0]);
    expect(calls[2]).toEqual(['test', 0.001, 0.00001]);
    const tight = createLlmBudgetService(fakeDb, {
      budgetKey: 'test',
      maxUsd: 0.005,
      chatReserveUsd: 0.01,
      embeddingReserveUsd: 0.001,
    });
    expect(await tight.reserveChat('commercial')).toBe(false);

    const unlimitedCalls: unknown[][] = [];
    const unlimitedDb = {
      pool: {
        query: async (_sql: string, params: unknown[]) => {
          unlimitedCalls.push(params);
          return { rowCount: 1, rows: [] };
        },
      },
    } as unknown as PostgresDatabase;
    const unlimited = createLlmBudgetService(unlimitedDb, {
      budgetKey: 'test', maxUsd: null, chatReserveUsd: 0.01, embeddingReserveUsd: 0.001,
    });
    expect(await unlimited.reserveChat('semantic')).toBe(true);
    expect(await unlimited.reserveEmbedding()).toBe(true);
    await unlimited.settleChat!('semantic', { reportedCostUsd: 0.0004, inputTokens: 10, outputTokens: 5 });
    expect(unlimitedCalls).toEqual([['test', 'chat', 'semantic', 0.0004, 10, 5]]);
  });

  it('ignora en el webhook a un contacto fuera de la allowlist antes de persistir', async () => {
    const db = {
      transaction: async <T>(fn: (client: { query: () => Promise<{ rows: unknown[] }> }) => Promise<T>) =>
        fn({
          query: async () => ({
            rows: [{
              tenant_id: TENANT,
              connection_id: 'c1111111-1111-4111-8111-111111111111',
              assistant_id: 'a1111111-1111-4111-8111-111111111111',
              external_connection_key: 'conn',
              status: 'active',
              config_revision: '1',
            }],
          }),
        }),
    } as unknown as PostgresDatabase;
    const service = createZernioWebhookService({
      db,
      webhookSecret: 'hook-secret',
      isContactAllowed: createContactAllowlist([
        { tenantId: TENANT, accountId: 'acc-1', contactKey: '51999999999' },
      ]),
    });
    const rawBody = JSON.stringify({
      event: 'message.received',
      id: 'evt-1',
      accountId: 'acc-1',
      conversation: { id: '51000000000' },
      message: { id: 'm-1', text: 'hola' },
    });
    const signature = createHmac('sha256', 'hook-secret').update(rawBody, 'utf8').digest('hex');
    const outcome = await service.handle({ rawBody, signature });
    expect(outcome).toEqual({ status: 'ignored', reasonCode: 'contact_not_allowlisted' });
  });

  it('deriva un destino opaco, estable y con forma de UUID por contacto autorizado', () => {
    const first = liveChannelDestinationFor(TENANT, 'acc-1', '51999999999');
    const second = liveChannelDestinationFor(TENANT, 'acc-1', '51999999999');
    const other = liveChannelDestinationFor(TENANT, 'acc-1', '51000000000');
    expect(first).toBe(second);
    expect(first).not.toBe(other);
    expect(first).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    expect(first).not.toContain(TENANT);
  });
});
