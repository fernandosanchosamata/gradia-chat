import type { ChannelTasks } from '../application/channel-tasks.js';
import { channelTaskRoutes } from './channel-task-routes.js';
import { Hono } from 'hono';
import type { AppConfig } from '../config/config.js';
import type { CrmService } from '../application/crm-service.js';
import type { Logger } from '../infrastructure/observability/logger.js';
import { sanitizeError } from '../infrastructure/observability/logger.js';
import type { AuthVerifier } from '../infrastructure/supabase/auth-verifier.js';
import { isAppError } from '../infrastructure/errors.js';
import type { IdentityService } from '../modules/identity/identity-service.js';
import type { ZernioWebhookService } from '../modules/channels/zernio-webhook-service.js';
import { createCrmRoutes } from './crm/routes.js';
import { createAuthMiddleware } from './middleware/auth.js';
import {
  createCorsMiddleware,
  createRequestContextMiddleware,
} from './middleware/request-context.js';
import type { AppEnv } from './types.js';
import { createZernioWebhookRoutes } from './webhooks/zernio-routes.js';

export interface AppDependencies {
  config: Pick<AppConfig, 'corsAllowedOrigins'>;
  logger: Logger;
  authVerifier: AuthVerifier;
  identity: IdentityService;
  crm: CrmService;
  zernioWebhooks?: ZernioWebhookService | null;
  tasks?: ChannelTasks;
  healthCheck: () => Promise<void>;
}

export function createApp(deps: AppDependencies): Hono<AppEnv> {
  const app = new Hono<AppEnv>();

  app.use('*', createRequestContextMiddleware(deps.logger));
  app.use('*', createCorsMiddleware(deps.config.corsAllowedOrigins));

  app.get('/health', async (c) => {
    try {
      await deps.healthCheck();
      return c.json({ status: 'ok' });
    } catch (error) {
      const safe = sanitizeError(error);
      deps.logger.error('health.unavailable', { requestId: c.get('requestId'), errorCode: safe.code });
      return c.json({ status: 'unavailable' }, 503);
    }
  });

  app.use('/api/*', createAuthMiddleware({
    authVerifier: deps.authVerifier,
    identity: deps.identity,
  }));
  if (deps.tasks) app.route('/internal/channel', channelTaskRoutes(deps.tasks));
  app.route('/webhooks', createZernioWebhookRoutes(deps.zernioWebhooks ?? null));
  app.route('/api', createCrmRoutes(deps.crm));

  app.notFound((c) =>
    c.json({ error: { code: 'not_found', message: 'Recurso no encontrado' } }, 404),
  );

  app.onError((error, c) => {
    const requestId = c.get('requestId');
    const startedAt = c.get('startedAt');
    const url = new URL(c.req.url);
    const durationMs = Math.round(performance.now() - startedAt);

    if (isAppError(error)) {
      if (error.status >= 500) {
        deps.logger.error('http.error', {
          requestId,
          method: c.req.method,
          path: url.pathname,
          status: error.status,
          code: error.code,
          durationMs,
        });
      } else {
        deps.logger.warn('http.error', {
          requestId,
          method: c.req.method,
          path: url.pathname,
          status: error.status,
          code: error.code,
          durationMs,
        });
      }
      return c.json({ error: { code: error.code, message: error.message } }, error.status as 400);
    }

    const safe = sanitizeError(error);
    deps.logger.error('http.unhandled_error', {
      requestId,
      method: c.req.method,
      path: url.pathname,
      status: 500,
      errorName: safe.name,
      errorCode: safe.code,
      durationMs,
    });
    return c.json({ error: { code: 'internal_error', message: 'Error interno' } }, 500);
  });

  return app;
}
