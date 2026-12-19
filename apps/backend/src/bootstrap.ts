import { Hono } from 'hono';
import { createCrmService } from './application/crm-service.js';
import type { AppConfig } from './config/config.js';
import { createApp } from './http/app.js';
import type { AppEnv } from './http/types.js';
import { createLogger } from './infrastructure/observability/logger.js';
import type { Logger } from './infrastructure/observability/logger.js';
import { PostgresDatabase } from './infrastructure/postgres/database.js';
import { createSupabaseAuthVerifier } from './infrastructure/supabase/auth-verifier.js';
import type { AuthVerifier } from './infrastructure/supabase/auth-verifier.js';
import { createIdentityService } from './modules/identity/identity-service.js';
import { createZernioWebhookService } from './modules/channels/zernio-webhook-service.js';
import type { ZernioWebhookService } from './modules/channels/zernio-webhook-service.js';

export interface RuntimeOverrides {
  logger?: Logger;
  authVerifier?: AuthVerifier;
  zernioWebhookSecret?: string | null;
  zernioWebhooks?: ZernioWebhookService;
}

export interface Runtime {
  app: Hono<AppEnv>;
  config: AppConfig;
  logger: Logger;
  close(): Promise<void>;
}

export function createRuntime(config: AppConfig, overrides?: RuntimeOverrides): Runtime {
  const logger = overrides?.logger ?? createLogger(config.logLevel);
  const db = new PostgresDatabase(config.database);
  const authVerifier = overrides?.authVerifier ?? createSupabaseAuthVerifier(config.supabase);
  const identity = createIdentityService(db);
  const crm = createCrmService(db);
  const zernioWebhooks =
    overrides?.zernioWebhooks ??
    createZernioWebhookService({
      db,
      webhookSecret:
        overrides?.zernioWebhookSecret !== undefined
          ? overrides.zernioWebhookSecret
          : config.zernio.webhookSecret,
      logger,
    });
  const app = createApp({
    config,
    logger,
    authVerifier,
    identity,
    crm,
    zernioWebhooks,
    healthCheck: () => db.ping(),
  });

  return {
    app,
    config,
    logger,
    close: () => db.close(),
  };
}
