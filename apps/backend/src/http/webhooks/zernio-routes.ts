import { Hono } from 'hono';
import type { ZernioWebhookService } from '../../modules/channels/zernio-webhook-service.js';

export function createZernioWebhookRoutes(
  service: ZernioWebhookService | null,
): Hono {
  const routes = new Hono();

  routes.get('/zernio', (c) => c.text('ok', 200));

  routes.post('/zernio', async (c) => {
    if (!service) {
      return c.json({ ok: false, error: 'webhook_not_configured' }, 503);
    }
    const rawBody = await c.req.text();
    const signature =
      c.req.header('x-zernio-signature') ??
      c.req.header('x-signature') ??
      c.req.header('x-hub-signature-256') ??
      null;
    const result = await service.handle({ rawBody, signature });

    if (result.status === 'applied') return c.json({ ok: true }, 200);
    if (result.status === 'duplicate') return c.json({ ok: true, duplicate: true }, 200);
    if (result.status === 'ignored') {
      return c.json({ ok: true, ignored: result.reasonCode }, 200);
    }
    if (result.status === 'invalid') {
      const status = result.reasonCode === 'invalid_signature' ? 403 : 400;
      return c.json({ ok: false, error: result.reasonCode }, status);
    }
    if (result.status === 'not_configured') {
      return c.json({ ok: false, error: 'webhook_not_configured' }, 503);
    }
    return c.json({ ok: false, error: 'webhook_failed' }, 500);
  });

  return routes;
}
