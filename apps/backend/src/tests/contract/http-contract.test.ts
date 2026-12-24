import { describe, expect, it } from 'vitest';
import { loadConfig } from '../../config/config.js';
import type { AppDependencies } from '../../http/app.js';
import { createApp } from '../../http/app.js';
import type { AuthVerifier, TokenVerification } from '../../infrastructure/supabase/auth-verifier.js';
import type { AssistantProfile } from '../../modules/assistant-config/assistant-repository.js';
import type { AssistantConfigUpdate } from '../../modules/assistant-config/assistant-schema.js';
import type { ConnectionProfile } from '../../modules/channels/connection-repository.js';
import type {
  ConversationMessageSummary,
  ConversationSummary,
} from '../../modules/conversations/conversation-contracts.js';
import { AppError } from '../../infrastructure/errors.js';
import {
  authorize,
  requireMemberActor,
  requirePlatformAdminActor,
} from '../../modules/identity/authorization.js';
import type { ActorResolution } from '../../modules/identity/actor.js';
import type { IdentityService } from '../../modules/identity/identity-service.js';
import type { Actor } from '../../modules/identity/permissions.js';
import type {
  PlatformTenantSummary,
  TenantMemberSummary,
  TenantProfile,
} from '../../modules/identity/tenant-repository.js';
import { createRecordingLogger } from '../helpers/recording-logger.js';

const TENANT_ALPHA = '11111111-1111-4111-8111-111111111111';
const TENANT_BETA = '22222222-2222-4222-8222-222222222222';

const adminAlpha: Actor = {
  kind: 'member',
  userId: '00000000-0000-4000-8000-000000000001',
  tenantId: TENANT_ALPHA,
  role: 'admin',
};
const operatorAlpha: Actor = {
  kind: 'member',
  userId: '00000000-0000-4000-8000-000000000002',
  tenantId: TENANT_ALPHA,
  role: 'operator',
};
const platformAdmin: Actor = {
  kind: 'platform_admin',
  userId: '00000000-0000-4000-8000-000000000003',
};

const tokens = new Map<string, { userId: string; actor: Actor }>([
  ['token-admin', { userId: adminAlpha.userId, actor: adminAlpha }],
  ['token-operator', { userId: operatorAlpha.userId, actor: operatorAlpha }],
  ['token-platform', { userId: platformAdmin.userId, actor: platformAdmin }],
]);

const tenantAlpha: TenantProfile = {
  id: TENANT_ALPHA,
  name: 'Negocio Sintético Alfa',
  status: 'active',
  createdAt: '2026-12-17T00:00:00.000Z',
  updatedAt: '2026-12-17T00:00:00.000Z',
};

const tenantBeta: TenantProfile = {
  id: TENANT_BETA,
  name: 'Negocio Sintético Beta',
  status: 'active',
  createdAt: '2026-12-17T00:00:00.000Z',
  updatedAt: '2026-12-17T00:00:00.000Z',
};

const assistantAlpha: AssistantProfile = {
  id: 'a1111111-1111-4111-8111-111111111111',
  tenantId: TENANT_ALPHA,
  name: 'Asistente Alfa',
  language: 'es',
  businessName: 'Almacén Alfa (sintético)',
  businessDescription: 'Descripción sintética',
  businessActivity: 'Artículos de oficina',
  businessGoal: 'Ayudar a elegir',
  tone: 'cercano',
  formality: 'neutral',
  responseLength: 'breve',
  useEmojis: true,
  customInstructions: 'Solo datos sintéticos',
  enabled: false,
  configRevision: '1',
  activationEpoch: '0',
  canQueryCatalog: false,
  canQueryKnowledge: false,
  canRecordPreferences: false,
  canRecommend: false,
  allowPriceInformation: false,
  allowAuthorizedDiscount: false,
  allowKnownAvailability: false,
  handoffOnPurchaseIntent: false,
  handoffOnUnauthorizedDiscount: false,
  handoffOnUnknownInformation: false,
  createdAt: '2026-12-17T00:00:00.000Z',
  updatedAt: '2026-12-17T00:00:00.000Z',
};

const validConfigUpdate: AssistantConfigUpdate = {
  identity: { name: 'Asistente Alfa Actualizado', language: 'es' },
  business: {
    name: 'Almacén Alfa (sintético)',
    description: 'Descripción sintética',
    activity: 'Artículos de oficina',
    goal: 'Ayudar a elegir',
  },
  communication: {
    tone: 'formal',
    formality: 'formal',
    responseLength: 'media',
    useEmojis: false,
  },
  customInstructions: 'Atiende con claridad.\nNo inventes precios.',
  capabilities: {
    queryCatalog: true,
    queryKnowledge: false,
    recordPreferences: false,
    recommendAlternatives: false,
  },
  policies: {
    priceInformation: true,
    authorizedDiscount: false,
    knownAvailability: false,
    handoffOnPurchaseIntent: true,
    handoffOnUnauthorizedDiscount: true,
    handoffOnUnknownInformation: false,
  },
};

const connectionAlpha: ConnectionProfile = {  id: 'c1111111-1111-4111-8111-111111111111',
  assistantId: assistantAlpha.id,
  channel: 'whatsapp',
  provider: 'zernio',
  externalConnectionKey: 'synthetic-alpha-connection',
  externalAccountId: 'synthetic-account-alpha',
  externalProfileId: null,
  phoneE164: null,
  status: 'disabled',
  configRevision: '1',
  createdAt: '2026-12-17T00:00:00.000Z',
  updatedAt: '2026-12-17T00:00:00.000Z',
};

const membersAlpha: TenantMemberSummary[] = [
  {
    userId: adminAlpha.userId,
    role: 'admin',
    status: 'active',
    createdAt: '2026-12-17T00:00:00.000Z',
    updatedAt: '2026-12-17T00:00:00.000Z',
  },
];

const platformTenants: PlatformTenantSummary[] = [
  { id: TENANT_ALPHA, name: 'Negocio Sintético Alfa', status: 'active', createdAt: '2026-12-17T00:00:00.000Z' },
  { id: TENANT_BETA, name: 'Negocio Sintético Beta', status: 'active', createdAt: '2026-12-17T00:00:00.000Z' },
];

const sampleConversation: ConversationSummary = {
  id: 'b1111111-1111-4111-8111-111111111111',
  contact: {
    displayName: 'Contacto Sintético',
    externalContactKey: 'synthetic-contact-alpha',
    phoneE164: null,
  },
  lastActivityAt: '2026-12-18T12:00:00.000Z',
  createdAt: '2026-12-18T11:00:00.000Z',
  archivedAt: null,
};

const sampleMessage: ConversationMessageSummary = {
  id: 'b2222222-2222-4222-8222-222222222222',
  seq: '1',
  direction: 'inbound',
  origin: 'customer',
  kind: 'text',
  body: 'Hola sintético',
  deliveryStatus: 'received',
  createdAt: '2026-12-18T11:59:00.000Z',
  acceptedAt: null,
};

function buildTestApp(options?: {
  failProxy?: boolean;
  healthFails?: boolean;
  logger?: ReturnType<typeof createRecordingLogger>;
}) {
  const logger = options?.logger ?? createRecordingLogger();
  const config = loadConfig({
    NODE_ENV: 'test',
    DATABASE_URL: 'postgresql://gradia_runtime:secret@127.0.0.1:54322/postgres',
    DATABASE_SSL: 'disable',
    SUPABASE_URL: 'http://127.0.0.1:54321',
    SUPABASE_ANON_KEY: 'a'.repeat(40),
    CORS_ALLOWED_ORIGINS: 'http://127.0.0.1:5173',
  });

  const authVerifier: AuthVerifier = {
    async verifyAccessToken(token: string): Promise<TokenVerification> {
      if (token === 'token-unavailable') return { ok: false, reason: 'unavailable' };
      const record = tokens.get(token);
      if (!record) return { ok: false, reason: 'invalid' };
      return { ok: true, userId: record.userId };
    },
  };

  const identity: IdentityService = {
    async resolveActor(userId: string): Promise<ActorResolution> {
      if (userId === 'user-inactive') return { ok: false, code: 'account_inactive' };
      if (userId === 'user-disabled-tenant') return { ok: false, code: 'tenant_disabled' };
      if (userId === 'user-none') return { ok: false, code: 'membership_required' };
      for (const record of tokens.values()) {
        if (record.userId === userId) return { ok: true, actor: record.actor };
      }
      return { ok: false, code: 'membership_required' };
    },
  };

  const crm: AppDependencies['crm'] = {
    async getTenantProfile(actor) {
      authorize(actor, 'tenant.read');
      if (options?.failProxy) throw new Error('detalle sensible de conexión');
      const member = requireMemberActor(actor);
      return member.tenantId === TENANT_BETA ? tenantBeta : tenantAlpha;
    },
    async getAssistantProfile(actor) {
      authorize(actor, 'assistant.read');
      requireMemberActor(actor);
      return assistantAlpha;
    },
    async updateAssistantConfig(actor, input) {
      authorize(actor, 'assistant.manage');
      const member = requireMemberActor(actor);
      return {
        ...assistantAlpha,
        name: input.identity.name,
        language: input.identity.language,
        businessName: input.business.name,
        businessDescription: input.business.description,
        businessActivity: input.business.activity,
        businessGoal: input.business.goal,
        tone: input.communication.tone,
        formality: input.communication.formality,
        responseLength: input.communication.responseLength,
        useEmojis: input.communication.useEmojis,
        customInstructions: input.customInstructions,
        canQueryCatalog: input.capabilities.queryCatalog,
        canQueryKnowledge: input.capabilities.queryKnowledge,
        canRecordPreferences: input.capabilities.recordPreferences,
        canRecommend: input.capabilities.recommendAlternatives,
        allowPriceInformation: input.policies.priceInformation,
        allowAuthorizedDiscount: input.policies.authorizedDiscount,
        allowKnownAvailability: input.policies.knownAvailability,
        handoffOnPurchaseIntent: input.policies.handoffOnPurchaseIntent,
        handoffOnUnauthorizedDiscount: input.policies.handoffOnUnauthorizedDiscount,
        handoffOnUnknownInformation: input.policies.handoffOnUnknownInformation,
        configRevision: String(Number(assistantAlpha.configRevision) + 1),
        tenantId: member.tenantId,
      };
    },
    async updateAssistantActivation(actor, enabled) {
      authorize(actor, 'assistant.manage');
      requireMemberActor(actor);
      return {
        ...assistantAlpha,
        enabled,
        activationEpoch: String(Number(assistantAlpha.activationEpoch) + (enabled ? 1 : 0)),
      };
    },
    async getConnectionProfile(actor) {
      authorize(actor, 'connection.read');
      requireMemberActor(actor);
      return connectionAlpha;
    },
    async listTenantMembers(actor) {
      authorize(actor, 'members.read');
      requireMemberActor(actor);
      return membersAlpha;
    },
    async listPlatformTenants(actor) {
      authorize(actor, 'platform.tenants.read');
      requirePlatformAdminActor(actor);
      return platformTenants;
    },
    async listConversations(actor) {
      authorize(actor, 'conversations.read');
      requireMemberActor(actor);
      return { conversations: [sampleConversation], nextCursor: null };
    },
    async getConversationHistory(actor, conversationId) {
      authorize(actor, 'conversations.read');
      requireMemberActor(actor);
      if (conversationId !== sampleConversation.id) {
        throw new AppError('not_found', 404, 'Conversación no encontrada');
      }
      return {
        conversation: sampleConversation,
        messages: [sampleMessage],
        hasMore: false,
        nextBeforeSeq: null,
      };
    },
    async listConversationTraces(actor, conversationId) {
      authorize(actor, 'conversations.read');
      requireMemberActor(actor);
      if (conversationId !== sampleConversation.id) {
        throw new AppError('not_found', 404, 'Conversación no encontrada');
      }
      return { traces: [] };
    },
    async archiveConversation(actor, conversationId) {
      authorize(actor, 'conversations.manage');
      requireMemberActor(actor);
      if (conversationId !== sampleConversation.id) {
        throw new AppError('not_found', 404, 'Conversación no encontrada');
      }
      return { conversation: { ...sampleConversation, archivedAt: new Date().toISOString() } };
    },
  };

  const app = createApp({
    config,
    logger,
    authVerifier,
    identity,
    crm,
    healthCheck: async () => {
      if (options?.healthFails) throw new Error('sin conexión');
    },
  });

  return { app, logger };
}

function bearer(token: string): { headers: { authorization: string } } {
  return { headers: { authorization: `Bearer ${token}` } };
}

async function jsonOf<T>(response: Response): Promise<T> {
  return (await response.json()) as T;
}

type ErrorBody = { error: { code: string; message: string } };

describe('contrato HTTP de A01 con dependencias falsas', () => {
  it('expone /health sin secretos y devuelve 503 si la dependencia falla', async () => {
    const { app } = buildTestApp();
    const ok = await app.request('/health');
    expect(ok.status).toBe(200);
    expect(await ok.json()).toEqual({ status: 'ok' });

    const unavailable = await buildTestApp({ healthFails: true }).app.request('/health');
    expect(unavailable.status).toBe(503);
    expect(await unavailable.json()).toEqual({ status: 'unavailable' });
  });

  it('rechaza credenciales ausentes, malformadas o inválidas con 401', async () => {
    const { app } = buildTestApp();
    for (const init of [
      undefined,
      { headers: { authorization: 'Basic abc' } },
      { headers: { authorization: 'Bearer' } },
      bearer('token-inexistente'),
    ]) {
      const response = await app.request('/api/session', init);
      expect(response.status).toBe(401);
      const body = await jsonOf<ErrorBody>(response);
      expect(body.error.code).toBe('unauthenticated');
    }

    const missing = await app.request('/api/session');
    expect((await jsonOf<ErrorBody>(missing)).error.message).toBe('Credenciales requeridas');
    const forged = await app.request('/api/session', bearer('token-inexistente'));
    expect((await jsonOf<ErrorBody>(forged)).error.message).toBe('Credenciales inválidas');
  });

  it('distingue auth no disponible (503) de identidad revocada (403)', async () => {
    const { app } = buildTestApp();
    const unavailable = await app.request('/api/session', bearer('token-unavailable'));
    expect(unavailable.status).toBe(503);
    expect((await jsonOf<ErrorBody>(unavailable)).error.code).toBe('auth_unavailable');

    const inactive = await app.request('/api/session', bearer('token-inactive'));
    expect(inactive.status).toBe(401);

    // Los actores se resuelven en el middleware de identidad; probamos sus
    // códigos de fallo con un verificador que devuelve usuarios concretos.
    const verifier: AuthVerifier = {
      async verifyAccessToken() {
        return { ok: true, userId: 'user-inactive' };
      },
    };
    const identity: IdentityService = {
      async resolveActor() {
        return { ok: false, code: 'account_inactive' };
      },
    };
    const app2 = createApp({
      config: loadConfig({
        NODE_ENV: 'test',
        DATABASE_URL: 'postgresql://gradia_runtime:secret@127.0.0.1:54322/postgres',
        DATABASE_SSL: 'disable',
        SUPABASE_URL: 'http://127.0.0.1:54321',
        SUPABASE_ANON_KEY: 'a'.repeat(40),
        CORS_ALLOWED_ORIGINS: 'http://127.0.0.1:5173',
      }),
      logger: createRecordingLogger(),
      authVerifier: verifier,
      identity,
      crm: {} as AppDependencies['crm'],
      healthCheck: async () => undefined,
    });
    const revoked = await app2.request('/api/session', bearer('token-inactivo'));
    expect(revoked.status).toBe(403);
    expect((await jsonOf<ErrorBody>(revoked)).error.code).toBe('account_inactive');
  });

  it('devuelve la sesión y los datos del tenant del actor ignorando IDs manipulados', async () => {
    const { app, logger } = buildTestApp();
    const response = await app.request(
      `/api/session?tenantId=${TENANT_BETA}`,
      bearer('token-admin'),
    );
    expect(response.status).toBe(200);
    expect(response.headers.get('x-request-id')).toBeTruthy();
    expect(await response.json()).toEqual({
      actor: { kind: 'member', userId: adminAlpha.userId, role: 'admin', tenantId: TENANT_ALPHA },
    });

    const tenant = await app.request(
      `/api/tenant?tenantId=${TENANT_BETA}`,
      { headers: { authorization: 'Bearer token-admin', 'x-tenant-id': TENANT_BETA } },
    );
    expect(tenant.status).toBe(200);
    expect((await jsonOf<{ tenant: { id: string } }>(tenant)).tenant.id).toBe(TENANT_ALPHA);

    const serializedLogs = JSON.stringify(logger.entries);
    expect(serializedLogs).not.toContain('token-admin');
    expect(serializedLogs).not.toContain('authorization');
    expect(logger.entries.some((entry) => entry.event === 'http.request')).toBe(true);
  });

  it('aplica permisos por rol sin confiar en la UI', async () => {
    const { app } = buildTestApp();

    const operatorConnection = await app.request('/api/connection', bearer('token-operator'));
    expect(operatorConnection.status).toBe(403);
    expect((await jsonOf<ErrorBody>(operatorConnection)).error.code).toBe('forbidden');

    const operatorMembers = await app.request('/api/tenant/members', bearer('token-operator'));
    expect(operatorMembers.status).toBe(403);

    const operatorAssistant = await app.request('/api/assistant', bearer('token-operator'));
    expect(operatorAssistant.status).toBe(200);

    const adminConnection = await app.request('/api/connection', bearer('token-admin'));
    expect(adminConnection.status).toBe(200);
    const connectionBody = await jsonOf<{
      connection: { externalConnectionKey: string };
    }>(adminConnection);
    expect(connectionBody.connection.externalConnectionKey).toBe('synthetic-alpha-connection');
    expect(JSON.stringify(connectionBody)).not.toContain('credential');

    const adminMembers = await app.request('/api/tenant/members', bearer('token-admin'));
    expect(adminMembers.status).toBe(200);
    expect((await jsonOf<{ members: unknown[] }>(adminMembers)).members).toHaveLength(1);
  });

  it('el superadministrador solo accede a metadatos de plataforma', async () => {
    const { app } = buildTestApp();

    const session = await app.request('/api/session', bearer('token-platform'));
    expect(session.status).toBe(200);
    expect((await jsonOf<{ actor: unknown }>(session)).actor).toEqual({
      kind: 'platform_admin',
      userId: platformAdmin.userId,
      role: 'platform_admin',
    });

    const tenants = await app.request('/api/platform/tenants', bearer('token-platform'));
    expect(tenants.status).toBe(200);
    const tenantBody = await jsonOf<{ tenants: Array<Record<string, unknown>> }>(tenants);
    expect(tenantBody.tenants).toHaveLength(2);
    const firstTenant = tenantBody.tenants[0];
    expect(firstTenant).toBeDefined();
    expect(Object.keys(firstTenant ?? {}).sort()).toEqual(
      ['createdAt', 'id', 'name', 'status'].sort(),
    );

    for (const path of ['/api/tenant', '/api/assistant', '/api/connection', '/api/tenant/members']) {
      const denied = await app.request(path, bearer('token-platform'));
      expect(denied.status).toBe(403);
      expect((await jsonOf<ErrorBody>(denied)).error.code).toBe('forbidden');
    }

    const adminPlatform = await app.request('/api/platform/tenants', bearer('token-admin'));
    expect(adminPlatform.status).toBe(403);
  });

  it('no monta superficies heredadas de Mastra/smoke', async () => {
    const { app } = buildTestApp();
    for (const path of ['/api/working-memory', '/api/smoke/run']) {
      const withAuth = await app.request(path, bearer('token-admin'));
      expect(withAuth.status).toBe(404);
      expect((await jsonOf<ErrorBody>(withAuth)).error.code).toBe('not_found');
    }
    const withoutAuth = await app.request('/mastra');
    expect(withoutAuth.status).toBe(404);
  });

  it('expone la bandeja mínima solo a miembros autorizados con DTO público', async () => {
    const { app } = buildTestApp();
    const list = await app.request('/api/conversations', bearer('token-operator'));
    expect(list.status).toBe(200);
    expect(await list.json()).toEqual({
      conversations: [sampleConversation],
      nextCursor: null,
    });

    const history = await app.request(
      `/api/conversations/${sampleConversation.id}/messages`,
      bearer('token-operator'),
    );
    expect(history.status).toBe(200);
    expect(await history.json()).toEqual({
      conversation: sampleConversation,
      messages: [sampleMessage],
      hasMore: false,
      nextBeforeSeq: null,
    });

    const denied = await app.request('/api/conversations', bearer('token-platform'));
    expect(denied.status).toBe(403);
    expect((await jsonOf<ErrorBody>(denied)).error.code).toBe('forbidden');

    const missing = await app.request(
      '/api/conversations/00000000-0000-4000-8000-000000000000/messages',
      bearer('token-admin'),
    );
    expect(missing.status).toBe(404);
    expect((await jsonOf<ErrorBody>(missing)).error.code).toBe('not_found');
  });

  it('aplica CORS solo a orígenes permitidos y responde preflight', async () => {
    const { app } = buildTestApp();
    const allowed = await app.request('/health', {
      headers: { origin: 'http://127.0.0.1:5173' },
    });
    expect(allowed.headers.get('access-control-allow-origin')).toBe('http://127.0.0.1:5173');
    expect(allowed.headers.get('vary')).toBe('Origin');

    const disallowed = await app.request('/health', {
      headers: { origin: 'https://malicioso.example.test' },
    });
    expect(disallowed.headers.get('access-control-allow-origin')).toBeNull();

    const preflight = await app.request('/api/tenant', {
      method: 'OPTIONS',
      headers: {
        origin: 'http://127.0.0.1:5173',
        'access-control-request-method': 'GET',
      },
    });
    expect(preflight.status).toBe(204);
    expect(preflight.headers.get('access-control-allow-methods')).toContain('GET');
  });

  it('no filtra detalles internos en errores 500', async () => {
    const { app, logger } = buildTestApp({ failProxy: true });
    const response = await app.request('/api/tenant', bearer('token-admin'));
    expect(response.status).toBe(500);
    expect(await response.json()).toEqual({
      error: { code: 'internal_error', message: 'Error interno' },
    });
    const serializedLogs = JSON.stringify(logger.entries);
    expect(serializedLogs).not.toContain('detalle sensible');
    expect(serializedLogs).toContain('http.unhandled_error');
  });

  it('el administrador actualiza las seis secciones sin exponer controles protegidos', async () => {
    const { app, logger } = buildTestApp();
    const response = await app.request('/api/assistant', {
      method: 'PUT',
      headers: {
        ...bearer('token-admin').headers,
        'content-type': 'application/json',
      },
      body: JSON.stringify(validConfigUpdate),
    });
    expect(response.status).toBe(200);
    const raw = await response.text();
    expect(raw).not.toContain('Reglas base protegidas');
    expect(raw).not.toContain('systemPrompt');
    expect(raw).not.toContain('Reglas internas');
    const body = JSON.parse(raw) as {
      assistant: {
        name: string;
        tone: string;
        customInstructions: string;
        canQueryCatalog: boolean;
        allowPriceInformation: boolean;
        allowAuthorizedDiscount: boolean;
        configRevision: string;
      };
    };
    expect(body.assistant.name).toBe('Asistente Alfa Actualizado');
    expect(body.assistant.tone).toBe('formal');
    expect(body.assistant.customInstructions).toBe(
      'Atiende con claridad.\nNo inventes precios.',
    );
    expect(body.assistant.canQueryCatalog).toBe(true);
    expect(body.assistant.allowPriceInformation).toBe(true);
    expect(body.assistant.allowAuthorizedDiscount).toBe(false);
    expect(body.assistant.configRevision).toBe('2');
    expect(JSON.stringify(logger.entries)).not.toContain('No inventes precios');
  });

  it('solo el administrador puede actualizar configuración o activación', async () => {
    const { app } = buildTestApp();
    for (const token of ['token-operator', 'token-platform']) {
      const configResponse = await app.request('/api/assistant', {
        method: 'PUT',
        headers: { ...bearer(token).headers, 'content-type': 'application/json' },
        body: JSON.stringify(validConfigUpdate),
      });
      expect(configResponse.status).toBe(403);
      expect((await jsonOf<ErrorBody>(configResponse)).error.code).toBe('forbidden');

      const activationResponse = await app.request('/api/assistant/activation', {
        method: 'PUT',
        headers: { ...bearer(token).headers, 'content-type': 'application/json' },
        body: JSON.stringify({ enabled: true }),
      });
      expect(activationResponse.status).toBe(403);
      expect((await jsonOf<ErrorBody>(activationResponse)).error.code).toBe('forbidden');
    }

    const activation = await app.request('/api/assistant/activation', {
      method: 'PUT',
      headers: { ...bearer('token-admin').headers, 'content-type': 'application/json' },
      body: JSON.stringify({ enabled: true }),
    });
    expect(activation.status).toBe(200);
    const body = await jsonOf<{ assistant: { enabled: boolean; activationEpoch: string } }>(activation);
    expect(body.assistant.enabled).toBe(true);
    expect(body.assistant.activationEpoch).toBe('1');
  });

  it('rechaza payloads inválidos, campos protegidos y JSON malformado con 400 saneado', async () => {
    const { app } = buildTestApp();
    const invalidBodies: unknown[] = [
      { ...validConfigUpdate, systemPrompt: 'Reemplazar reglas protegidas' },
      { ...validConfigUpdate, enabled: true },
      { ...validConfigUpdate, tenantId: TENANT_BETA },
      {
        ...validConfigUpdate,
        communication: { ...validConfigUpdate.communication, tone: 'agresivo' },
      },
      { ...validConfigUpdate, capabilities: { queryCatalog: true } },
      { ...validConfigUpdate, customInstructions: 'x'.repeat(2001) },
    ];
    for (const body of invalidBodies) {
      const response = await app.request('/api/assistant', {
        method: 'PUT',
        headers: { ...bearer('token-admin').headers, 'content-type': 'application/json' },
        body: JSON.stringify(body),
      });
      expect(response.status).toBe(400);
      expect(await jsonOf<ErrorBody>(response)).toEqual({
        error: { code: 'invalid_request', message: 'Configuración inválida' },
      });
    }

    const malformed = await app.request('/api/assistant', {
      method: 'PUT',
      headers: { ...bearer('token-admin').headers, 'content-type': 'application/json' },
      body: '{no-json',
    });
    expect(malformed.status).toBe(400);
    expect((await jsonOf<ErrorBody>(malformed)).error.code).toBe('invalid_request');

    for (const body of [{ enabled: 'true' }, { enabled: true, extra: true }, {}]) {
      const response = await app.request('/api/assistant/activation', {
        method: 'PUT',
        headers: { ...bearer('token-admin').headers, 'content-type': 'application/json' },
        body: JSON.stringify(body),
      });
      expect(response.status).toBe(400);
      expect((await jsonOf<ErrorBody>(response)).error.message).toBe('Solicitud inválida');
    }
  });
});
