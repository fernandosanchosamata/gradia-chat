import { readFileSync } from 'node:fs';

export class ConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ConfigError';
  }
}

export type NodeEnvironment = 'development' | 'test' | 'production';
export type LogLevel = 'debug' | 'info' | 'warn' | 'error';

export type DatabaseSslConfig = false | { rejectUnauthorized: true; ca?: string };

export interface AppConfig {
  nodeEnv: NodeEnvironment;
  host: string;
  port: number;
  logLevel: LogLevel;
  database: {
    connectionString: string;
    ssl: DatabaseSslConfig;
    poolMax: number;
    connectionTimeoutMs: number;
    statementTimeoutMs: number;
    applicationName: string;
  };
  supabase: {
    url: string;
    anonKey: string;
  };
  zernio: {
    apiKey: string | null;
    webhookSecret: string | null;
    apiBaseUrl: string;
  };
  corsAllowedOrigins: string[];
}

function parseNodeEnv(value: string | undefined): NodeEnvironment {
  const candidate = value?.trim() || 'development';
  if (candidate === 'development' || candidate === 'test' || candidate === 'production') {
    return candidate;
  }
  throw new ConfigError('NODE_ENV debe ser development, test o production');
}

function parseLogLevel(value: string | undefined): LogLevel {
  const candidate = value?.trim() || 'info';
  if (candidate === 'debug' || candidate === 'info' || candidate === 'warn' || candidate === 'error') {
    return candidate;
  }
  throw new ConfigError('LOG_LEVEL debe ser debug, info, warn o error');
}

function parseInteger(
  name: string,
  value: string | undefined,
  fallback: number,
  min: number,
  max: number,
): number {
  if (value === undefined || value.trim() === '') return fallback;
  if (!/^[0-9]+$/.test(value.trim())) throw new ConfigError(`${name} debe ser un entero positivo`);
  const parsed = Number(value.trim());
  if (!Number.isSafeInteger(parsed) || parsed < min || parsed > max) {
    throw new ConfigError(`${name} debe estar entre ${min} y ${max}`);
  }
  return parsed;
}

function requireString(env: NodeJS.ProcessEnv, name: string): string {
  const value = env[name]?.trim();
  if (!value) throw new ConfigError(`Falta la variable de entorno obligatoria ${name}`);
  return value;
}

function isLocalHost(hostname: string): boolean {
  return hostname === '127.0.0.1' || hostname === 'localhost' || hostname === '::1';
}

function parseDatabaseUrl(rawUrl: string): URL {
  let url: URL;
  try {
    url = new URL(rawUrl);
  } catch {
    throw new ConfigError('DATABASE_URL no es una URL válida');
  }
  if (url.protocol !== 'postgres:' && url.protocol !== 'postgresql:') {
    throw new ConfigError('DATABASE_URL debe usar el esquema postgres:// o postgresql://');
  }
  if (!url.hostname) throw new ConfigError('DATABASE_URL debe incluir host');
  return url;
}

function parseDatabaseSsl(env: NodeJS.ProcessEnv, url: URL, nodeEnv: NodeEnvironment): DatabaseSslConfig {
  const mode = env.DATABASE_SSL?.trim() || 'verify-full';
  if (mode === 'disable') {
    if (nodeEnv === 'production') {
      throw new ConfigError('DATABASE_SSL=disable no está permitido en producción');
    }
    if (!isLocalHost(url.hostname)) {
      throw new ConfigError('DATABASE_SSL=disable solo se admite para PostgreSQL local');
    }
    return false;
  }
  if (mode !== 'verify-full') {
    throw new ConfigError('DATABASE_SSL debe ser verify-full o disable (solo local)');
  }

  const caPath = env.DATABASE_CA_PATH?.trim();
  if (!caPath) return { rejectUnauthorized: true };

  try {
    const ca = readFileSync(caPath, 'utf8');
    return { rejectUnauthorized: true, ca };
  } catch {
    throw new ConfigError('No se pudo leer DATABASE_CA_PATH');
  }
}

function parseSupabaseUrl(env: NodeJS.ProcessEnv): string {
  const raw = requireString(env, 'SUPABASE_URL');
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new ConfigError('SUPABASE_URL no es una URL válida');
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') {
    throw new ConfigError('SUPABASE_URL debe usar http o https');
  }
  return url.toString().replace(/\/$/, '');
}

function parseZernioApiBaseUrl(env: NodeJS.ProcessEnv): string {
  const raw = env.ZERNIO_API_BASE_URL?.trim() || 'https://zernio.com/api';
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new ConfigError('ZERNIO_API_BASE_URL no es una URL válida');
  }
  if (url.protocol !== 'https:' && !(url.protocol === 'http:' && isLocalHost(url.hostname))) {
    throw new ConfigError('ZERNIO_API_BASE_URL debe usar https');
  }
  if (url.username || url.password) {
    throw new ConfigError('ZERNIO_API_BASE_URL no debe incluir credenciales');
  }
  return url.toString().replace(/\/$/, '');
}

function parseCorsOrigins(env: NodeJS.ProcessEnv, nodeEnv: NodeEnvironment): string[] {
  const raw = env.CORS_ALLOWED_ORIGINS?.trim();
  if (!raw) {
    if (nodeEnv === 'production') {
      throw new ConfigError('CORS_ALLOWED_ORIGINS es obligatorio en producción');
    }
    return ['http://127.0.0.1:5173', 'http://localhost:5173'];
  }

  const origins = raw
    .split(',')
    .map((origin) => origin.trim())
    .filter((origin) => origin.length > 0);

  if (origins.length === 0) throw new ConfigError('CORS_ALLOWED_ORIGINS no contiene orígenes');

  const normalized = origins.map((origin) => {
    let url: URL;
    try {
      url = new URL(origin);
    } catch {
      throw new ConfigError('CORS_ALLOWED_ORIGINS contiene un origen inválido');
    }
    if (url.protocol !== 'http:' && url.protocol !== 'https:') {
      throw new ConfigError('CORS_ALLOWED_ORIGINS debe usar http o https');
    }
    if (url.pathname !== '/' || url.search !== '' || url.hash !== '' || url.username || url.password) {
      throw new ConfigError('CORS_ALLOWED_ORIGINS debe contener solo orígenes sin ruta ni credenciales');
    }
    return url.origin;
  });

  return [...new Set(normalized)];
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): AppConfig {
  const nodeEnv = parseNodeEnv(env.NODE_ENV);
  const host = env.HOST?.trim() || '127.0.0.1';
  const port = parseInteger('PORT', env.PORT, 8080, 1, 65535);
  const logLevel = parseLogLevel(env.LOG_LEVEL);

  const databaseUrl = parseDatabaseUrl(requireString(env, 'DATABASE_URL'));
  const databaseSsl = parseDatabaseSsl(env, databaseUrl, nodeEnv);
  const poolMax = parseInteger('DATABASE_POOL_MAX', env.DATABASE_POOL_MAX, 10, 1, 50);
  const connectionTimeoutMs = parseInteger(
    'DATABASE_CONNECTION_TIMEOUT_MS',
    env.DATABASE_CONNECTION_TIMEOUT_MS,
    5_000,
    100,
    60_000,
  );
  const statementTimeoutMs = parseInteger(
    'DATABASE_STATEMENT_TIMEOUT_MS',
    env.DATABASE_STATEMENT_TIMEOUT_MS,
    10_000,
    100,
    120_000,
  );

  const supabaseUrl = parseSupabaseUrl(env);
  const supabaseAnonKey = requireString(env, 'SUPABASE_ANON_KEY');
  if (supabaseAnonKey.length < 20) throw new ConfigError('SUPABASE_ANON_KEY no parece una clave válida');

  const corsAllowedOrigins = parseCorsOrigins(env, nodeEnv);

  return {
    nodeEnv,
    host,
    port,
    logLevel,
    database: {
      connectionString: databaseUrl.toString(),
      ssl: databaseSsl,
      poolMax,
      connectionTimeoutMs,
      statementTimeoutMs,
      applicationName: 'gradia-chat-backend',
    },
    supabase: {
      url: supabaseUrl,
      anonKey: supabaseAnonKey,
    },
    zernio: {
      apiKey: env.ZERNIO_API_KEY?.trim() || null,
      webhookSecret: env.ZERNIO_WEBHOOK_SECRET?.trim() || null,
      apiBaseUrl: parseZernioApiBaseUrl(env),
    },
    corsAllowedOrigins,
  };
}
