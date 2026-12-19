import { createHmac, randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createRuntime } from '../../bootstrap.js';
import type { Runtime } from '../../bootstrap.js';
import type { AppConfig } from '../../config/config.js';
import {
  TENANT_ALPHA,
  createAdminPool,
  loadIntegrationConfig,
} from '../helpers/local-env.js';
import { createSilentLogger } from '../helpers/recording-logger.js';

const WEBHOOK_SECRET = 'a08-synthetic-webhook-secret';

function sign(rawBody: string, secret = WEBHOOK_SECRET): string {
  return createHmac('sha256', secret).update(rawBody, 'utf8').digest('hex');
}

function webhookPayload(input: {
  event?: string;
  eventId: string;
  accountId: string;
  conversationId: string;
  messageId: string;
  text: string;
  senderName?: string;
  senderPhone?: string;
}): string {
  return JSON.stringify({
    event: input.event ?? 'message.received',
    id: input.eventId,
    account: { id: input.accountId },
    conversation: { id: input.conversationId },
    message: {
      id: input.messageId,
      text: input.text,
      sender: {
        name: input.senderName ?? 'Cliente Zernio',
        phoneNumber: input.senderPhone ?? '+51900000001',
      },
    },
  });
}

describe('BL-A08 - recepción webhook Zernio durable e idempotente', () => {
  let config: AppConfig;
  let runtime: Runtime;
  let adminPool: ReturnType<typeof createAdminPool>;
  let testAccountId: string;
  let originalConnection: { status: string; external_account_id: string | null };
  const conversationKeys: string[] = [];

  async function postWebhook(
    rawBody: string,
    signature: string | null = sign(rawBody),
    app: Runtime['app'] = runtime.app,
  ): Promise<Response> {
    const headers: Record<string, string> = { 'content-type': 'application/json' };
    if (signature !== null) headers['x-zernio-signature'] = `sha256=${signature}`;
    return app.request('/webhooks/zernio', { method: 'POST', headers, body: rawBody });
  }

  beforeAll(async () => {
    config = loadIntegrationConfig();
    adminPool = createAdminPool();
    const original = await adminPool.query<{
      status: string;
      external_account_id: string | null;
    }>(
      `select status, external_account_id
         from app.channel_connections
        where tenant_id = $1::uuid
        order by created_at, id
        limit 1`,
      [TENANT_ALPHA],
    );
    const row = original.rows[0];
    if (!row) throw new Error('conexión sintética alpha ausente');
    originalConnection = row;
    testAccountId = `zernio-test-account-${randomUUID().slice(0, 8)}`;
    await adminPool.query(
      `update app.channel_connections
          set status = 'active', external_account_id = $2
        where tenant_id = $1::uuid`,
      [TENANT_ALPHA, testAccountId],
    );
    runtime = createRuntime(config, {
      logger: createSilentLogger(),
      zernioWebhookSecret: WEBHOOK_SECRET,
    });
  }, 60_000);

  afterAll(async () => {
    await runtime?.close();
    for (const conversationKey of conversationKeys) {
      const contact = await adminPool.query<{ id: string }>(
        `select id from app.contacts
          where tenant_id = $1::uuid and external_contact_key = $2`,
        [TENANT_ALPHA, conversationKey],
      );
      const contactId = contact.rows[0]?.id;
      if (!contactId) continue;
      const conversations = await adminPool.query<{ id: string }>(
        'select id from app.conversations where tenant_id = $1::uuid and contact_id = $2::uuid',
        [TENANT_ALPHA, contactId],
      );
      for (const conversation of conversations.rows) {
        await adminPool.query(
          'delete from app.jobs where tenant_id = $1::uuid and conversation_id = $2::uuid',
          [TENANT_ALPHA, conversation.id],
        );
        await adminPool.query(
          `delete from app.channel_events
            where tenant_id = $1::uuid
              and message_id in (
                select id from app.messages
                 where tenant_id = $1::uuid and conversation_id = $2::uuid
              )`,
          [TENANT_ALPHA, conversation.id],
        );
        await adminPool.query(
          'delete from app.turns where tenant_id = $1::uuid and conversation_id = $2::uuid',
          [TENANT_ALPHA, conversation.id],
        );
        await adminPool.query(
          'delete from app.messages where tenant_id = $1::uuid and conversation_id = $2::uuid',
          [TENANT_ALPHA, conversation.id],
        );
        await adminPool.query(
          'delete from app.conversations where tenant_id = $1::uuid and id = $2::uuid',
          [TENANT_ALPHA, conversation.id],
        );
      }
      await adminPool.query('delete from app.contacts where tenant_id = $1::uuid and id = $2::uuid', [
        TENANT_ALPHA,
        contactId,
      ]);
    }
    await adminPool?.query(
      `update app.channel_connections
          set status = $2, external_account_id = $3
        where tenant_id = $1::uuid`,
      [TENANT_ALPHA, originalConnection?.status, originalConnection?.external_account_id ?? null],
    );
    await adminPool?.end();
  });

  it('rechaza firma inválida, JSON inválido, eventos ignorados y configuración ausente', async () => {
    const invalidSignature = await postWebhook(
      webhookPayload({
        eventId: 'bad-signature-event',
        accountId: testAccountId,
        conversationId: 'not-created',
        messageId: 'm1',
        text: 'no debe persistir',
      }),
      'firma-invalida',
    );
    expect(invalidSignature.status).toBe(403);
    expect(await invalidSignature.json()).toEqual({ ok: false, error: 'invalid_signature' });

    const badJson = await postWebhook('{no-json', sign('{no-json'));
    expect(badJson.status).toBe(400);

    const ignored = await postWebhook(
      webhookPayload({
        event: 'message.delivered',
        eventId: 'ignored-event',
        accountId: testAccountId,
        conversationId: 'not-created',
        messageId: 'm1',
        text: 'no debe persistir',
      }),
    );
    expect(ignored.status).toBe(200);
    expect(await ignored.json()).toEqual({ ok: true, ignored: 'unsupported_event' });

    const configuredRuntime = createRuntime(config, {
      logger: createSilentLogger(),
      zernioWebhookSecret: null,
    });
    try {
      const missingConfig = await postWebhook(
        webhookPayload({
          eventId: 'missing-config',
          accountId: testAccountId,
          conversationId: 'not-created',
          messageId: 'm1',
          text: 'no debe persistir',
        }),
        sign(webhookPayload({
          eventId: 'missing-config',
          accountId: testAccountId,
          conversationId: 'not-created',
          messageId: 'm1',
          text: 'no debe persistir',
        })),
        configuredRuntime.app,
      );
      expect(missingConfig.status).toBe(503);
    } finally {
      await configuredRuntime.close();
    }

    const events = await adminPool.query<{ count: string }>(
      'select count(*)::text as count from app.channel_events where event_key in ($1, $2)',
      ['bad-signature-event', 'ignored-event'],
    );
    expect(events.rows[0]?.count).toBe('0');
  });

  it('persiste evento, contacto, conversación, mensaje, turno y job; deduplica reintentos y conserva orden local', async () => {
    const conversationId = `zernio-conv-${randomUUID().slice(0, 8)}`;
    conversationKeys.push(conversationId);
    const firstEventId = `zernio-evt-${randomUUID().slice(0, 8)}`;
    const firstRaw = webhookPayload({
      eventId: firstEventId,
      accountId: testAccountId,
      conversationId,
      messageId: `zernio-msg-${randomUUID().slice(0, 8)}`,
      text: 'Hola desde Zernio sintético',
      senderName: 'Cliente Zernio',
      senderPhone: '+51900000001',
    });

    const first = await postWebhook(firstRaw);
    expect(first.status).toBe(200);
    expect(await first.json()).toEqual({ ok: true });

    const duplicate = await postWebhook(firstRaw);
    expect(duplicate.status).toBe(200);
    expect(await duplicate.json()).toEqual({ ok: true, duplicate: true });

    const secondEventId = `zernio-evt-${randomUUID().slice(0, 8)}`;
    const secondRaw = webhookPayload({
      eventId: secondEventId,
      accountId: testAccountId,
      conversationId,
      messageId: `zernio-msg-${randomUUID().slice(0, 8)}`,
      text: 'Segundo mensaje sintético',
      senderName: 'Cliente Zernio',
      senderPhone: '+51900000001',
    });
    const second = await postWebhook(secondRaw);
    expect(second.status).toBe(200);
    expect(await second.json()).toEqual({ ok: true });

    const rows = await adminPool.query<{
      id: string;
      tenant_id: string;
      connection_id: string;
      last_activity_at: string;
    }>(
      `select c.id, c.tenant_id, c.connection_id, c.last_activity_at::text
         from app.conversations c
         join app.contacts ct on ct.tenant_id = c.tenant_id and ct.id = c.contact_id
        where c.tenant_id = $1::uuid and ct.external_contact_key = $2`,
      [TENANT_ALPHA, conversationId],
    );
    expect(rows.rows).toHaveLength(1);
    const conversation = rows.rows[0]!;

    const messages = await adminPool.query<{
      seq: string;
      direction: string;
      origin: string;
      delivery_status: string;
      body: string;
    }>(
      `select seq::text as seq, direction, origin, delivery_status, body
         from app.messages
        where tenant_id = $1::uuid and conversation_id = $2::uuid
        order by seq`,
      [TENANT_ALPHA, conversation.id],
    );
    expect(messages.rows).toEqual([
      {
        seq: '1',
        direction: 'inbound',
        origin: 'customer',
        delivery_status: 'received',
        body: 'Hola desde Zernio sintético',
      },
      {
        seq: '2',
        direction: 'inbound',
        origin: 'customer',
        delivery_status: 'received',
        body: 'Segundo mensaje sintético',
      },
    ]);

    const events = await adminPool.query<{
      event_key: string;
      status: string;
      message_id: string | null;
    }>(
      `select event_key, status, message_id
         from app.channel_events
        where tenant_id = $1::uuid and connection_id = $2::uuid
        order by created_at, event_key`,
      [TENANT_ALPHA, conversation.connection_id],
    );
    expect(events.rows.map((row) => row.event_key).sort()).toEqual(
      [firstEventId, secondEventId].sort(),
    );
    expect(events.rows.every((row) => row.status === 'applied' && row.message_id !== null)).toBe(true);

    const turns = await adminPool.query<{ id: string; status: string }>(
      `select id, status from app.turns
        where tenant_id = $1::uuid and conversation_id = $2::uuid
        order by created_at`,
      [TENANT_ALPHA, conversation.id],
    );
    expect(turns.rows).toHaveLength(2);
    expect(turns.rows.every((row) => row.status === 'pending')).toBe(true);

    const jobs = await adminPool.query<{
      kind: string;
      status: string;
      dedupe_key: string;
      conversation_id: string;
      turn_id: string | null;
      message_id: string | null;
    }>(
      `select kind, status, dedupe_key, conversation_id, turn_id, message_id
         from app.jobs
        where tenant_id = $1::uuid and conversation_id = $2::uuid
        order by dedupe_key`,
      [TENANT_ALPHA, conversation.id],
    );
    expect(jobs.rows).toHaveLength(2);
    for (const job of jobs.rows) {
      expect(job.kind).toBe('process_turn');
      expect(job.status).toBe('pending');
      expect(job.message_id).toBeNull();
      expect(job.turn_id).toBeTruthy();
      expect(job.dedupe_key).toBe(`process_turn:${job.turn_id}`);
    }

    const contact = await adminPool.query<{
      display_name: string | null;
      phone_e164: string | null;
    }>(
      `select display_name, phone_e164
         from app.contacts
        where tenant_id = $1::uuid and external_contact_key = $2`,
      [TENANT_ALPHA, conversationId],
    );
    expect(contact.rows[0]).toEqual({
      display_name: 'Cliente Zernio',
      phone_e164: '+51900000001',
    });
  });

  it('ignora cuentas desconocidas y conexiones inactivas sin crear eventos', async () => {
    const unknownRaw = webhookPayload({
      eventId: `unknown-${randomUUID().slice(0, 8)}`,
      accountId: 'unknown-account',
      conversationId: 'unknown-conversation',
      messageId: 'm1',
      text: 'No debe persistir',
    });
    const unknown = await postWebhook(unknownRaw);
    expect(unknown.status).toBe(200);
    expect(await unknown.json()).toEqual({ ok: true, ignored: 'unknown_account' });

    await adminPool.query(
      `update app.channel_connections
          set status = 'disabled'
        where tenant_id = $1::uuid`,
      [TENANT_ALPHA],
    );
    try {
      const inactiveRaw = webhookPayload({
        eventId: `inactive-${randomUUID().slice(0, 8)}`,
        accountId: testAccountId,
        conversationId: 'inactive-conversation',
        messageId: 'm1',
        text: 'No debe persistir',
      });
      const inactive = await postWebhook(inactiveRaw);
      expect(inactive.status).toBe(200);
      expect(await inactive.json()).toEqual({ ok: true, ignored: 'connection_inactive' });
    } finally {
      await adminPool.query(
        `update app.channel_connections
            set status = 'active'
          where tenant_id = $1::uuid`,
        [TENANT_ALPHA],
      );
    }
  });
});
