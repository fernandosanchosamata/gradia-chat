import type { ChannelTasks } from './application/channel-tasks.js';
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
import { createContactAllowlist } from './modules/channels/contact-allowlist.js';
import { createZernioWebhookService } from './modules/channels/zernio-webhook-service.js';
import type { ZernioWebhookService } from './modules/channels/zernio-webhook-service.js';

export interface RuntimeOverrides {
  localChannelTasks?: (config: AppConfig, logger: Logger) => ChannelTasks;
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

export function createRuntime(config: AppConfig, overrides?: RuntimeOverrides,
  channelFactory?: (config: AppConfig, logger: Logger) => ChannelTasks): Runtime {
  const logger = overrides?.logger ?? createLogger(config.logLevel);
  if (overrides?.localChannelTasks && config.nodeEnv === 'production') throw new Error('local_transport_only');
  const tasks = (channelFactory ?? overrides?.localChannelTasks)?.(config, logger);
  const db = new PostgresDatabase(config.database);
  const authVerifier = overrides?.authVerifier ?? createSupabaseAuthVerifier(config.supabase);
  const identity = createIdentityService(db);
  const crm = createCrmService(db);
  const contactAllowlist = config.channel.mode === 'live'
    ? createContactAllowlist(config.channel.allowlist)
    : undefined;
  const zernioWebhooks =
    overrides?.zernioWebhooks ??
    createZernioWebhookService({
      db,
      ...(tasks && { afterCommit: tasks.afterCommit }),
      ...(contactAllowlist && { isContactAllowed: contactAllowlist }),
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
    ...(tasks && { tasks }),
    healthCheck: () => db.ping(),
  });

  return {
    app,
    config,
    logger,
    async close() { await Promise.all([db.close(), tasks?.close()]); },
  };
}
