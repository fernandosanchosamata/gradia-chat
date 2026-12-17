import { Hono } from 'hono';
import type { CrmService } from '../../application/crm-service.js';
import { toSessionProfile } from '../../modules/identity/actor.js';
import type { AppEnv } from '../types.js';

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

  return routes;
}
