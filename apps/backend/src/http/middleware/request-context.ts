import { randomUUID } from 'node:crypto';
import type { MiddlewareHandler } from 'hono';
import type { Logger } from '../../infrastructure/observability/logger.js';
import type { AppEnv } from '../types.js';

export function createRequestContextMiddleware(logger: Logger): MiddlewareHandler<AppEnv> {
  return async (c, next) => {
    const requestId = randomUUID();
    const startedAt = performance.now();
    c.set('requestId', requestId);
    c.set('startedAt', startedAt);
    c.header('x-request-id', requestId);

    await next();

    const url = new URL(c.req.url);
    logger.info('http.request', {
      requestId,
      method: c.req.method,
      path: url.pathname,
      status: c.res.status,
      durationMs: Math.round(performance.now() - startedAt),
    });
  };
}

export function createCorsMiddleware(allowedOrigins: readonly string[]): MiddlewareHandler<AppEnv> {
  return async (c, next) => {
    const origin = c.req.header('origin');
    const allowed = origin !== undefined && allowedOrigins.includes(origin);

    if (allowed) {
      c.header('access-control-allow-origin', origin);
      c.header('vary', 'Origin');
      c.header('access-control-allow-methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
      c.header('access-control-allow-headers', 'authorization, content-type');
      c.header('access-control-expose-headers', 'x-request-id');
      c.header('access-control-max-age', '600');
    }

    if (c.req.method === 'OPTIONS') {
      return c.body(null, 204);
    }

    await next();
  };
}
