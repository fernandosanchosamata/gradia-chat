import { describe, expect, it } from 'vitest';
import { ConfigError, loadConfig } from '../../config/config.js';

const baseEnv: NodeJS.ProcessEnv = {
  NODE_ENV: 'test',
  DATABASE_URL: 'postgresql://gradia_runtime:secret@127.0.0.1:54322/postgres',
  DATABASE_SSL: 'disable',
  SUPABASE_URL: 'http://127.0.0.1:54321',
  SUPABASE_ANON_KEY: 'a'.repeat(40),
  CORS_ALLOWED_ORIGINS: 'http://127.0.0.1:5173',
};

describe('configuración de la API', () => {
  it('carga valores locales válidos con los límites por defecto', () => {
    const config = loadConfig(baseEnv);
    expect(config.nodeEnv).toBe('test');
    expect(config.host).toBe('127.0.0.1');
    expect(config.port).toBe(8080);
    expect(config.database.ssl).toBe(false);
    expect(config.database.poolMax).toBe(10);
    expect(config.database.statementTimeoutMs).toBe(10_000);
    expect(config.corsAllowedOrigins).toEqual(['http://127.0.0.1:5173']);
    expect(config.zernio).toEqual({
      apiKey: null,
      webhookSecret: null,
      apiBaseUrl: 'https://zernio.com/api',
    });
  });

  it('carga la configuración opcional de Zernio sin permitir credenciales en la URL', () => {
    const config = loadConfig({
      ...baseEnv,
      ZERNIO_API_KEY: 'sk_test',
      ZERNIO_WEBHOOK_SECRET: 'hook-secret',
      ZERNIO_API_BASE_URL: 'https://example.test/api/',
    });
    expect(config.zernio).toEqual({
      apiKey: 'sk_test',
      webhookSecret: 'hook-secret',
      apiBaseUrl: 'https://example.test/api',
    });
    expect(() =>
      loadConfig({ ...baseEnv, ZERNIO_API_BASE_URL: 'http://example.test/api' }),
    ).toThrow(ConfigError);
    expect(() =>
      loadConfig({ ...baseEnv, ZERNIO_API_BASE_URL: 'https://user:pass@example.test/api' }),
    ).toThrow(ConfigError);
  });

  it('rechaza TLS deshabilitado fuera de local o en producción', () => {
    expect(() =>
      loadConfig({
        ...baseEnv,
        NODE_ENV: 'production',
        CORS_ALLOWED_ORIGINS: 'https://app.example.test',
      }),
    ).toThrow(ConfigError);
    expect(() =>
      loadConfig({
        ...baseEnv,
        DATABASE_URL: 'postgresql://gradia_runtime:secret@db.example.test:5432/postgres',
        DATABASE_SSL: 'disable',
      }),
    ).toThrow(ConfigError);
  });

  it('exige TLS verificado por defecto para conexiones no locales', () => {
    const config = loadConfig({
      ...baseEnv,
      NODE_ENV: 'production',
      DATABASE_URL: 'postgresql://gradia_runtime:secret@db.example.test:5432/postgres',
      DATABASE_SSL: undefined,
      CORS_ALLOWED_ORIGINS: 'https://app.example.test',
    });
    expect(config.database.ssl).toEqual({ rejectUnauthorized: true });
  });

  it('rechaza variables requeridas ausentes o inválidas', () => {
    const { DATABASE_URL: _omitDatabaseUrl, ...withoutDb } = baseEnv;
    expect(() => loadConfig(withoutDb)).toThrow(/DATABASE_URL/);

    const { SUPABASE_ANON_KEY: _omitAnon, ...withoutAnon } = baseEnv;
    expect(() => loadConfig(withoutAnon)).toThrow(/SUPABASE_ANON_KEY/);

    expect(() => loadConfig({ ...baseEnv, PORT: '70000' })).toThrow(ConfigError);
    expect(() => loadConfig({ ...baseEnv, CORS_ALLOWED_ORIGINS: 'https://a.test/path' })).toThrow(
      ConfigError,
    );
    expect(() =>
      loadConfig({
        ...baseEnv,
        NODE_ENV: 'production',
        DATABASE_SSL: 'verify-full',
        CORS_ALLOWED_ORIGINS: undefined,
      }),
    ).toThrow(/CORS_ALLOWED_ORIGINS/);
    expect(() =>
      loadConfig({
        ...baseEnv,
        DATABASE_SSL: 'verify-full',
        DATABASE_CA_PATH: '/ruta/inexistente/ca.pem',
      }),
    ).toThrow(/DATABASE_CA_PATH/);
  });
});
