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

    expect(() => createRealModels(loadConfig(baseEnv))).toThrow(/llm_api_key_missing/);
    expect(() =>
      createRealModels(loadConfig({ ...baseEnv, LLM_API_KEY: 'sk-test' })),
    ).toThrow(/llm_models_missing/);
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
