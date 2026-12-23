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

export type ChannelMode = 'disabled' | 'staging-synthetic' | 'live';

export interface AllowedChannelContact {
  tenantId: string;
  accountId: string;
  contactKey: string;
}

export interface LiveChannelTransportConfig {
  queue: string | null;
  origin: string | null;
  deliveryEmail: string | null;
  executeSubject: string | null;
  sweepSubject: string | null;
}

export interface LlmConfig {
  providerId: string;
  baseUrl: string;
  apiKey: string | null;
  semanticModel: string | null;
  commercialModel: string | null;
  embeddingApiKey: string | null;
  semanticMaxTokens: number;
  commercialMaxTokens: number;
  providerMaxPricePrompt: number | null;
  providerMaxPriceCompletion: number | null;
  allowFallbacks: boolean;
  budgetMaxUsd: number | null;
  chatReserveUsd: number;
  embeddingReserveUsd: number;
}

function parsePositiveNumber(name: string, value: string | undefined, fallback: number): number {
  if (value === undefined || value.trim() === '') return fallback;
  if (!/^[0-9]+(?:\.[0-9]+)?$/.test(value.trim())) {
    throw new ConfigError(`${name} debe ser un número positivo`);
  }
  const parsed = Number(value.trim());
  if (!Number.isFinite(parsed) || parsed <= 0) {
    throw new ConfigError(`${name} debe ser un número positivo`);
  }
  return parsed;
}

function parseOptionalNumber(name: string, value: string | undefined): number | null {
  if (value === undefined || value.trim() === '') return null;
  if (!/^[0-9]+(?:\.[0-9]+)?$/.test(value.trim())) {
    throw new ConfigError(`${name} debe ser un número positivo`);
  }
  const parsed = Number(value.trim());
  if (!Number.isFinite(parsed) || parsed <= 0) {
    throw new ConfigError(`${name} debe ser un número positivo`);
  }
  return parsed;
}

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
  llm: LlmConfig;
  channel: {
    mode: ChannelMode;
    allowlist: AllowedChannelContact[];
    transport: LiveChannelTransportConfig;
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

function parseChannelMode(env: NodeJS.ProcessEnv): ChannelMode {
  const raw = env.A08_CHANNEL_MODE?.trim() || 'disabled';
  if (raw === 'disabled' || raw === 'staging-synthetic' || raw === 'live') return raw;
  throw new ConfigError('A08_CHANNEL_MODE debe ser disabled, staging-synthetic o live');
}

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function parseAllowlist(env: NodeJS.ProcessEnv): AllowedChannelContact[] {
  const raw = env.A08_ALLOWED_CONTACTS?.trim();
  if (!raw) return [];
  const entries: AllowedChannelContact[] = [];
  const seen = new Set<string>();
  for (const part of raw.split(',')) {
    const trimmed = part.trim();
    if (!trimmed) continue;
    const fields = trimmed.split('|');
    if (fields.length !== 3) {
      throw new ConfigError('A08_ALLOWED_CONTACTS usa entradas tenantId|accountId|contactKey');
    }
    const [tenantId, accountId, contactKey] = fields.map((field) => field.trim());
    if (!tenantId || !accountId || !contactKey || !UUID_PATTERN.test(tenantId)) {
      throw new ConfigError('A08_ALLOWED_CONTACTS contiene una entrada inválida');
    }
    const key = `${tenantId}|${accountId}|${contactKey}`;
    if (seen.has(key)) continue;
    seen.add(key);
    entries.push({ tenantId, accountId, contactKey });
  }
  return entries;
}

function parseOptionalHttpsUrl(name: string, raw: string | undefined): string | null {
  const value = raw?.trim();
  if (!value) return null;
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new ConfigError(`${name} no es una URL válida`);
  }
  if (url.protocol !== 'https:' || url.username || url.password) {
    throw new ConfigError(`${name} debe ser una URL https sin credenciales`);
  }
  return url.toString().replace(/\/$/, '');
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
  const llmApiKey = env.LLM_API_KEY?.trim() || env.OPENROUTER_API_KEY?.trim() || null;
  const llm: LlmConfig = {
    providerId: env.LLM_PROVIDER_ID?.trim() || 'openrouter',
    baseUrl: parseOptionalHttpsUrl('LLM_BASE_URL', env.LLM_BASE_URL) || 'https://openrouter.ai/api/v1',
    apiKey: llmApiKey,
    semanticModel: env.LLM_SEMANTIC_MODEL?.trim() || null,
    commercialModel: env.LLM_COMMERCIAL_MODEL?.trim() || null,
    embeddingApiKey: env.OPENROUTER_API_KEY?.trim() || llmApiKey,
    semanticMaxTokens: parsePositiveNumber('LLM_SEMANTIC_MAX_TOKENS', env.LLM_SEMANTIC_MAX_TOKENS, 4096),
    commercialMaxTokens: parsePositiveNumber('LLM_COMMERCIAL_MAX_TOKENS', env.LLM_COMMERCIAL_MAX_TOKENS, 1500),
    providerMaxPricePrompt: parseOptionalNumber('LLM_PROVIDER_MAX_PRICE_PROMPT', env.LLM_PROVIDER_MAX_PRICE_PROMPT ?? '0.2'),
    providerMaxPriceCompletion: parseOptionalNumber('LLM_PROVIDER_MAX_PRICE_COMPLETION', env.LLM_PROVIDER_MAX_PRICE_COMPLETION ?? '0.5'),
    allowFallbacks: env.LLM_ALLOW_FALLBACKS?.trim() === 'true',
    budgetMaxUsd: parseOptionalNumber('LLM_BUDGET_MAX_USD', env.LLM_BUDGET_MAX_USD),
    chatReserveUsd: parsePositiveNumber('LLM_CHAT_RESERVE_USD', env.LLM_CHAT_RESERVE_USD, 0.01),
    embeddingReserveUsd: parsePositiveNumber('LLM_EMBEDDING_RESERVE_USD', env.LLM_EMBEDDING_RESERVE_USD, 0.001),
  };
  const channel = {
    mode: parseChannelMode(env),
    allowlist: parseAllowlist(env),
    transport: {
      queue: env.CHANNEL_TASK_QUEUE?.trim() || null,
      origin: parseOptionalHttpsUrl('CHANNEL_TASK_ORIGIN', env.CHANNEL_TASK_ORIGIN),
      deliveryEmail: env.CHANNEL_DELIVERY_EMAIL?.trim() || null,
      executeSubject: env.CHANNEL_EXECUTE_SUBJECT?.trim() || null,
      sweepSubject: env.CHANNEL_SWEEP_SUBJECT?.trim() || null,
    },
  };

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
    llm,
    channel,
    corsAllowedOrigins,
  };
}
