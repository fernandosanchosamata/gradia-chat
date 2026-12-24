import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createRuntime } from '../../bootstrap.js';
import type { Runtime } from '../../bootstrap.js';
import type { AppConfig } from '../../config/config.js';
import {
  SYNTHETIC_ACCOUNTS,
  TENANT_ALPHA,
  TENANT_BETA,
  createAdminPool,
  loadIntegrationConfig,
  signInSynthetic,
} from '../helpers/local-env.js';
import type { SignedInSyntheticUser } from '../helpers/local-env.js';
import { createSilentLogger } from '../helpers/recording-logger.js';

interface FixtureMessage {
  seq: string;
  direction: 'inbound' | 'outbound';
  origin: 'customer' | 'assistant';
  deliveryStatus: 'received' | 'pending' | 'accepted' | 'failed' | 'uncertain' | 'cancelled';
  body: string;
  acceptedAt?: boolean;
}

interface Fixture {
  conversationId: string;
  contactId: string;
}

function authHeader(token: string): { authorization: string } {
  return { authorization: `Bearer ${token}` };
}

async function jsonOf<T>(response: Response): Promise<T> {
  return (await response.json()) as T;
}

describe('BL-A07 - bandeja mínima, historial y aislamiento', () => {
  let config: AppConfig;
  let runtime: Runtime;
  let adminPool: ReturnType<typeof createAdminPool>;
  let tokens: {
    adminAlpha: SignedInSyntheticUser;
    operatorAlpha: SignedInSyntheticUser;
    adminBeta: SignedInSyntheticUser;
    platformAdmin: SignedInSyntheticUser;
  };
  const fixtures: Fixture[] = [];
  let alphaOne: Fixture;
  let alphaTwo: Fixture;
  let betaOne: Fixture;

  async function createConversationFixture(input: {
    tenantId: string;
    externalContactKey: string;
    displayName: string;
    lastActivityAt: string;
    messages: FixtureMessage[];
  }): Promise<Fixture> {
    const connection = await adminPool.query<{ id: string; assistant_id: string }>(
      `select id, assistant_id
         from app.channel_connections
        where tenant_id = $1::uuid
        order by created_at, id
        limit 1`,
      [input.tenantId],
    );
    const connectionId = connection.rows[0]?.id;
    const assistantId = connection.rows[0]?.assistant_id;
    if (!connectionId || !assistantId) throw new Error('conexión/asistente sintético ausente');

    const contactId = randomUUID();
    const conversationId = randomUUID();
    await adminPool.query(
      `insert into app.contacts (
         id, tenant_id, connection_id, external_contact_key, display_name
       ) values ($1::uuid, $2::uuid, $3::uuid, $4, $5)`,
      [contactId, input.tenantId, connectionId, input.externalContactKey, input.displayName],
    );
    await adminPool.query(
      `insert into app.conversations (
         id, tenant_id, connection_id, contact_id, assistant_id,
         mastra_thread_id, mastra_resource_id, last_activity_at
       ) values ($1::uuid, $2::uuid, $3::uuid, $4::uuid, $5::uuid, $6, $7, $8::timestamptz)`,
      [
        conversationId,
        input.tenantId,
        connectionId,
        contactId,
        assistantId,
        `inbox-test-thread-${conversationId}`,
        `inbox-test-resource-${conversationId}`,
        input.lastActivityAt,
      ],
    );
    const fixture = { conversationId, contactId };
    fixtures.push(fixture);

    const firstInbound = input.messages.find(
      (message) => message.direction === 'inbound' && message.origin === 'customer',
    );
    if (!firstInbound) throw new Error('fixture requiere un mensaje inbound');
    const messageIdsBySeq = new Map<string, string>();
    for (const message of input.messages) {
      if (message.direction === 'inbound') {
        const messageId = randomUUID();
        await adminPool.query(
          `insert into app.messages (
             id, tenant_id, conversation_id, connection_id, seq, direction, origin,
             kind, body, delivery_status
           ) values ($1::uuid, $2::uuid, $3::uuid, $4::uuid, $5::bigint, 'inbound',
                     'customer', 'text', $6, 'received')`,
          [
            messageId,
            input.tenantId,
            conversationId,
            connectionId,
            message.seq,
            message.body,
          ],
        );
        messageIdsBySeq.set(message.seq, messageId);
      }
    }
    const inboundMessageId = messageIdsBySeq.get(firstInbound.seq);
    if (!inboundMessageId) throw new Error('mensaje inbound sintético ausente');
    const turnId = randomUUID();
    await adminPool.query(
      `insert into app.turns (
         id, tenant_id, conversation_id, inbound_message_id, status
       ) values ($1::uuid, $2::uuid, $3::uuid, $4::uuid, 'awaiting_dispatch')`,
      [turnId, input.tenantId, conversationId, inboundMessageId],
    );
    for (const message of input.messages) {
      if (message.direction === 'outbound') {
        const messageId = randomUUID();
        await adminPool.query(
          `insert into app.messages (
             id, tenant_id, conversation_id, connection_id, seq, direction, origin,
             kind, body, source_turn_id, send_key, delivery_status, accepted_at
           ) values ($1::uuid, $2::uuid, $3::uuid, $4::uuid, $5::bigint, 'outbound',
                     'assistant', 'text', $6, $7::uuid, $8, $9, $10::timestamptz)`,
          [
            messageId,
            input.tenantId,
            conversationId,
            connectionId,
            message.seq,
            message.body,
            turnId,
            `inbox-test-send-${messageId}`,
            message.deliveryStatus,
            message.acceptedAt ? new Date().toISOString() : null,
          ],
        );
      }
    }
    return fixture;
  }

  beforeAll(async () => {
    config = loadIntegrationConfig();
    runtime = createRuntime(config, { logger: createSilentLogger() });
    adminPool = createAdminPool();
    const [adminAlpha, operatorAlpha, adminBeta, platformAdmin] = await Promise.all([
      signInSynthetic(SYNTHETIC_ACCOUNTS.adminAlpha),
      signInSynthetic(SYNTHETIC_ACCOUNTS.operatorAlpha),
      signInSynthetic(SYNTHETIC_ACCOUNTS.adminBeta),
      signInSynthetic(SYNTHETIC_ACCOUNTS.platformAdmin),
    ]);
    tokens = { adminAlpha, operatorAlpha, adminBeta, platformAdmin };

    alphaOne = await createConversationFixture({
      tenantId: TENANT_ALPHA,
      externalContactKey: `inbox-alpha-one-${randomUUID().slice(0, 8)}`,
      displayName: 'Contacto Alfa Uno',
      lastActivityAt: '2099-01-02T00:00:00.000Z',
      messages: [
        {
          seq: '1',
          direction: 'inbound',
          origin: 'customer',
          deliveryStatus: 'received',
          body: 'Hola, necesito información sintética.',
        },
        {
          seq: '2',
          direction: 'outbound',
          origin: 'assistant',
          deliveryStatus: 'pending',
          body: 'Respuesta pendiente sintética.',
        },
        {
          seq: '3',
          direction: 'outbound',
          origin: 'assistant',
          deliveryStatus: 'accepted',
          body: 'Respuesta aceptada sintética.',
          acceptedAt: true,
        },
        {
          seq: '4',
          direction: 'outbound',
          origin: 'assistant',
          deliveryStatus: 'failed',
          body: 'Respuesta fallida sintética.',
        },
        {
          seq: '5',
          direction: 'outbound',
          origin: 'assistant',
          deliveryStatus: 'uncertain',
          body: 'Respuesta incierta sintética.',
        },
        {
          seq: '6',
          direction: 'outbound',
          origin: 'assistant',
          deliveryStatus: 'cancelled',
          body: 'Respuesta cancelada sintética.',
        },
      ],
    });
    alphaTwo = await createConversationFixture({
      tenantId: TENANT_ALPHA,
      externalContactKey: `inbox-alpha-two-${randomUUID().slice(0, 8)}`,
      displayName: 'Contacto Alfa Dos',
      lastActivityAt: '2099-01-01T00:00:00.000Z',
      messages: [
        {
          seq: '1',
          direction: 'inbound',
          origin: 'customer',
          deliveryStatus: 'received',
          body: 'Segunda conversación sintética.',
        },
      ],
    });
    betaOne = await createConversationFixture({
      tenantId: TENANT_BETA,
      externalContactKey: `inbox-beta-one-${randomUUID().slice(0, 8)}`,
      displayName: 'Contacto Beta Uno',
      lastActivityAt: '2099-01-03T00:00:00.000Z',
      messages: [
        {
          seq: '1',
          direction: 'inbound',
          origin: 'customer',
          deliveryStatus: 'received',
          body: 'Mensaje beta sintético.',
        },
      ],
    });
  }, 60_000);

  afterAll(async () => {
    for (const fixture of fixtures) {
      await adminPool.query(
        `delete from app.messages
          where conversation_id = $1::uuid and direction = 'outbound'`,
        [fixture.conversationId],
      );
      await adminPool.query('delete from app.turns where conversation_id = $1::uuid', [
        fixture.conversationId,
      ]);
      await adminPool.query('delete from app.messages where conversation_id = $1::uuid', [
        fixture.conversationId,
      ]);
      await adminPool.query('delete from app.conversations where id = $1::uuid', [
        fixture.conversationId,
      ]);
      await adminPool.query('delete from app.contacts where id = $1::uuid', [fixture.contactId]);
    }
    await runtime?.close();
    await adminPool?.end();
  });

  it('lista conversaciones del tenant con paginación por cursor y sin exponer campos internos', async () => {
    const first = await runtime.app.request('/api/conversations?limit=1', {
      headers: authHeader(tokens.operatorAlpha.accessToken),
    });
    expect(first.status).toBe(200);
    const firstRaw = await first.text();
    expect(firstRaw).not.toContain('threadId');
    expect(firstRaw).not.toContain('tenantId');
    expect(firstRaw).not.toContain('contactId');
    const firstBody = JSON.parse(firstRaw) as {
      conversations: Array<{
        id: string;
        contact: Record<string, unknown>;
        lastActivityAt: string;
        createdAt: string;
      }>;
      nextCursor: string | null;
    };
    expect(firstBody.conversations).toHaveLength(1);
    expect(firstBody.conversations[0]?.id).toBe(alphaOne.conversationId);
    expect(Object.keys(firstBody.conversations[0] ?? {}).sort()).toEqual(
      ['archivedAt', 'contact', 'createdAt', 'id', 'lastActivityAt'].sort(),
    );
    expect(Object.keys(firstBody.conversations[0]?.contact ?? {}).sort()).toEqual(
      ['displayName', 'externalContactKey', 'phoneE164'].sort(),
    );
    expect(firstBody.nextCursor).toBeTruthy();

    const second = await runtime.app.request(
      `/api/conversations?limit=1&cursor=${encodeURIComponent(firstBody.nextCursor ?? '')}`,
      { headers: authHeader(tokens.adminAlpha.accessToken) },
    );
    expect(second.status).toBe(200);
    const secondBody = await jsonOf<{ conversations: Array<{ id: string }>; nextCursor: string | null }>(
      second,
    );
    expect(secondBody.conversations.map((conversation) => conversation.id)).toEqual([
      alphaTwo.conversationId,
    ]);

    const invalidCursor = await runtime.app.request('/api/conversations?cursor=no-valido', {
      headers: authHeader(tokens.adminAlpha.accessToken),
    });
    expect(invalidCursor.status).toBe(400);
    const manipulated = await runtime.app.request(
      `/api/conversations?tenantId=${TENANT_BETA}`,
      { headers: authHeader(tokens.adminAlpha.accessToken) },
    );
    expect(manipulated.status).toBe(400);
  });

  it('devuelve el historial en orden con estados de envío y paginación antes de secuencia', async () => {
    const initial = await runtime.app.request(
      `/api/conversations/${alphaOne.conversationId}/messages?limit=2`,
      { headers: authHeader(tokens.operatorAlpha.accessToken) },
    );
    expect(initial.status).toBe(200);
    const raw = await initial.text();
    for (const internal of [
      'providerMessageId',
      'sourceTurnId',
      'operatorUserId',
      'sendKey',
      'threadId',
      'resourceId',
      'tenantId',
    ]) {
      expect(raw).not.toContain(internal);
    }
    const page = JSON.parse(raw) as {
      conversation: { id: string; contact: { displayName: string | null } };
      messages: Array<{
        id: string;
        seq: string;
        direction: string;
        origin: string;
        kind: string;
        body: string;
        deliveryStatus: string;
        createdAt: string;
        acceptedAt: string | null;
      }>;
      hasMore: boolean;
      nextBeforeSeq: string | null;
    };
    expect(page.conversation.id).toBe(alphaOne.conversationId);
    expect(page.conversation.contact.displayName).toBe('Contacto Alfa Uno');
    expect(page.messages.map((message) => message.seq)).toEqual(['5', '6']);
    expect(page.messages.map((message) => message.deliveryStatus)).toEqual([
      'uncertain',
      'cancelled',
    ]);
    expect(page.hasMore).toBe(true);
    expect(page.nextBeforeSeq).toBe('5');

    const older = await runtime.app.request(
      `/api/conversations/${alphaOne.conversationId}/messages?limit=2&beforeSeq=${page.nextBeforeSeq}`,
      { headers: authHeader(tokens.adminAlpha.accessToken) },
    );
    expect(older.status).toBe(200);
    const olderBody = await jsonOf<{
      messages: Array<{ seq: string; deliveryStatus: string; acceptedAt: string | null }>;
      hasMore: boolean;
      nextBeforeSeq: string | null;
    }>(older);
    expect(olderBody.messages.map((message) => message.seq)).toEqual(['3', '4']);
    expect(olderBody.messages[0]?.deliveryStatus).toBe('accepted');
    expect(olderBody.messages[0]?.acceptedAt).toBeTruthy();
    expect(olderBody.messages[1]?.deliveryStatus).toBe('failed');
    expect(olderBody.hasMore).toBe(true);
    expect(olderBody.nextBeforeSeq).toBe('3');

    const oldest = await runtime.app.request(
      `/api/conversations/${alphaOne.conversationId}/messages?limit=2&beforeSeq=3`,
      { headers: authHeader(tokens.operatorAlpha.accessToken) },
    );
    expect(oldest.status).toBe(200);
    const oldestRaw = await oldest.text();
    for (const internal of ['providerMessageId', 'sourceTurnId', 'operatorUserId', 'sendKey']) {
      expect(oldestRaw).not.toContain(internal);
    }
    const oldestBody = JSON.parse(oldestRaw) as {
      messages: Array<{ seq: string; body: string; deliveryStatus: string }>;
      hasMore: boolean;
      nextBeforeSeq: string | null;
    };
    expect(oldestBody.messages.map((message) => message.seq)).toEqual(['1', '2']);
    expect(oldestBody.messages[1]?.deliveryStatus).toBe('pending');
    expect(oldestBody.messages[1]?.body).toBe('Respuesta pendiente sintética.');
    expect(oldestBody.hasMore).toBe(false);
    expect(oldestBody.nextBeforeSeq).toBeNull();
  });

  it('A08 pagina por valor numérico al cruzar de 9 a 10 mensajes', async () => {
    const fixture = await createConversationFixture({
      tenantId: TENANT_ALPHA, externalContactKey: randomUUID(), displayName: 'Prueba de secuencias',
      lastActivityAt: new Date().toISOString(),
      messages: Array.from({ length: 12 }, (_, i) => ({
        seq: String(i + 1), direction: 'inbound', origin: 'customer',
        deliveryStatus: 'received', body: 'Mensaje sintético',
      })),
    });
    let cursor: string | null = null;
    for (const first of [9, 5, 1]) {
      const response = await runtime.app.request(
        `/api/conversations/${fixture.conversationId}/messages?limit=4` +
          (cursor ? '&beforeSeq=' + cursor : ''),
        { headers: authHeader(tokens.adminAlpha.accessToken) },
      );
      expect(response.status).toBe(200);
      const page = await jsonOf<{messages: {seq: string}[]; nextBeforeSeq: string | null}>(response);
      expect(page.messages.map(m => m.seq)).toEqual([0, 1, 2, 3].map(n => String(first + n)));
      cursor = page.nextBeforeSeq;
      expect(cursor).toBe(first === 1 ? null : String(first));
    }
  });

  it('protege autorización, aislamiento entre tenants y errores de entrada', async () => {
    const unauthenticated = await runtime.app.request('/api/conversations');
    expect(unauthenticated.status).toBe(401);

    const platformList = await runtime.app.request('/api/conversations', {
      headers: authHeader(tokens.platformAdmin.accessToken),
    });
    expect(platformList.status).toBe(403);
    const platformHistory = await runtime.app.request(
      `/api/conversations/${alphaOne.conversationId}/messages`,
      { headers: authHeader(tokens.platformAdmin.accessToken) },
    );
    expect(platformHistory.status).toBe(403);

    const betaList = await runtime.app.request('/api/conversations', {
      headers: authHeader(tokens.adminBeta.accessToken),
    });
    expect(betaList.status).toBe(200);
    const betaListRaw = await betaList.text();
    expect(betaListRaw).toContain(betaOne.conversationId);
    expect(betaListRaw).not.toContain(alphaOne.conversationId);
    expect(betaListRaw).not.toContain(alphaTwo.conversationId);

    const betaReadsAlpha = await runtime.app.request(
      `/api/conversations/${alphaOne.conversationId}/messages`,
      { headers: authHeader(tokens.adminBeta.accessToken) },
    );
    expect(betaReadsAlpha.status).toBe(404);
    const alphaReadsBeta = await runtime.app.request(
      `/api/conversations/${betaOne.conversationId}/messages`,
      { headers: authHeader(tokens.adminAlpha.accessToken) },
    );
    expect(alphaReadsBeta.status).toBe(404);

    const malformed = await runtime.app.request('/api/conversations/no-es-uuid/messages', {
      headers: authHeader(tokens.adminAlpha.accessToken),
    });
    expect(malformed.status).toBe(400);
    const missing = await runtime.app.request(
      '/api/conversations/00000000-0000-4000-8000-000000000000/messages',
      { headers: authHeader(tokens.adminAlpha.accessToken) },
    );
    expect(missing.status).toBe(404);
  });

  it('persiste el historial tras reiniciar la instancia HTTP y el pool', async () => {
    const firstRuntime = createRuntime(config, { logger: createSilentLogger() });
    let firstBody: unknown;
    try {
      const response = await firstRuntime.app.request(
        `/api/conversations/${alphaOne.conversationId}/messages`,
        { headers: authHeader(tokens.operatorAlpha.accessToken) },
      );
      expect(response.status).toBe(200);
      firstBody = await response.json();
    } finally {
      await firstRuntime.close();
    }

    const secondRuntime = createRuntime(config, { logger: createSilentLogger() });
    try {
      const response = await secondRuntime.app.request(
        `/api/conversations/${alphaOne.conversationId}/messages`,
        { headers: authHeader(tokens.adminAlpha.accessToken) },
      );
      expect(response.status).toBe(200);
      expect(await response.json()).toEqual(firstBody);
    } finally {
      await secondRuntime.close();
    }
  });
});
