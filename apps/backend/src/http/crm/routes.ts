import type { Context } from 'hono';
import { Hono } from 'hono';
import type { CrmService } from '../../application/crm-service.js';
import { AppError } from '../../infrastructure/errors.js';
import {
  parseAssistantActivationUpdate,
  parseAssistantConfigUpdate,
} from '../../modules/assistant-config/assistant-schema.js';
import { toSessionProfile } from '../../modules/identity/actor.js';
import type { AppEnv } from '../types.js';

async function readJsonBody(c: Context<AppEnv>): Promise<unknown> {
  try {
    return await c.req.json();
  } catch {
    throw new AppError('invalid_request', 400, 'Solicitud inválida');
  }
}

export function createCrmRoutes(crm: CrmService): Hono<AppEnv> {
  const routes = new Hono<AppEnv>();

  routes.get('/session', (c) => {
    const actor = c.get('actor');
    return c.json({ actor: toSessionProfile(actor) });
  });

  routes.get('/tenant', async (c) => {
    const tenant = await crm.getTenantProfile(c.get('actor'));
    return c.json({ tenant });
  });

  routes.get('/assistant', async (c) => {
    const assistant = await crm.getAssistantProfile(c.get('actor'));
    return c.json({ assistant });
  });

  routes.put('/assistant', async (c) => {
    const input = parseAssistantConfigUpdate(await readJsonBody(c));
    const assistant = await crm.updateAssistantConfig(c.get('actor'), input);
    return c.json({ assistant });
  });

  routes.put('/assistant/activation', async (c) => {
    const input = parseAssistantActivationUpdate(await readJsonBody(c));
    const assistant = await crm.updateAssistantActivation(c.get('actor'), input.enabled);
    return c.json({ assistant });
  });

  routes.get('/connection', async (c) => {
    const connection = await crm.getConnectionProfile(c.get('actor'));
    return c.json({ connection });
  });

  routes.get('/tenant/members', async (c) => {
    const members = await crm.listTenantMembers(c.get('actor'));
    return c.json({ members });
  });

  routes.get('/platform/tenants', async (c) => {
    const tenants = await crm.listPlatformTenants(c.get('actor'));
    return c.json({ tenants });
  });

  routes.get('/conversations', async (c) => {
    const result = await crm.listConversations(c.get('actor'), c.req.query());
    return c.json(result);
  });

  routes.get('/conversations/:conversationId/messages', async (c) => {
    const result = await crm.getConversationHistory(
      c.get('actor'),
      c.req.param('conversationId'),
      c.req.query(),
    );
    return c.json(result);
  });

  routes.post('/conversations/:conversationId/archive', async (c) => {
    const result = await crm.archiveConversation(c.get('actor'), c.req.param('conversationId'));
    return c.json(result);
  });

  routes.get('/conversations/:conversationId/traces', async (c) => {
    const result = await crm.listConversationTraces(
      c.get('actor'),
      c.req.param('conversationId'),
      c.req.query(),
    );
    return c.json(result);
  });

  return routes;
}
