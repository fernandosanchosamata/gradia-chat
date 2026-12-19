import { createConversationMemory, memoryClaim } from '../../modules/conversation-engine/native-memory.js';
import { createChannelWorker } from '../../application/channel-worker.js';
import { createDeterministicSemanticModel, createDeterministicCommercialModel } from '../../modules/conversation-engine/deterministic-models.js';
import { createDeterministicEmbeddingProvider } from '../../modules/knowledge/knowledge-embeddings.js';
import { PostgresDatabase } from '../../infrastructure/postgres/database.js';
import { checkpointTurn, claimChannelJob } from '../../modules/jobs/channel-job-repository.js';
import { finishTurnRepository } from '../../modules/conversations/conversation-repository.js';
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
      timestamp: new Date(Date.now() - 5000).toISOString(),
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
          "delete from app.messages where tenant_id=$1 and conversation_id=$2 and direction='outbound'",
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

  it('procesa dos entradas en orden, recupera leases y concilia sin repetir envíos', async () => {
    const conversationId = 'worker-' + randomUUID();
    conversationKeys.push(conversationId);
    const sent: string[] = [];
    let status = 200;
    let verifyBarrier = false;
    let activationLockBlocked = false;
    const createWorker = () => createChannelWorker(config, {
      embeddingProvider: createDeterministicEmbeddingProvider(),
      semanticModel: createDeterministicSemanticModel() as never,
      commercialModel: createDeterministicCommercialModel() as never,
    }, {
      tenantId: TENANT_ALPHA, accountId: testAccountId, conversationId,
      apiKey: 'synthetic', apiBaseUrl: 'https://synthetic.invalid',
      fetchImpl: async (url, init) => {
        sent.push(String(url));
        if (verifyBarrier) {
          // A second connection cannot confirm deactivation during external I/O.
          try {
            await adminPool.query('select id from app.assistants where tenant_id=$1 for update nowait',
              [TENANT_ALPHA]);
          } catch (error) {
            activationLockBlocked = (error as {code?:string}).code === '55P03';
          }
        }
        if (!init?.body || status === 0) throw new Error('simulated_timeout');
        return new Response(null, { status });
      },
    });
    const first = createWorker();
    const second = createWorker();
    const old = new PostgresDatabase(config.database);
    const protect = memoryClaim(createConversationMemory(old.pool));
    const original = await adminPool.query('select enabled from app.assistants where tenant_id=$1', [TENANT_ALPHA]);
    const enable = (value: boolean) => adminPool.query(
      'update app.assistants set enabled=$2 where tenant_id=$1', [TENANT_ALPHA, value],
    );
    const receive = async () => {
      const raw = webhookPayload({ eventId: randomUUID(), messageId: randomUUID(),
        text: 'Hola', conversationId, accountId: testAccountId });
      expect((await postWebhook(raw)).status).toBe(200);
      expect(await (await postWebhook(raw)).json()).toEqual({ ok: true, duplicate: true });
    };
    try {
      await enable(true);
      await receive();
      await receive();
      const stale = await old.withTenant(TENANT_ALPHA, c => claimChannelJob(c, TENANT_ALPHA, 'old', protect, conversationId));
      if (stale?.kind !== 'process_turn') throw new Error('claim_missing');
      expect(stale.context.inboundSeq).toBe('1');
      expect(await second.runNext()).toBeNull();
      await adminPool.query("update app.jobs set lease_until=now()-interval '1 second' where id=$1", [stale.id]);
      await adminPool.query("update app.conversations set processing_lease_until=now()-interval '1 second' where id=$1",
        [stale.conversationId]);
      expect(await first.runNext()).toMatchObject({kind:'response_ready'});
      await expect(old.withTenant(TENANT_ALPHA, c => finishTurnRepository(
        c, TENANT_ALPHA, stale.context, 'failed', 'obsolete',
      ))).rejects.toThrow('turn_lease_lost');
      verifyBarrier = true;
      expect(await second.runNext()).toBe('accepted');
      expect(activationLockBlocked).toBe(true);
      verifyBarrier = false;
      expect(sent).toEqual(['https://synthetic.invalid/v1/inbox/conversations/' + conversationId + '/messages']);
      expect(await first.runNext()).toMatchObject({kind:'response_ready'});
      status = 0;
      expect(await second.runNext()).toBe('uncertain');
      expect(await first.runNext()).toBeNull();
      const pending = await adminPool.query(
        "select id from app.messages where conversation_id=$1 and delivery_status='uncertain'",
        [stale.conversationId],
      );
      expect(await first.reconcile(pending.rows[0].id, 'accepted')).toBe(true);
      expect(await second.reconcile(pending.rows[0].id, 'accepted')).toBe(false);
      expect(sent).toHaveLength(2);
      await receive();
      expect(await second.runNext()).toMatchObject({kind:'response_ready'});
      await enable(false);
      expect(await first.runNext()).toBe('cancelled');
      expect(sent).toHaveLength(2);
      await enable(true);
      await receive();
      status = 400;
      expect(await first.runNext()).toMatchObject({kind:'response_ready'});
      expect(await second.runNext()).toBe('failed');
      expect(await first.runNext()).toBeNull();
      expect(sent).toHaveLength(3);

      // Two pools racing for the same inbound must produce a single answer.
      await receive();
      const race = await Promise.all([first.runNext(), second.runNext()]);
      expect(race.filter(Boolean)).toHaveLength(1);
      expect(race.find(Boolean)).toMatchObject({kind:'response_ready'});
      const interrupted = await old.withTenant(TENANT_ALPHA, c =>
        claimChannelJob(c, TENANT_ALPHA, 'crashed', protect, conversationId));
      if (interrupted?.kind !== 'send_message') throw new Error('missing_dispatch');
      await adminPool.query("update app.messages set delivery_status='sending' where id=$1", [interrupted.messageId]);
      await adminPool.query("update app.jobs set lease_until=now()-interval '1 second' where id=$1", [interrupted.id]);
      expect(await second.runNext()).toBe('uncertain');
      expect(await first.reconcile(interrupted.messageId, 'failed')).toBe(true);
      expect(await second.runNext()).toBeNull();
      expect(sent).toHaveLength(3);

      await receive();
      await adminPool.query(
        `update app.channel_events set provider_occurred_at=now()-interval '25 hours'
          where message_id in (select id from app.messages where conversation_id=$1)`, [stale.conversationId],
      );
      expect(await first.runNext()).toMatchObject({kind:'response_ready'});
      expect(await second.runNext()).toBe('cancelled');
      expect(sent).toHaveLength(3);

      // Simulate a retryable engine failure and advance the persisted deadline.
      await receive();
      for (let attempt = 1; attempt <= 3; attempt++) {
        const job = await old.withTenant(TENANT_ALPHA, client =>
          claimChannelJob(client, TENANT_ALPHA, 'retry', protect, conversationId));
        if (job?.kind !== 'process_turn') throw new Error('retry_claim_missing');
        expect(job.attempts).toBe(attempt);
        await old.withTenant(TENANT_ALPHA, async client => {
          await finishTurnRepository(client, TENANT_ALPHA, job.context, 'failed', 'semantic_unavailable');
          await checkpointTurn(client, job, {kind:'failed', reasonCode:'semantic_unavailable', retryable:true});
        });
        const state = await adminPool.query(
          'select status,available_at>now() as delayed from app.jobs where id=$1', [job.id]);
        expect(state.rows[0].status).toBe(attempt < 3 ? 'pending' : 'failed');
        if (attempt < 3) {
          expect(state.rows[0].delayed).toBe(true);
          await adminPool.query('update app.jobs set available_at=now() where id=$1', [job.id]);
        }
      }
      expect(await first.runNext()).toBeNull();
    } finally {
      await enable(original.rows[0].enabled);
      await Promise.all([old.close(), first.close(), second.close()]);
    }
  }, 60000);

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
          and message_id in (select id from app.messages where tenant_id=$1 and conversation_id=$3)
        order by created_at, event_key`,
      [TENANT_ALPHA, conversation.connection_id, conversation.id],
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
