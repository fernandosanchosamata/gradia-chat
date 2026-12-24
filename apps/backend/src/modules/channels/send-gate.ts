import type pg from 'pg';
import { PROTECTED_ASSISTANT_PROMPT_VERSION } from '../assistant-config/assistant-instructions.js';
import type { PostgresDatabase } from '../../infrastructure/postgres/database.js';
import { checkpoint, ownsJob, type ChannelJob } from '../jobs/channel-job-repository.js';
import { sendZernioTextMessage, type ZernioSendInput } from './zernio-adapter.js';

type Dispatch = ChannelJob & { kind: 'send_message' };
type Outcome = 'accepted' | 'failed' | 'uncertain' | 'cancelled';
export interface TestConnection {
  tenantId: string;
  accountId: string;
  conversationId: string;
  apiBaseUrl: string;
  apiKey: string;
  fetchImpl?: typeof fetch;
}

async function record(
  client: pg.PoolClient, job: Dispatch, outcome: Outcome, code: string | null,
): Promise<Outcome> {
  const result = await client.query(
    `update app.messages set delivery_status=$3, send_error_code=$4,
        accepted_at=case when $3='accepted' then clock_timestamp() else null end
      where tenant_id=$1 and id=$2 and delivery_status in ('pending','sending','uncertain')
      returning source_turn_id`, [job.tenantId, job.messageId, outcome, code],
  );
  if (!result.rowCount) throw new Error('dispatch_state_changed');
  const turnState = { accepted:'completed', failed:'failed', uncertain:'needs_reconciliation', cancelled:'skipped' };
  await client.query(
    `update app.turns set status=$3,error_code=$4,finished_at=clock_timestamp()
      where tenant_id=$1 and id=$2 and status in ('awaiting_dispatch','needs_reconciliation')`,
    [job.tenantId, result.rows[0].source_turn_id, turnState[outcome], code],
  );
  await checkpoint(client, job, outcome === 'accepted' ? 'done' :
    outcome === 'uncertain' ? 'needs_reconciliation' : outcome, code);
  return outcome;
}

// Commit the reservation first. A crash after this point is ambiguous, even if
// it happened before fetch. Never infer rejection from a missing receipt.
export async function dispatchMessage(db: PostgresDatabase, job: Dispatch, target: TestConnection) {
  const { tenantId, messageId } = job;
  const reserved = await db.withTenant(tenantId, async client => {
    if (!await ownsJob(client, job)) return 'stale';
    const result = await client.query(
      `update app.messages set delivery_status='sending',send_started_at=clock_timestamp()
        where tenant_id=$1 and id=$2 and delivery_status='pending' and origin='assistant'
          and conversation_id=$3 and send_attempts=0
        returning id`, [tenantId, messageId, job.conversationId],
    );
    if (!result.rowCount) return record(client, job, 'uncertain', 'interrupted_dispatch');
    return 'reserved';
  });
  if (reserved !== 'reserved') return reserved;
  return db.withTenant(tenantId, async client => {
    if (!await ownsJob(client, job)) return 'stale';
    // Concurrent sends can share the barrier. A source or activation change needs an
    // exclusive lock. Read eligibility in a fresh statement after any wait.
    await client.query('select id from app.assistants where tenant_id=$1 for share', [tenantId]);
    const eligible = await client.query<{body:string}>(
      `select m.body from app.messages m
       join app.conversations c on c.tenant_id=m.tenant_id and c.id=m.conversation_id
       join app.tenants tenant on tenant.id=c.tenant_id
       join app.assistants a on a.tenant_id=c.tenant_id and a.id=c.assistant_id
       join app.channel_connections ch on ch.tenant_id=c.tenant_id and ch.id=c.connection_id
       join app.contacts ct on ct.tenant_id=c.tenant_id and ct.id=c.contact_id
       join app.turns t on t.tenant_id=c.tenant_id and t.id=m.source_turn_id and t.conversation_id=c.id
       join lateral (
         select ev.provider_occurred_at
           from app.messages im
           join app.channel_events ev
             on ev.tenant_id = im.tenant_id and ev.message_id = im.id
            and ev.status = 'applied' and ev.connection_id = ch.id
          where im.tenant_id = c.tenant_id and im.conversation_id = c.id
            and im.direction = 'inbound' and im.delivery_status = 'received'
            and (
              im.id = t.inbound_message_id
              or exists (
                select 1 from app.turn_inbound_messages tim
                 where tim.tenant_id = c.tenant_id and tim.turn_id = t.id
                   and tim.message_id = im.id and tim.conversation_id = c.id
              )
            )
          order by im.seq desc
          limit 1
       ) e on true
       where m.tenant_id=$1 and m.id=$2 and m.delivery_status='sending'
         and tenant.status='active' and ch.status='active' and ch.provider='zernio'
         and ch.channel='whatsapp' and ch.assistant_id=a.id and ch.id=m.connection_id
         and ct.connection_id=ch.id and ch.external_account_id=$3 and ct.external_contact_key=$4
         and c.archived_at is null and c.mode='automatic' and not c.protected_suspension and a.enabled
         and m.expected_attention_epoch=c.attention_epoch and m.expected_activation_epoch=a.activation_epoch
         and m.expected_connection_revision=ch.config_revision and t.config_revision=a.config_revision
         and t.status='awaiting_dispatch' and t.fence=c.processing_fence and c.active_turn_id is null
         and t.expected_dispatch_revision=a.dispatch_revision
         and m.assistant_prompt_version=$5
       for update of c,m,t`,
      [tenantId,messageId,target.accountId,target.conversationId,PROTECTED_ASSISTANT_PROMPT_VERSION],
    );
    const row = eligible.rows[0];
    if (!await ownsJob(client, job)) return 'stale';
    if (!row || !target.apiKey || tenantId !== target.tenantId || !target.conversationId || !target.accountId) {
      return record(client, job, 'cancelled', 'dispatch_not_authorized');
    }
    // Re-check the clock after all row waits. Count only authorized attempts.
    const attempt = await client.query(
      `update app.messages m set send_attempts=send_attempts+1
         from app.jobs j, app.turns t
        where m.tenant_id=$1 and m.id=$2 and m.delivery_status='sending' and m.send_attempts=0
          and j.tenant_id=m.tenant_id and j.id=$3 and j.message_id=m.id
          and j.status='running' and j.claimed_by=$4 and j.fence=$5
          and j.lease_until>clock_timestamp()
          and t.tenant_id=m.tenant_id and t.id=m.source_turn_id
          and (
            select ev.provider_occurred_at
              from app.messages im
              join app.channel_events ev
                on ev.tenant_id = im.tenant_id and ev.message_id = im.id
               and ev.status = 'applied' and ev.connection_id = m.connection_id
             where im.tenant_id = m.tenant_id and im.conversation_id = m.conversation_id
               and im.direction = 'inbound' and im.delivery_status = 'received'
               and (
                 im.id = t.inbound_message_id
                 or exists (
                   select 1 from app.turn_inbound_messages tim
                    where tim.tenant_id = m.tenant_id and tim.turn_id = t.id
                      and tim.message_id = im.id and tim.conversation_id = m.conversation_id
                 )
               )
             order by im.seq desc
             limit 1
          ) between clock_timestamp()-interval '23 hours 59 minutes' and clock_timestamp()`,
      [tenantId, messageId, job.id, job.worker, job.fence],
    );
    if (!attempt.rowCount) {
      if (!await ownsJob(client, job)) return 'stale';
      return record(client, job, 'cancelled', 'dispatch_expired');
    }
    const input: ZernioSendInput = { ...target, text: row.body };
    let outcome: Outcome;
    try {
      const result = await sendZernioTextMessage(input);
      outcome = result.ok ? 'accepted' :
        [400,401,403,404,422].includes(result.status) ? 'failed' : 'uncertain';
    } catch {
      outcome = 'uncertain';
    }
    return record(client, job, outcome, outcome === 'accepted' ? null : 'provider_' + outcome);
  });
}

// Only call with externally confirmed evidence. Never retry an ambiguous POST.
export async function reconcileDispatch(
  db: PostgresDatabase, tenantId: string, messageId: string, outcome: 'accepted' | 'failed',
): Promise<string | null> {
  return db.withTenant(tenantId, async client => {
    const result = await client.query(
      `update app.jobs set status='running',claimed_by='reconciliation',fence=fence+1
        where tenant_id=$1 and message_id=$2 and kind='send_message' and status='needs_reconciliation'
        returning id,conversation_id,fence,attempt_count`, [tenantId,messageId],
    );
    const row = result.rows[0];
    if (!row) return null;
    await record(client, {
      id: row.id, conversationId: row.conversation_id, tenantId, worker:'reconciliation',
      attempts: row.attempt_count, fence: row.fence, kind:'send_message', messageId,
    }, outcome, outcome === 'accepted' ? null : 'confirmed_rejection');
    return row.conversation_id;
  });
}
