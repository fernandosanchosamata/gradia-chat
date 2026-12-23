import { MastraLanguageModelV2Mock } from '@mastra/core/test-utils/llm-mock';
import { createLocalChannelTasks, type ChannelTask, type LocalChannelTasks } from '../../application/channel-tasks.js';
import { dispatchMessage } from '../../modules/channels/send-gate.js';
import { createConversationMemory, memoryClaim } from '../../modules/conversation-engine/native-memory.js';
import { createChannelWorker } from '../../application/channel-worker.js';
import { createDeterministicSemanticModel, createDeterministicCommercialModel } from '../../modules/conversation-engine/deterministic-models.js';
import { extractTurnContextFromPrompt, type CommercialModelContext } from '../../modules/conversation-engine/agent-context.js';
import { createDeterministicEmbeddingProvider } from '../../modules/knowledge/knowledge-embeddings.js';
import { PostgresDatabase } from '../../infrastructure/postgres/database.js';
import { checkpointTurn, claimChannelJob } from '../../modules/jobs/channel-job-repository.js';
import { finishTurnRepository } from '../../modules/conversations/conversation-repository.js';
import { createHmac, randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { createRuntime } from '../../bootstrap.js';
import type { Runtime } from '../../bootstrap.js';
import type { AppConfig } from '../../config/config.js';
import {
  TENANT_ALPHA,
  TENANT_BETA,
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

  it('D-03 recupera publicaciones perdidas y ordena señales duplicadas entre dos instancias', async () => {
    const conversationId = 'tasks-' + randomUUID();
    conversationKeys.push(conversationId);
    const destination = randomUUID();
    const other = randomUUID();
    const wrongContact = randomUUID();
    const credentials = { execute: randomUUID(), sweep: randomUUID() };
    const queue: ChannelTask[] = [];
    const names = new Set<string>();
    const receipts: string[] = [];
    let mode: 'drop' | 'timeout' | 'ok' | 'ambiguous' = 'drop';
    const options: LocalChannelTasks = {
      targets: [
        { key: destination, tenantId: TENANT_ALPHA, accountId: testAccountId, conversationId },
        { key: other, tenantId: TENANT_BETA, accountId: testAccountId, conversationId },
        { key: wrongContact, tenantId: TENANT_ALPHA, accountId: testAccountId, conversationId: randomUUID() },
      ],
      models: {
        embeddingProvider: createDeterministicEmbeddingProvider(),
        semanticModel: createDeterministicSemanticModel() as never,
        commercialModel: createDeterministicCommercialModel() as never,
      },
      authorize: async (token, operation) => credentials[operation] === token,
      async publish(task, signal) {
        if (mode === 'drop') throw new Error('simulated_publication_failure');
        if (mode === 'timeout') return new Promise((_, reject) => {
          signal.addEventListener('abort', () => reject(new Error('simulated_timeout')), { once: true });
        });
        if (names.has(task.name)) return 'already_exists';
        names.add(task.name);
        queue.push(task);
        if (mode === 'ambiguous') throw new Error('lost_ack');
        return 'created';
      },
      fetchImpl: async url => {
        receipts.push(String(url));
        return new Response(null, { status: 200 });
      },
    };
    const start = () => createRuntime(config, {
      logger: createSilentLogger(), zernioWebhookSecret: WEBHOOK_SECRET,
      localChannelTasks: (cfg, logger) => createLocalChannelTasks(cfg, options, logger),
    });
    expect(() => createLocalChannelTasks({ ...config, nodeEnv: 'production' }, options, createSilentLogger()))
      .toThrow('local_transport_only');
    expect(() => createLocalChannelTasks(config, { ...options, targets: [...options.targets, options.targets[0]!] },
      createSilentLogger())).toThrow('invalid_channel_targets');
    const original = await adminPool.query('select enabled from app.assistants where tenant_id=$1', [TENANT_ALPHA]);
    const first = start();
    const second = start();
    const post = (instance: Runtime, path: 'execute' | 'sweep', body: unknown, token: string = credentials[path]) =>
      instance.app.request('/internal/channel/' + path, {
        method: 'POST', headers: { authorization: 'Bearer ' + token, 'content-type': 'application/json' },
        body: JSON.stringify(body),
      });
    const deliver = (task: ChannelTask, instance = second) => post(instance, 'execute', task.body);
    const inbound = () => webhookPayload({ eventId: randomUUID(), messageId: randomUUID(),
      text: 'Hola', conversationId, accountId: testAccountId });
    const shift = () => {
      const task = queue.shift();
      if (!task) throw new Error('missing_wakeup');
      return task;
    };
    try {
      await adminPool.query('update app.assistants set enabled=true where tenant_id=$1', [TENANT_ALPHA]);
      expect((await post(runtime, 'sweep', {})).status).toBe(404);
      expect((await post(first, 'sweep', {}, credentials.execute)).status).toBe(403);
      expect((await post(first, 'execute', {}, credentials.sweep)).status).toBe(403);
      expect((await post(first, 'execute', {}, 'invalid')).status).toBe(403);
      expect((await post(first, 'execute', { destination, jobId: randomUUID(), tenantId: TENANT_ALPHA })).status).toBe(400);
      expect((await post(first, 'execute', { destination: randomUUID(), jobId: randomUUID() })).status).toBe(403);

      const raw = inbound();
      expect((await postWebhook(raw, sign(raw), first.app)).status).toBe(200);
      expect(queue).toHaveLength(0);
      expect((await post(second, 'sweep', {})).status).toBe(500);
      mode = 'ok';
      expect(await (await postWebhook(raw, sign(raw), second.app)).json()).toEqual({ ok: true, duplicate: true });
      expect(queue).toHaveLength(0);
      expect((await post(second, 'sweep', {})).status).toBe(204);
      const firstTurn = shift();
      expect(firstTurn.body).toEqual({ destination, jobId: expect.any(String) });
      for (const key of [other, wrongContact]) {
        expect((await post(first, 'execute', { ...firstTurn.body, destination: key })).status).toBe(204);
      }
      expect(queue).toHaveLength(0);

      mode = 'ambiguous';
      const nextRaw = inbound();
      expect((await postWebhook(nextRaw, sign(nextRaw), first.app)).status).toBe(200);
      const premature = shift();
      mode = 'ok';
      expect((await deliver(premature)).status).toBe(204);
      expect(queue).toHaveLength(0);
      const concurrent = await Promise.all([deliver(firstTurn), deliver(firstTurn, first)]);
      expect(concurrent.map(r => r.status)).toEqual([204, 204]);
      const send = shift();
      expect(queue).toHaveLength(0);
      expect(receipts).toHaveLength(0);
      expect((await deliver(send)).status).toBe(204);
      expect((await deliver(send, first)).status).toBe(204);
      expect(receipts).toHaveLength(1);
      const secondTurn = shift();
      expect(secondTurn.body).toEqual(premature.body);
      expect(secondTurn.name).not.toEqual(premature.name);

      mode = 'timeout';
      expect((await deliver(secondTurn)).status).toBe(204);
      expect(queue).toHaveLength(0);
      mode = 'ok';
      expect((await post(first, 'sweep', {})).status).toBe(204);
      const recoveredSend = shift();
      expect((await deliver(recoveredSend)).status).toBe(204);
      expect((await deliver(recoveredSend)).status).toBe(204);
      expect(receipts).toHaveLength(2);
      expect((await post(second, 'sweep', {})).status).toBe(204);
      expect(queue).toHaveLength(0);
      const jobs = await adminPool.query(
        `select status,attempt_count from app.jobs where tenant_id=$1 and conversation_id=(
           select conversation_id from app.jobs where id=$2)`, [TENANT_ALPHA, firstTurn.body.jobId]);
      expect(jobs.rows).toEqual(Array(4).fill({status:'done', attempt_count:1}));

      // Simulate an expired model budget, without waiting 40 real seconds.
      const third = inbound();
      expect((await postWebhook(third, sign(third), first.app)).status).toBe(200);
      const retryable = shift();
      const timeout = AbortSignal.timeout.bind(AbortSignal);
      const timer = vi.spyOn(AbortSignal, 'timeout').mockImplementation(ms =>
        ms === 40_000 ? AbortSignal.abort() : timeout(ms));
      try {
        expect((await deliver(retryable)).status).toBe(204);
      } finally {
        timer.mockRestore();
      }
      const retry = shift();
      expect(retry.body).toEqual(retryable.body);
      expect(retry.name).not.toBe(retryable.name);
      const pending = await adminPool.query(
        'select available_at, last_error_code from app.jobs where id=$1', [retry.body.jobId]);
      expect(pending.rows[0]).toMatchObject({available_at: retry.scheduleTime, last_error_code: 'turn_timeout'});
      expect((await deliver(retry)).status).toBe(204);
      expect((await post(first, 'sweep', {})).status).toBe(204);
      expect(queue).toHaveLength(0);
      await adminPool.query('update app.jobs set available_at=now() where id=$1', [retry.body.jobId]);
      expect((await deliver(retry)).status).toBe(204);
      const interrupted = shift();

      // Restore the pre-checkpoint job state while preserving the response
      // already committed by the engine. Recovery must not regenerate it.
      await adminPool.query(
        `update app.jobs set status='running', claimed_by='lost', lease_until=now()-interval '1 second'
          where id=$1`, [retry.body.jobId]);

      // Recreate the durable state left by loss of the worker after reserving
      // the outbound message. No POST may be repeated during recovery.
      const lost = await adminPool.query(
        `update app.jobs set status='running', claimed_by='lost', lease_until=now()-interval '1 second'
         where id=$1 returning message_id`, [interrupted.body.jobId]);
      await adminPool.query("update app.messages set delivery_status='sending' where id=$1",
        [lost.rows[0].message_id]);
      expect((await post(first, 'sweep', {})).status).toBe(204);
      expect((await deliver(shift())).status).toBe(204);
      expect((await deliver(interrupted)).status).toBe(204);
      expect(receipts).toHaveLength(2);
      expect((await adminPool.query('select status from app.jobs where id=$1', [interrupted.body.jobId]))
        .rows[0].status).toBe('needs_reconciliation');
      const checkpoint = shift();
      expect(checkpoint.body.jobId).toBe(retry.body.jobId);
      expect((await deliver(checkpoint)).status).toBe(204);
      expect((await adminPool.query('select status from app.jobs where id=$1', [retry.body.jobId]))
        .rows[0].status).toBe('done');
      expect((await post(first, 'sweep', {})).status).toBe(204);
      expect(queue).toHaveLength(0);
      expect(receipts).toHaveLength(2);
    } finally {
      await Promise.all([first.close(), second.close()]);
      await adminPool.query('update app.assistants set enabled=$2 where tenant_id=$1',
        [TENANT_ALPHA, original.rows[0].enabled]);
    }
  }, 60000);

  it('revierte la revisión con la transacción y protege ambos contadores', async () => {
    const client = await adminPool.connect();
    const revisions = async () => (await client.query(
      `select dispatch_revision, config_revision from app.assistants where tenant_id=$1`, [TENANT_ALPHA],
    )).rows[0];
    try {
      const roles = await client.query(
        `select rolname from pg_roles where rolname in ('gradia_runtime','anon','authenticated','service_role')
          and (has_function_privilege(rolname,'app.bump_dispatch_revision()','execute')
            or has_column_privilege(rolname,'app.assistants','dispatch_revision','update')
            or has_column_privilege(rolname,'app.turns','expected_dispatch_revision','update'))`,
      );
      expect(roles.rows).toEqual([]);
      const initial = await revisions();
      await client.query('begin');
      const doc = await client.query(
        `insert into app.knowledge_documents(tenant_id,title,content)
          values ($1,'Documento sintético','Prueba transaccional') returning id`, [TENANT_ALPHA],
      );
      expect(BigInt((await revisions()).dispatch_revision)).toBe(BigInt(initial.dispatch_revision) + 1n);
      await client.query('delete from app.knowledge_documents where tenant_id=$1 and id=$2',
        [TENANT_ALPHA, doc.rows[0].id]);
      const changed = await revisions();
      expect(BigInt(changed.dispatch_revision)).toBe(BigInt(initial.dispatch_revision) + 2n);
      expect(changed.config_revision).toBe(initial.config_revision);
      await client.query('rollback');
      expect(await revisions()).toEqual(initial);
    } finally {
      client.release(true);
    }
  });

  it('P5 T07 T13 T14 · rechaza texto privado y precios cruzados antes del transporte', async () => {
    const original = await adminPool.query(
      'select enabled,can_query_catalog,allow_price_information from app.assistants where tenant_id=$1',[TENANT_ALPHA]);
    const sent: string[] = [];
    const conversationId = 'p5-' + randomUUID();
    conversationKeys.push(conversationId);
    let candidate = '';
    let quotePlanBasico = false;
    const worker = createChannelWorker(config, {
      embeddingProvider:createDeterministicEmbeddingProvider(),
      semanticModel:createDeterministicSemanticModel() as never,
      commercialModel:new MastraLanguageModelV2Mock({
        provider:'gradia-test',modelId:'p5-send',
        doGenerate:async ({prompt}) => {
          if (quotePlanBasico) {
            const ctx = extractTurnContextFromPrompt(prompt) as CommercialModelContext;
            const plan = ctx.offers.find(offer => offer.name === 'Plan Básico')!;
            return {
              content: [{ type: 'text', text: JSON.stringify({
                blocks: [{ type: 'quote', offers: [plan.alias] }],
              }) }],
              finishReason: 'stop',
              usage: { inputTokens: 1, outputTokens: 1, totalTokens: 2 },
              warnings: [],
            };
          }
          return {
            content: [{ type: 'text', text: JSON.stringify({
              blocks: [{ type: 'prose', text: candidate }],
            }) }],
            finishReason: 'stop',
            usage: { inputTokens: 1, outputTokens: 1, totalTokens: 2 },
            warnings: [],
          };
        },
      }) as never,
    }, {
      tenantId:TENANT_ALPHA,accountId:testAccountId,conversationId,
      apiKey:'synthetic',apiBaseUrl:'https://synthetic.invalid',
      fetchImpl:async (_,init) => {sent.push(String(init?.body));return new Response(null,{status:200});},
    });
    try {
      await adminPool.query(
        'update app.assistants set enabled=true,can_query_catalog=true,allow_price_information=true where tenant_id=$1',
        [TENANT_ALPHA]);
      for (const [answer,reason] of [
        ['Plan interno especializado','guard_internal_exposure'],
        ['Plan Básico y Plan Ampliado: 89 PEN.','safe_fallback'],
        ['Plan Básico: 49 EUR.','safe_fallback'],
        ['Plan Básico: 49 PEN.',null],
      ] as const) {
        candidate = answer;
        quotePlanBasico = reason === null;
        const sentBefore = sent.length;
        const raw = webhookPayload({eventId:randomUUID(),messageId:randomUUID(),text:'¿Qué planes ofrecen?',
          conversationId,accountId:testAccountId});
        expect((await postWebhook(raw)).status).toBe(200);
        const result = await worker.runNext();
        if (reason === 'safe_fallback') {
          expect(result).toMatchObject({kind:'response_ready'});
          expect(await worker.runNext()).toBe('accepted');
          expect(await worker.runNext()).toBeNull();
          expect(sent).toHaveLength(sentBefore + 1);
          expect(sent.at(-1)).toContain('No puedo confirmar esa información en este momento.');
          expect(sent.at(-1)).not.toContain(answer);
        } else if (reason) {
          expect(result).toMatchObject({kind:'failed',reasonCode:reason});
          expect(await worker.runNext()).toBeNull();
          expect(sent).toHaveLength(sentBefore);
        } else {
          expect(result).toMatchObject({kind:'response_ready'});
          expect(await worker.runNext()).toBe('accepted');
          expect(await worker.runNext()).toBeNull();
          expect(sent).toHaveLength(sentBefore + 1);
          expect(sent.at(-1)).toContain('Plan Básico');
          expect(sent.at(-1)).toContain('49');
        }
      }
    } finally {
      await worker.close();
      const row = original.rows[0];
      await adminPool.query(
        'update app.assistants set enabled=$2,can_query_catalog=$3,allow_price_information=$4 where tenant_id=$1',
        [TENANT_ALPHA,row.enabled,row.can_query_catalog,row.allow_price_information]);
    }
  },30000);

  it('coordina el inicio HTTP con cambios de conexión, negocio y fuentes', async () => {
    const conversationId = 'gate-' + randomUUID();
    conversationKeys.push(conversationId);
    const original = await adminPool.query('select enabled from app.assistants where tenant_id=$1', [TENANT_ALPHA]);
    const calls: string[] = [];
    // The competing writer holds its own PostgreSQL session. Never commit its
    // changes while probing locks, even on a regression.
    const db = new PostgresDatabase({ ...config.database, poolMax: 1 });
    const mutations = [
      "update app.tenants set status='disabled' where id=$1",
      "update app.channel_connections set status='disabled' where tenant_id=$1",
      'update app.catalog_items set active=not active where tenant_id=$1',
      'update app.catalog_variants set active=not active where tenant_id=$1',
      'update app.knowledge_documents set active=not active where tenant_id=$1',
    ];
    const probe = async (sql: string, tenantId: string) => {
      const writer = await adminPool.connect();
      try {
        await writer.query('begin');
        await writer.query("set local lock_timeout='150ms'");
        const changed = await writer.query(sql, [tenantId]);
        return changed.rowCount ? 'unblocked' : 'missing_fixture';
      } catch (error) {
        return (error as {code:string}).code;
      } finally {
        await writer.query('rollback');
        writer.release();
      }
    };
    const worker = createChannelWorker(config, {
      embeddingProvider: createDeterministicEmbeddingProvider(),
      semanticModel: createDeterministicSemanticModel() as never,
      commercialModel: createDeterministicCommercialModel() as never,
    }, {
      tenantId: TENANT_ALPHA, accountId: testAccountId, conversationId,
      apiKey: 'synthetic', apiBaseUrl: 'https://synthetic.invalid',
      fetchImpl: async () => {
        for (const sql of mutations) calls.push(await probe(sql, TENANT_ALPHA));
        calls.push(await probe(mutations[1]!, TENANT_BETA));
        calls.push(await probe('select id from app.assistants where tenant_id=$1 for share', TENANT_ALPHA));
        return new Response(null, {status:200});
      },
    });
    const prepare = async () => {
      const raw = webhookPayload({ eventId: randomUUID(), messageId: randomUUID(),
        text: 'Hola', conversationId, accountId: testAccountId });
      expect((await postWebhook(raw)).status).toBe(200);
      const result = await worker.runNext();
      if (!result || typeof result !== 'object' || result.kind !== 'response_ready') {
        throw new Error('missing_gate_response');
      }
      return result.messageId;
    };
    try {
      await adminPool.query('update app.assistants set enabled=true where tenant_id=$1', [TENANT_ALPHA]);
      const expectCancelled = async (messageId: string) => {
        expect(await worker.runNext()).toBe('cancelled');
        const state = await adminPool.query(
          'select delivery_status,send_attempts from app.messages where tenant_id=$1 and id=$2',
          [TENANT_ALPHA, messageId],
        );
        expect(state.rows[0]).toMatchObject({delivery_status:'cancelled',send_attempts:0});
        expect(calls).toHaveLength(0);
      };
      const disconnected = await prepare();
      try {
        await adminPool.query("update app.channel_connections set status='disabled' where tenant_id=$1", [TENANT_ALPHA]);
        await expectCancelled(disconnected);
      } finally {
        await adminPool.query("update app.channel_connections set status='active' where tenant_id=$1",
          [TENANT_ALPHA]);
      }

      // Change only a synthetic row and restore its value, without leaving a
      // different catalog, connection or document for subsequent suites.
      for (const table of ['catalog_items', 'catalog_variants', 'knowledge_documents']) {
        const messageId = await prepare();
        const changed = await adminPool.query(
          `update app.${table} set active=false
            where tenant_id=$1 and id=(select id from app.${table}
              where tenant_id=$1 and active order by id limit 1) returning id`, [TENANT_ALPHA]);
        expect(changed.rowCount).toBe(1);
        try {
          await expectCancelled(messageId);
        } finally {
          await adminPool.query(`update app.${table} set active=true where tenant_id=$1 and id=$2`,
            [TENANT_ALPHA, changed.rows[0].id]);
        }
      }
      // now() in the source transaction predates the claim. The value ends
      // unchanged, yet a source mutation committed after generation.
      const writer = await adminPool.connect();
      try {
        await writer.query('begin');
        await writer.query('select now()');
        const late = await prepare();
        await writer.query(mutations[2]!, [TENANT_ALPHA]);
        await writer.query(mutations[2]!, [TENANT_ALPHA]);
        await writer.query('commit');
        await expectCancelled(late);
      } finally {
        writer.release(true);
      }

      // P5 T15: no business revision changes between generation and dispatch.
      for (const oldVersion of [null, 'a09.v13']) {
        const pending = await prepare();
        await adminPool.query(
          'update app.messages set assistant_prompt_version=$3 where tenant_id=$1 and id=$2',
          [TENANT_ALPHA, pending, oldVersion],
        );
        await expectCancelled(pending);
      }
      for (const counter of ['activation_epoch', 'config_revision']) {
        const pending = await prepare();
        await adminPool.query(`update app.assistants set ${counter}=${counter}+1 where tenant_id=$1`, [TENANT_ALPHA]);
        await expectCancelled(pending);
      }
      // P5 T16: simulate takeover in the domain, without implementing manual UI.
      const beforeTakeover = await prepare();
      const takeover = await adminPool.query(
        "update app.conversations set mode='manual', attention_epoch=attention_epoch+1 where tenant_id=$1 and id=(select conversation_id from app.messages where tenant_id=$1 and id=$2) returning id",
        [TENANT_ALPHA,beforeTakeover]);
      try {
        await expectCancelled(beforeTakeover);
      } finally {
        await adminPool.query("update app.conversations set mode='automatic', attention_epoch=attention_epoch+1 where tenant_id=$1 and id=$2",
          [TENANT_ALPHA,takeover.rows[0].id]);
      }
      const beforeVisibilityChange = await prepare();
      const hidden = await adminPool.query(
        `update app.catalog_variants set visibility='internal' where tenant_id=$1 and id=(
           select id from app.catalog_variants where tenant_id=$1 and active and visibility='public' limit 1)
           returning id`, [TENANT_ALPHA]);
      expect(hidden.rowCount).toBe(1);
      try {
        await expectCancelled(beforeVisibilityChange);
      } finally {
        await adminPool.query("update app.catalog_variants set visibility='public' where tenant_id=$1 and id=$2",
          [TENANT_ALPHA, hidden.rows[0].id]);
      }
      const legacy = await prepare();
      await adminPool.query(
        `update app.turns set expected_dispatch_revision=null where tenant_id=$1
           and id=(select source_turn_id from app.messages where tenant_id=$1 and id=$2)`,
        [TENANT_ALPHA, legacy],
      );
      await expectCancelled(legacy);

      const delayed = await prepare();
      const claim = await db.withTenant(TENANT_ALPHA, client => claimChannelJob(
        client, TENANT_ALPHA, 'gate-expiry', memoryClaim(createConversationMemory(db.pool)), conversationId,
      ));
      if (claim?.kind !== 'send_message' || claim.messageId !== delayed) throw new Error('missing_dispatch');
      const blocker = await adminPool.connect();
      const target = {
        tenantId: TENANT_ALPHA, accountId: testAccountId, conversationId,
        apiKey: 'synthetic', apiBaseUrl: 'https://synthetic.invalid',
        fetchImpl: async () => { calls.push('unexpected'); return new Response(); },
      };
      let dispatch: ReturnType<typeof dispatchMessage> | undefined;
      try {
        await blocker.query('begin');
        await blocker.query('select id from app.assistants where tenant_id=$1 for update', [TENANT_ALPHA]);
        await adminPool.query(
          "update app.jobs set lease_until=clock_timestamp()+interval '800 milliseconds' where id=$1", [claim.id]);
        dispatch = dispatchMessage(db, claim, target);
        await blocker.query('select pg_sleep(1)');
        const waiting = await blocker.query(
          'select 1 from pg_stat_activity where pg_backend_pid()=any(pg_blocking_pids(pid))');
        expect(waiting.rowCount).toBeGreaterThan(0);
      } finally {
        await blocker.query('rollback');
        blocker.release();
        if (dispatch) expect(await dispatch).toBe('stale');
      }
      expect(await worker.runNext()).toBe('uncertain');
      expect(calls).toHaveLength(0);
      await worker.reconcile(delayed, 'failed');
      await prepare();
      expect(await worker.runNext()).toBe('accepted');
      expect(calls).toEqual([...mutations.map(() => '55P03'), 'unblocked', 'unblocked']);
    } finally {
      await Promise.all([worker.close(), db.close()]);
      await adminPool.query('update app.assistants set enabled=$2 where tenant_id=$1',
        [TENANT_ALPHA, original.rows[0].enabled]);
    }
  }, 60000);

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
      // Recovery must capture the new source revision before regenerating.
      await adminPool.query(
        'update app.channel_connections set status=status where tenant_id=$1', [TENANT_ALPHA],
      );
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

    const alternate = JSON.stringify({ ...JSON.parse(firstRaw), id: randomUUID() });
    const repeatedMessage = await postWebhook(alternate);
    expect(await repeatedMessage.json()).toEqual({ ok: true, duplicate: true });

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
