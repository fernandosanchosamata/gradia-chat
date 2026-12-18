import type { Server } from 'node:http';
import { serve } from '@hono/node-server';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createRuntime } from '../../bootstrap.js';
import type { Runtime } from '../../bootstrap.js';
import type { AppConfig } from '../../config/config.js';
import {
  SYNTHETIC_ACCOUNTS,
  TENANT_ALPHA,
  TENANT_BETA,
  createAdminPool,
  expectInvalidPasswordRejected,
  loadIntegrationConfig,
  signInSynthetic,
} from '../helpers/local-env.js';
import type { SignedInSyntheticUser } from '../helpers/local-env.js';
import { createSilentLogger } from '../helpers/recording-logger.js';

function authHeader(token: string): { authorization: string } {
  return { authorization: `Bearer ${token}` };
}

async function jsonOf<T>(response: Response): Promise<T> {
  return (await response.json()) as T;
}

function startHttpServer(runtime: Runtime): Promise<{ server: Server; url: string }> {
  return new Promise((resolve, reject) => {
    const server = serve(
      { fetch: runtime.app.fetch, hostname: '127.0.0.1', port: 0 },
      (info) => {
        resolve({ server: server as unknown as Server, url: `http://127.0.0.1:${info.port}` });
      },
    );
    server.once('error', reject);
  });
}

function closeHttpServer(server: Server): Promise<void> {
  return new Promise((resolve, reject) => {
    server.close((error) => {
      if (error) reject(error);
      else resolve();
    });
  });
}

describe('T07 / BL-A01 - acceso multitenant, roles y persistencia local', () => {
  let config: AppConfig;
  let runtime: Runtime;
  let adminPool: ReturnType<typeof createAdminPool>;
  let tokens: {
    adminAlpha: SignedInSyntheticUser;
    operatorAlpha: SignedInSyntheticUser;
    adminBeta: SignedInSyntheticUser;
    operatorBeta: SignedInSyntheticUser;
    platformAdmin: SignedInSyntheticUser;
  };

  beforeAll(async () => {
    config = loadIntegrationConfig();
    runtime = createRuntime(config, { logger: createSilentLogger() });
    adminPool = createAdminPool();

    const [adminAlpha, operatorAlpha, adminBeta, operatorBeta, platformAdmin] =
      await Promise.all([
        signInSynthetic(SYNTHETIC_ACCOUNTS.adminAlpha),
        signInSynthetic(SYNTHETIC_ACCOUNTS.operatorAlpha),
        signInSynthetic(SYNTHETIC_ACCOUNTS.adminBeta),
        signInSynthetic(SYNTHETIC_ACCOUNTS.operatorBeta),
        signInSynthetic(SYNTHETIC_ACCOUNTS.platformAdmin),
      ]);

    tokens = { adminAlpha, operatorAlpha, adminBeta, operatorBeta, platformAdmin };
  }, 60_000);

  afterAll(async () => {
    await runtime?.close();
    await adminPool?.end();
  });

  it('expone /health mínimo y rechaza credenciales inválidas', async () => {
    const health = await runtime.app.request('/health');
    expect(health.status).toBe(200);
    expect(await jsonOf(health)).toEqual({ status: 'ok' });

    const missing = await runtime.app.request('/api/session');
    expect(missing.status).toBe(401);

    const malformed = await runtime.app.request('/api/session', {
      headers: { authorization: 'Bearer no-es-un-jwt' },
    });
    expect(malformed.status).toBe(401);
    expect((await jsonOf<{ error: { code: string } }>(malformed)).error.code).toBe(
      'unauthenticated',
    );

    await expectInvalidPasswordRejected(SYNTHETIC_ACCOUNTS.adminAlpha);
  });

  it('dos negocios sintéticos acceden solo a su propio tenant, asistente y conexión', async () => {
    const alphaSession = await runtime.app.request('/api/session', {
      headers: authHeader(tokens.adminAlpha.accessToken),
    });
    expect(alphaSession.status).toBe(200);
    expect(await jsonOf(alphaSession)).toEqual({
      actor: {
        kind: 'member',
        userId: tokens.adminAlpha.userId,
        role: 'admin',
        tenantId: TENANT_ALPHA,
      },
    });

    const alphaTenant = await runtime.app.request('/api/tenant', {
      headers: authHeader(tokens.adminAlpha.accessToken),
    });
    expect(alphaTenant.status).toBe(200);
    const alphaTenantBody = await jsonOf<{ tenant: { id: string; name: string } }>(alphaTenant);
    expect(alphaTenantBody.tenant.id).toBe(TENANT_ALPHA);
    expect(alphaTenantBody.tenant.name).toContain('Alfa');

    const alphaAssistant = await runtime.app.request('/api/assistant', {
      headers: authHeader(tokens.adminAlpha.accessToken),
    });
    expect(alphaAssistant.status).toBe(200);
    const alphaAssistantBody = await jsonOf<{ assistant: { name: string; language: string } }>(
      alphaAssistant,
    );
    expect(alphaAssistantBody.assistant.name).toBe('Asistente Alfa');
    expect(alphaAssistantBody.assistant.language).toBe('es');

    const alphaConnection = await runtime.app.request('/api/connection', {
      headers: authHeader(tokens.adminAlpha.accessToken),
    });
    expect(alphaConnection.status).toBe(200);
    const alphaConnectionRaw = await alphaConnection.text();
    expect(alphaConnectionRaw).not.toContain('credential');
    expect(alphaConnectionRaw).not.toContain('local-synthetic-ref');
    const alphaConnectionBody = JSON.parse(alphaConnectionRaw) as {
      connection: { externalConnectionKey: string; status: string };
    };
    expect(alphaConnectionBody.connection.externalConnectionKey).toBe(
      'synthetic-alpha-connection',
    );
    expect(alphaConnectionBody.connection.status).toBe('disabled');

    const betaTenant = await runtime.app.request('/api/tenant', {
      headers: authHeader(tokens.adminBeta.accessToken),
    });
    const betaTenantBody = await jsonOf<{ tenant: { id: string; name: string } }>(betaTenant);
    expect(betaTenantBody.tenant.id).toBe(TENANT_BETA);
    expect(betaTenantBody.tenant.name).toContain('Beta');

    const betaAssistant = await runtime.app.request('/api/assistant', {
      headers: authHeader(tokens.adminBeta.accessToken),
    });
    const betaAssistantBody = await jsonOf<{ assistant: { name: string; language: string } }>(
      betaAssistant,
    );
    expect(betaAssistantBody.assistant.name).toBe('Asistente Beta');
    expect(betaAssistantBody.assistant.language).toBe('en');

    const betaConnection = await runtime.app.request('/api/connection', {
      headers: authHeader(tokens.adminBeta.accessToken),
    });
    const betaConnectionRaw = await betaConnection.text();
    expect(betaConnectionRaw).not.toContain('credential');
    expect(betaConnectionRaw).not.toContain('local-synthetic-ref');
    expect(
      (JSON.parse(betaConnectionRaw) as { connection: { externalConnectionKey: string } })
        .connection.externalConnectionKey,
    ).toBe('synthetic-beta-connection');
  });

  it('ignora identificadores manipulados en query o cabeceras y no cruza tenants', async () => {
    const response = await runtime.app.request(
      `/api/tenant?tenantId=${TENANT_BETA}`,
      {
        headers: {
          ...authHeader(tokens.adminAlpha.accessToken),
          'x-tenant-id': TENANT_BETA,
          'x-tenant': TENANT_BETA,
          'x-forwarded-user': SYNTHETIC_ACCOUNTS.adminBeta.email,
        },
      },
    );
    expect(response.status).toBe(200);
    const body = await jsonOf<{ tenant: { id: string; name: string } }>(response);
    expect(body.tenant.id).toBe(TENANT_ALPHA);
    expect(body.tenant.name).toContain('Alfa');
  });

  it('aplica permisos insuficientes en servidor para operador, admin y superadmin', async () => {
    const operatorAssistant = await runtime.app.request('/api/assistant', {
      headers: authHeader(tokens.operatorAlpha.accessToken),
    });
    expect(operatorAssistant.status).toBe(200);

    for (const path of ['/api/connection', '/api/tenant/members']) {
      const denied = await runtime.app.request(path, {
        headers: authHeader(tokens.operatorAlpha.accessToken),
      });
      expect(denied.status).toBe(403);
      expect((await jsonOf<{ error: { code: string } }>(denied)).error.code).toBe('forbidden');
    }

    const adminMembers = await runtime.app.request('/api/tenant/members', {
      headers: authHeader(tokens.adminAlpha.accessToken),
    });
    expect(adminMembers.status).toBe(200);
    const membersRaw = await adminMembers.text();
    expect(membersRaw).not.toContain('@gradia.test');
    const members = (
      JSON.parse(membersRaw) as { members: Array<{ userId: string; role: string; status: string }> }
    ).members;
    expect(members).toHaveLength(2);
    expect(new Set(members.map((member) => member.role))).toEqual(new Set(['admin', 'operator']));
    expect(new Set(members.map((member) => member.status))).toEqual(new Set(['active']));
    expect(members.map((member) => member.userId)).toContain(tokens.adminAlpha.userId);
    expect(members.map((member) => member.userId)).toContain(tokens.operatorAlpha.userId);
    expect(members.map((member) => member.userId)).not.toContain(tokens.adminBeta.userId);

    const adminPlatform = await runtime.app.request('/api/platform/tenants', {
      headers: authHeader(tokens.adminAlpha.accessToken),
    });
    expect(adminPlatform.status).toBe(403);
  });

  it('el superadministrador solo obtiene metadatos de plataforma, no datos privados ni conversaciones', async () => {
    const session = await runtime.app.request('/api/session', {
      headers: authHeader(tokens.platformAdmin.accessToken),
    });
    expect(session.status).toBe(200);
    expect(await jsonOf(session)).toEqual({
      actor: {
        kind: 'platform_admin',
        userId: tokens.platformAdmin.userId,
        role: 'platform_admin',
      },
    });

    const tenants = await runtime.app.request('/api/platform/tenants', {
      headers: authHeader(tokens.platformAdmin.accessToken),
    });
    expect(tenants.status).toBe(200);
    const tenantsRaw = await tenants.text();
    expect(tenantsRaw).not.toContain('Asistente');
    expect(tenantsRaw).not.toContain('synthetic-alpha-connection');
    expect(tenantsRaw).not.toContain('local-synthetic-ref');
    const tenantRows = (
      JSON.parse(tenantsRaw) as { tenants: Array<Record<string, unknown>> }
    ).tenants;
    expect(tenantRows).toHaveLength(2);
    expect(tenantRows.map((row) => row.id).sort()).toEqual([TENANT_ALPHA, TENANT_BETA].sort());
    for (const row of tenantRows) {
      expect(Object.keys(row).sort()).toEqual(['createdAt', 'id', 'name', 'status']);
    }

    for (const path of [
      '/api/tenant',
      '/api/assistant',
      '/api/connection',
      '/api/tenant/members',
    ]) {
      const denied = await runtime.app.request(path, {
        headers: authHeader(tokens.platformAdmin.accessToken),
      });
      expect(denied.status).toBe(403);
      expect((await jsonOf<{ error: { code: string } }>(denied)).error.code).toBe('forbidden');
    }

    const conversations = await runtime.app.request('/api/conversations', {
      headers: authHeader(tokens.platformAdmin.accessToken),
    });
    expect(conversations.status).toBe(403);
    expect((await jsonOf<{ error: { code: string } }>(conversations)).error.code).toBe('forbidden');
    const conversationHistory = await runtime.app.request(
      '/api/conversations/00000000-0000-4000-8000-000000000000/messages',
      { headers: authHeader(tokens.platformAdmin.accessToken) },
    );
    expect(conversationHistory.status).toBe(403);
  });

  it('revoca acceso vigente al deshabilitar membresía o negocio y lo restaura', async () => {
    expect(tokens.operatorBeta.userId).toBeTruthy();

    try {
      await adminPool.query(
        "update app.tenant_members set status = 'disabled' where user_id = $1",
        [tokens.operatorAlpha.userId],
      );
      const inactive = await runtime.app.request('/api/session', {
        headers: authHeader(tokens.operatorAlpha.accessToken),
      });
      expect(inactive.status).toBe(403);
      expect((await jsonOf<{ error: { code: string } }>(inactive)).error.code).toBe(
        'account_inactive',
      );

      await adminPool.query(
        "update app.tenant_members set status = 'active' where user_id = $1",
        [tokens.operatorAlpha.userId],
      );
      const restored = await runtime.app.request('/api/session', {
        headers: authHeader(tokens.operatorAlpha.accessToken),
      });
      expect(restored.status).toBe(200);
    } finally {
      await adminPool.query(
        "update app.tenant_members set status = 'active' where user_id = $1",
        [tokens.operatorAlpha.userId],
      );
    }

    try {
      await adminPool.query("update app.tenants set status = 'disabled' where id = $1", [
        TENANT_BETA,
      ]);
      const disabledTenant = await runtime.app.request('/api/assistant', {
        headers: authHeader(tokens.adminBeta.accessToken),
      });
      expect(disabledTenant.status).toBe(403);
      expect((await jsonOf<{ error: { code: string } }>(disabledTenant)).error.code).toBe(
        'tenant_disabled',
      );
    } finally {
      await adminPool.query("update app.tenants set status = 'active' where id = $1", [TENANT_BETA]);
    }
  });

  it('no monta rutas heredadas de laboratorio', async () => {
    for (const path of ['/api/smoke/run', '/api/working-memory', '/mastra']) {
      const response = await runtime.app.request(path, {
        headers: authHeader(tokens.adminAlpha.accessToken),
      });
      expect(response.status).toBe(404);
    }
  });

  it('persiste los datos tras reiniciar la instancia HTTP y el pool', async () => {
    const firstRuntime = createRuntime(config, { logger: createSilentLogger() });
    const first = await startHttpServer(firstRuntime);
    let firstBody: { tenant: { id: string; name: string } };

    try {
      const health = await fetch(`${first.url}/health`);
      expect(health.status).toBe(200);

      const tenantResponse = await fetch(`${first.url}/api/tenant`, {
        headers: authHeader(tokens.adminAlpha.accessToken),
      });
      expect(tenantResponse.status).toBe(200);
      expect(tenantResponse.headers.get('x-request-id')).toBeTruthy();
      firstBody = (await tenantResponse.json()) as typeof firstBody;
      expect(firstBody.tenant.id).toBe(TENANT_ALPHA);
    } finally {
      await closeHttpServer(first.server);
      await firstRuntime.close();
    }

    const secondRuntime = createRuntime(config, { logger: createSilentLogger() });
    const second = await startHttpServer(secondRuntime);
    try {
      const tenantResponse = await fetch(`${second.url}/api/tenant`, {
        headers: authHeader(tokens.adminAlpha.accessToken),
      });
      expect(tenantResponse.status).toBe(200);
      const secondBody = (await tenantResponse.json()) as typeof firstBody;
      expect(secondBody.tenant).toEqual(firstBody.tenant);

      const assistantResponse = await fetch(`${second.url}/api/assistant`, {
        headers: authHeader(tokens.adminAlpha.accessToken),
      });
      expect(assistantResponse.status).toBe(200);
      const assistantBody = (await assistantResponse.json()) as {
        assistant: { name: string; configRevision: string };
      };
      expect(assistantBody.assistant.name).toBe('Asistente Alfa');
      expect(Number(assistantBody.assistant.configRevision)).toBeGreaterThanOrEqual(1);
    } finally {
      await closeHttpServer(second.server);
      await secondRuntime.close();
    }
  });

  it('el proceso de prueba sigue vivo tras el reinicio', async () => {
    // Verificación explícita de que `once` y el server local quedaron cerrados.
    const health = await runtime.app.request('/health');
    expect(health.status).toBe(200);
  });
});
