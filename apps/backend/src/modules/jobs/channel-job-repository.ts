import type pg from 'pg';
import { claimPendingTurnRepository, finishTurnRepository } from '../conversations/conversation-repository.js';
import type { AuthorizedTurnContext, TurnResult } from '../conversations/conversation-contracts.js';

interface Claim {
  id: string;
  tenantId: string;
  conversationId: string;
  fence: string;
  worker: string;
  attempts: number;
}

export type ChannelJob = Claim & (
  | { kind: 'process_turn'; context: AuthorizedTurnContext }
  | { kind: 'send_message'; messageId: string }
);

// Only the head of each conversation is eligible, even during a retry delay.
// A pending dispatch precedes the next inbound regardless of outbound sequence.
const CHANNEL_HEAD = `
       from app.jobs j
       join app.conversations c on c.tenant_id=j.tenant_id and c.id=j.conversation_id
       left join app.turns t on t.tenant_id=j.tenant_id and t.id=j.turn_id and t.conversation_id=c.id
       join app.messages m on m.tenant_id=j.tenant_id and m.conversation_id=c.id
         and m.connection_id=c.connection_id and m.id=coalesce(j.message_id,t.inbound_message_id)
      where j.tenant_id=$1
        and c.archived_at is null
        and ($2::text is null or exists (
          select 1 from app.contacts ct where ct.tenant_id=c.tenant_id
           and ct.id=c.contact_id and ct.connection_id=c.connection_id and ct.external_contact_key=$2))
        and ($3::text is null or exists (
          select 1 from app.channel_connections ch where ch.tenant_id=c.tenant_id
           and ch.id=c.connection_id and ch.assistant_id=c.assistant_id
           and ch.provider='zernio' and ch.channel='whatsapp' and ch.external_account_id=$3))
        and ($4::uuid is null or j.id=$4)
        and j.kind in ('process_turn','send_message')
        and ((j.status='pending' and ($5::boolean or j.available_at<=clock_timestamp()))
          or (j.status='running' and j.lease_until<=clock_timestamp()))
        and (c.active_turn_id is null or
          (c.active_turn_id=j.turn_id and c.processing_lease_until<=clock_timestamp()))
        and not exists (
          select 1 from app.jobs prior
          left join app.turns pt on pt.tenant_id=prior.tenant_id and pt.id=prior.turn_id
          join app.messages pm on pm.tenant_id=prior.tenant_id and pm.conversation_id=prior.conversation_id
            and pm.id=coalesce(prior.message_id,pt.inbound_message_id)
          where prior.tenant_id=j.tenant_id and prior.conversation_id=c.id
            and prior.status in ('pending','running')
            and ((prior.kind='send_message' and j.kind='process_turn')
              or (prior.kind=j.kind and pm.seq<m.seq)))`;

export interface ChannelTarget {
  tenantId: string;
  conversationId: string; // External conversation key, resolved from server configuration.
  accountId: string;
}

export async function findChannelHead(client: pg.PoolClient, target: ChannelTarget, includeFuture: boolean) {
  const result = await client.query<{id: string; fence: string; available_at: Date}>(
    `select j.id, j.fence::text, j.available_at ${CHANNEL_HEAD}
      order by j.available_at,j.id limit 1`,
    [target.tenantId, target.conversationId, target.accountId, null, includeFuture],
  );
  return result.rows[0];
}

export async function claimChannelJob(
  client: pg.PoolClient, tenantId: string, worker: string,
  protectMemory: (turn: AuthorizedTurnContext) => Promise<void>, externalConversation?: string,
): Promise<ChannelJob | null> {
  const step = await claimChannelStep(client, tenantId, worker, protectMemory, externalConversation);
  return step === 'checkpointed' ? null : step;
}

export async function claimChannelStep(
  client: pg.PoolClient, tenantId: string, worker: string,
  protectMemory: (turn: AuthorizedTurnContext) => Promise<void>, externalConversation?: string,
  requested?: { accountId: string; jobId: string },
): Promise<ChannelJob | 'checkpointed' | null> {
  const candidate = await client.query(
    `select j.id, j.conversation_id, j.kind, j.message_id, j.turn_id, t.status as turn_status
       ${CHANNEL_HEAD}
      order by j.available_at,j.id limit 1 for update of c,j skip locked`,
    [tenantId, externalConversation ?? null, requested?.accountId ?? null, requested?.jobId ?? null, false],
  );
  const row = candidate.rows[0];
  if (!row) return null;
  const claimed = await client.query(
    `update app.jobs set status='running', claimed_by=$3, fence=fence+1,
       attempt_count=attempt_count+1, lease_until=clock_timestamp()+interval '60 seconds'
      where tenant_id=$1 and id=$2 returning fence,attempt_count`,
    [tenantId, row.id, worker],
  );
  const claim = {
    id: row.id, conversationId: row.conversation_id, tenantId, worker,
    fence: String(claimed.rows[0].fence), attempts: Number(claimed.rows[0].attempt_count),
  };
  if (row.kind === 'send_message') {
    return { ...claim, kind: 'send_message', messageId: row.message_id };
  }
  // Crash after turn completion but before the job checkpoint.
  if (!['pending','running'].includes(row.turn_status)) {
    await checkpoint(client, claim, row.turn_status === 'failed' ? 'failed' : 'done', null);
    return 'checkpointed';
  }
  const context = await claimPendingTurnRepository(client, tenantId, row.turn_id, protectMemory);
  if (!context) throw new Error('turn_claim_failed');
  if (claim.attempts > 3) {
    await finishTurnRepository(client, tenantId, context, 'failed', 'attempts_exhausted');
    await checkpoint(client, claim, 'failed', 'attempts_exhausted');
    return 'checkpointed';
  }
  return { ...claim, kind: 'process_turn', context };
}

export async function ownsJob(client: pg.PoolClient, job: ChannelJob): Promise<boolean> {
  const result = await client.query(
    `select 1 from app.jobs where tenant_id=$1 and id=$2 and status='running'
       and fence=$3 and claimed_by=$4 and lease_until>clock_timestamp()
       and conversation_id=$5 and kind=$6 and coalesce(message_id,turn_id)=$7 for update`,
    [job.tenantId, job.id, job.fence, job.worker, job.conversationId, job.kind,
      job.kind === 'send_message' ? job.messageId : job.context.turnId],
  );
  return result.rowCount === 1;
}

export async function checkpoint(
  client: pg.PoolClient, job: Claim,
  status: 'pending' | 'done' | 'failed' | 'cancelled' | 'needs_reconciliation',
  code: string | null,
): Promise<void> {
  const updated = await client.query(
    `update app.jobs set status=$5, last_error_code=$6, lease_until=null, claimed_by=null,
        available_at=case when $5='pending' then now()+attempt_count*interval '2 seconds' else available_at end
      where tenant_id=$1 and id=$2 and fence=$3 and claimed_by=$4 and status='running'`,
    [job.tenantId, job.id, job.fence, job.worker, status, code],
  );
  if (!updated.rowCount) throw new Error('job_fence_stale');
}

export async function checkpointTurn(
  client: pg.PoolClient, job: ChannelJob & {kind:'process_turn'}, result: TurnResult,
): Promise<void> {
  if (!await ownsJob(client, job)) return;
  const turn = await client.query(
    'select status from app.turns where tenant_id=$1 and id=$2 and fence=$3 for update',
    [job.tenantId, job.context.turnId, job.context.processingFence],
  );
  // A failed native call can leave a running turn. Only lease recovery can replace it.
  if (!turn.rowCount || turn.rows[0].status === 'running') return;
  if (result.kind === 'failed' && result.retryable && job.attempts < 3 &&
      turn.rows[0].status === 'failed') {
    await client.query(
      "update app.turns set status='pending', finished_at=null where tenant_id=$1 and id=$2",
      [job.tenantId, job.context.turnId],
    );
    return checkpoint(client, job, 'pending', result.reasonCode);
  }
  await checkpoint(client, job, result.kind === 'failed' ? 'failed' : 'done',
    result.kind === 'response_ready' ? null : result.reasonCode);
}
