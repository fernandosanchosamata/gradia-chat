import { conversationMemoryScope } from './memory-scope.js';
import { randomUUID } from 'node:crypto';
import type pg from 'pg';
import { enqueueProcessTurnJobRepository } from '../jobs/job-repository.js';
import type {
  AuthorizedTurnContext,
  ConversationDeliveryStatus,
  EffectiveHistoryMessage,
} from './conversation-contracts.js';

export interface ConnectionRow {
  id: string;
  assistantId: string;
  configRevision: string;
  status: string;
}

export interface ContactRow {
  id: string;
  tenantId: string;
  connectionId: string;
  externalContactKey: string;
}

export interface ConversationRow {
  id: string;
  tenantId: string;
  connectionId: string;
  contactId: string;
  assistantId: string;
  threadId: string;
  resourceId: string;
  nextMessageSeq: string;
  attentionEpoch: string;
  mode: 'automatic' | 'manual';
  followupStatus: 'open' | 'pending' | 'closed';
  protectedSuspension: boolean;
}

interface MessageRow {
  id: string;
  seq: string;
  direction: 'inbound' | 'outbound';
  origin: 'customer' | 'assistant' | 'operator' | 'system';
  body: string | null;
  operator_user_id: string | null;
  delivery_status: string;
}

export interface TurnContextRow {
  turnId: string;
  tenantId: string;
  processingFence: string;
  attemptCount: number;
  conversationId: string;
  connectionId: string;
  contactId: string;
  assistantId: string;
  threadId: string;
  resourceId: string;
  inboundMessageId: string;
  inboundSeq: string;
  inboundText: string;
  inboundMessages?: ReadonlyArray<{ messageId: string; seq: string; text: string }>;
  conversationMode: 'automatic' | 'manual';
  protectedSuspension: boolean;
  attentionEpoch: string;
  activationEpoch: string;
  configRevision: string;
  assistantEnabled: boolean;
  assistantConfigRevision: string;
  assistantActivationEpoch: string;
  connectionRevision: string;
}

function toIsoString(value: Date | string | null): string | null {
  if (value === null) return null;
  return value instanceof Date ? value.toISOString() : new Date(value).toISOString();
}

export async function getConnectionForTenantRepository(
  client: pg.PoolClient,
  tenantId: string,
): Promise<ConnectionRow | null> {
  const result = await client.query<{
    id: string;
    assistant_id: string;
    config_revision: string;
    status: string;
  }>(
    `select id, assistant_id, config_revision, status
       from app.channel_connections
      where tenant_id = $1::uuid
      order by created_at, id
      limit 1`,
    [tenantId],
  );
  const row = result.rows[0];
  if (!row) return null;
  return {
    id: row.id,
    assistantId: row.assistant_id,
    configRevision: String(row.config_revision),
    status: row.status,
  };
}

export async function getOrCreateContactRepository(
  client: pg.PoolClient,
  tenantId: string,
  connectionId: string,
  externalContactKey: string,
  profile?: { displayName?: string | null; phoneE164?: string | null },
): Promise<ContactRow> {
  const displayName = profile?.displayName?.trim().slice(0, 200) || null;
  const phoneE164 =
    profile?.phoneE164 && /^\+[1-9][0-9]{6,14}$/.test(profile.phoneE164)
      ? profile.phoneE164
      : null;
  const existing = await client.query<{
    id: string;
    tenant_id: string;
    connection_id: string;
    external_contact_key: string;
  }>(
    `select id, tenant_id, connection_id, external_contact_key
       from app.contacts
      where tenant_id = $1::uuid
        and connection_id = $2::uuid
        and external_contact_key = $3`,
    [tenantId, connectionId, externalContactKey],
  );
  if (existing.rows[0]) {
    const row = existing.rows[0];
    await client.query(
      `update app.contacts
          set last_interaction_at = now(),
              display_name = coalesce($3::text, display_name),
              phone_e164 = coalesce($4::text, phone_e164)
        where tenant_id = $1::uuid and id = $2::uuid`,
      [tenantId, row.id, displayName, phoneE164],
    );
    return {
      id: row.id,
      tenantId: row.tenant_id,
      connectionId: row.connection_id,
      externalContactKey: row.external_contact_key,
    };
  }

  const inserted = await client.query<{
    id: string;
    tenant_id: string;
    connection_id: string;
    external_contact_key: string;
  }>(
    `insert into app.contacts (
       tenant_id, connection_id, external_contact_key, display_name, phone_e164
     ) values ($1::uuid, $2::uuid, $3, $4, $5)
     returning id, tenant_id, connection_id, external_contact_key`,
    [tenantId, connectionId, externalContactKey, displayName, phoneE164],
  );
  const row = inserted.rows[0];
  if (!row) throw new Error('No se pudo crear el contacto');
  return {
    id: row.id,
    tenantId: row.tenant_id,
    connectionId: row.connection_id,
    externalContactKey: row.external_contact_key,
  };
}

export async function getOrCreateConversationRepository(
  client: pg.PoolClient,
  tenantId: string,
  connectionId: string,
  contactId: string,
  assistantId: string,
): Promise<ConversationRow> {
  const mapRow = (row: {
    id: string;
    tenant_id: string;
    connection_id: string;
    contact_id: string;
    assistant_id: string;
    mastra_thread_id: string;
    mastra_resource_id: string;
    next_message_seq: string;
    attention_epoch: string;
    mode: 'automatic' | 'manual';
    followup_status: 'open' | 'pending' | 'closed';
    protected_suspension: boolean;
  }): ConversationRow => ({
    id: row.id,
    tenantId: row.tenant_id,
    connectionId: row.connection_id,
    contactId: row.contact_id,
    assistantId: row.assistant_id,
    threadId: row.mastra_thread_id,
    resourceId: row.mastra_resource_id,
    nextMessageSeq: String(row.next_message_seq),
    attentionEpoch: String(row.attention_epoch),
    mode: row.mode,
    followupStatus: row.followup_status,
    protectedSuspension: row.protected_suspension,
  });

  const existing = await client.query<{
    id: string;
    tenant_id: string;
    connection_id: string;
    contact_id: string;
    assistant_id: string;
    mastra_thread_id: string;
    mastra_resource_id: string;
    next_message_seq: string;
    attention_epoch: string;
    mode: 'automatic' | 'manual';
    followup_status: 'open' | 'pending' | 'closed';
    protected_suspension: boolean;
  }>(
    `select id, tenant_id, connection_id, contact_id, assistant_id,
            mastra_thread_id, mastra_resource_id, next_message_seq,
            attention_epoch, mode, followup_status, protected_suspension
       from app.conversations
      where tenant_id = $1::uuid
        and connection_id = $2::uuid
        and contact_id = $3::uuid
        and archived_at is null`,
    [tenantId, connectionId, contactId],
  );
  if (existing.rows[0]) return mapRow(existing.rows[0]);

  const conversationId = randomUUID();
  const { threadId, resourceId } = conversationMemoryScope(tenantId, conversationId, contactId);
  const inserted = await client.query<{
    id: string;
    tenant_id: string;
    connection_id: string;
    contact_id: string;
    assistant_id: string;
    mastra_thread_id: string;
    mastra_resource_id: string;
    next_message_seq: string;
    attention_epoch: string;
    mode: 'automatic' | 'manual';
    followup_status: 'open' | 'pending' | 'closed';
    protected_suspension: boolean;
  }>(
    `insert into app.conversations (
       id, tenant_id, connection_id, contact_id, assistant_id,
       mastra_thread_id, mastra_resource_id
     ) values ($1::uuid, $2::uuid, $3::uuid, $4::uuid, $5::uuid, $6, $7)
     returning id, tenant_id, connection_id, contact_id, assistant_id,
               mastra_thread_id, mastra_resource_id, next_message_seq,
               attention_epoch, mode, followup_status, protected_suspension`,
    [conversationId, tenantId, connectionId, contactId, assistantId, threadId, resourceId],
  );
  const row = inserted.rows[0];
  if (!row) throw new Error('No se pudo crear la conversación');
  return mapRow(row);
}

export async function findInboundByProviderMessageRepository(
  client: pg.PoolClient,
  tenantId: string,
  connectionId: string,
  providerMessageId: string,
): Promise<{ messageId: string; conversationId: string; turnId: string } | null> {
  const result = await client.query<{
    message_id: string;
    conversation_id: string;
    turn_id: string;
  }>(
    `select m.id as message_id, m.conversation_id, t.id as turn_id
       from app.messages m
       join app.turns t
         on t.tenant_id = m.tenant_id
        and t.conversation_id = m.conversation_id
        and t.inbound_message_id = m.id
      where m.tenant_id = $1::uuid
        and m.connection_id = $2::uuid
        and m.provider_message_id = $3
        and m.direction = 'inbound'`,
    [tenantId, connectionId, providerMessageId],
  );
  const row = result.rows[0];
  if (!row) return null;
  return {
    messageId: row.message_id,
    conversationId: row.conversation_id,
    turnId: row.turn_id,
  };
}

export async function allocateConversationMessageSeqRepository(
  client: pg.PoolClient,
  tenantId: string,
  conversationId: string,
  inbound: boolean,
): Promise<string> {
  const result = await client.query<{ seq: string }>(
    `update app.conversations
        set next_message_seq = next_message_seq + 1,
            last_activity_at = now(),
            last_inbound_at = case when $3::boolean then now() else last_inbound_at end
      where tenant_id = $1::uuid and id = $2::uuid
      returning (next_message_seq - 1)::text as seq`,
    [tenantId, conversationId, inbound],
  );
  const row = result.rows[0];
  if (!row) throw new Error('Conversación no encontrada al asignar secuencia');
  return row.seq;
}

export async function insertInboundMessageRepository(
  client: pg.PoolClient,
  input: {
    tenantId: string;
    conversationId: string;
    connectionId: string;
    seq: string;
    body: string;
    providerMessageId?: string;
  },
): Promise<string> {
  const result = await client.query<{ id: string }>(
    `insert into app.messages (
       tenant_id, conversation_id, connection_id, seq, direction, origin,
       kind, body, provider_message_id, delivery_status
     ) values ($1::uuid, $2::uuid, $3::uuid, $4::bigint, 'inbound', 'customer', 'text', $5, $6, 'received')
     returning id`,
    [
      input.tenantId,
      input.conversationId,
      input.connectionId,
      input.seq,
      input.body,
      input.providerMessageId ?? null,
    ],
  );
  const row = result.rows[0];
  if (!row) throw new Error('No se pudo insertar el mensaje entrante');
  return row.id;
}

export async function insertPendingTurnRepository(
  client: pg.PoolClient,
  input: {
    tenantId: string;
    conversationId: string;
    inboundMessageId: string;
    configRevision: string;
    attentionEpoch: string;
    activationEpoch: string;
  },
): Promise<string> {
  const result = await client.query<{ id: string }>(
    `insert into app.turns (
       tenant_id, conversation_id, inbound_message_id, status,
       config_revision, attention_epoch, activation_epoch
     ) values ($1::uuid, $2::uuid, $3::uuid, 'pending', $4::bigint, $5::bigint, $6::bigint)
     returning id`,
    [
      input.tenantId,
      input.conversationId,
      input.inboundMessageId,
      input.configRevision,
      input.attentionEpoch,
      input.activationEpoch,
    ],
  );
  const row = result.rows[0];
  if (!row) throw new Error('No se pudo insertar el turno');
  return row.id;
}

export async function appendInboundWithTurnRepository(
  client: pg.PoolClient,
  input: {
    tenantId: string;
    conversationId: string;
    connectionId: string;
    text: string;
    providerMessageId?: string;
    configRevision: string;
    attentionEpoch: string;
    activationEpoch: string;
    debounceWindowMs: number;
    debounceMaxWaitMs: number;
  },
): Promise<{ messageId: string; turnId: string; jobId: string; scheduledAt: Date }> {
  const seq = await allocateConversationMessageSeqRepository(
    client,
    input.tenantId,
    input.conversationId,
    true,
  );
  const messageId = await insertInboundMessageRepository(client, {
    tenantId: input.tenantId,
    conversationId: input.conversationId,
    connectionId: input.connectionId,
    seq,
    body: input.text,
    ...(input.providerMessageId !== undefined ? { providerMessageId: input.providerMessageId } : {}),
  });
  const windowMs = Math.max(0, Math.floor(input.debounceWindowMs));
  const maxWaitMs = Math.max(windowMs, Math.floor(input.debounceMaxWaitMs));
  let turnId: string;
  let jobId: string;
  let scheduledAt: Date;

  if (windowMs === 0) {
    turnId = await insertPendingTurnRepository(client, {
      tenantId: input.tenantId,
      conversationId: input.conversationId,
      inboundMessageId: messageId,
      configRevision: input.configRevision,
      attentionEpoch: input.attentionEpoch,
      activationEpoch: input.activationEpoch,
    });
    jobId = await enqueueProcessTurnJobRepository(
      client, input.tenantId, input.conversationId, turnId,
    );
    scheduledAt = new Date();
  } else {
    const open = await client.query<{
      id: string;
      job_id: string;
      debounce_opened_at: Date | string;
    }>(
      `select t.id, t.debounce_opened_at, j.id as job_id
         from app.turns t
         join app.jobs j
           on j.tenant_id = t.tenant_id and j.turn_id = t.id and j.kind = 'process_turn'
        where t.tenant_id = $1::uuid and t.conversation_id = $2::uuid
          and t.status = 'pending' and t.attempt_count = 0
          and t.debounce_opened_at is not null and t.debounce_closed_at is null
          and j.status = 'pending' and j.attempt_count = 0
        order by t.created_at desc
        limit 1
        for update of t, j`,
      [input.tenantId, input.conversationId],
    );
    if (open.rows[0]) {
      turnId = open.rows[0].id;
      jobId = open.rows[0].job_id;
      const due = await client.query<{ available_at: Date }>(
        `update app.jobs
            set available_at = least(
              clock_timestamp() + ($3::int * interval '1 millisecond'),
              $4::timestamptz + ($5::int * interval '1 millisecond')
            )
          where tenant_id = $1::uuid and id = $2::uuid
          returning available_at`,
        [input.tenantId, jobId, windowMs, open.rows[0].debounce_opened_at, maxWaitMs],
      );
      scheduledAt = due.rows[0]!.available_at;
    } else {
      turnId = await insertPendingTurnRepository(client, {
        tenantId: input.tenantId,
        conversationId: input.conversationId,
        inboundMessageId: messageId,
        configRevision: input.configRevision,
        attentionEpoch: input.attentionEpoch,
        activationEpoch: input.activationEpoch,
      });
      const opened = await client.query<{ debounce_opened_at: Date }>(
        `update app.turns set debounce_opened_at = clock_timestamp()
          where tenant_id = $1::uuid and id = $2::uuid
          returning debounce_opened_at`,
        [input.tenantId, turnId],
      );
      jobId = await enqueueProcessTurnJobRepository(
        client, input.tenantId, input.conversationId, turnId,
      );
      const due = await client.query<{ available_at: Date }>(
        `update app.jobs
            set available_at = $3::timestamptz + ($4::int * interval '1 millisecond')
          where tenant_id = $1::uuid and id = $2::uuid
          returning available_at`,
        [input.tenantId, jobId, opened.rows[0]!.debounce_opened_at, windowMs],
      );
      scheduledAt = due.rows[0]!.available_at;
    }
  }
  await client.query(
    `insert into app.turn_inbound_messages (tenant_id, conversation_id, turn_id, message_id, seq)
     values ($1::uuid, $2::uuid, $3::uuid, $4::uuid, $5::bigint)`,
    [input.tenantId, input.conversationId, turnId, messageId, seq],
  );
  return { messageId, turnId, jobId, scheduledAt };
}

/**
 * Bloquea la conversación y revalida turno, fence, lease, modo, epochs y
 * revisión de configuración antes de una mutación de dominio o de Working
 * Memory. Devuelve un código saneado si el turno ya no está autorizado.
 */
export async function validateAuthorizedTurnRepository(
  client: pg.PoolClient,
  turn: AuthorizedTurnContext,
  assistantConfigRevision: string,
): Promise<string | null> {
  const scope = conversationMemoryScope(turn.tenantId, turn.conversationId, turn.contactId);
  if (scope.threadId !== turn.threadId || scope.resourceId !== turn.resourceId) {
    return 'turn_scope_invalid';
  }
  const result = await client.query<{
    turn_status: string;
    turn_fence: string;
    processing_fence: string;
    active_turn_id: string | null;
    lease_valid: boolean;
    mode: string;
    protected_suspension: boolean;
    attention_epoch: string;
    assistant_enabled: boolean;
    assistant_activation_epoch: string;
    assistant_config_revision: string;
  }>(
    `select t.status as turn_status,
            t.fence::text as turn_fence,
            c.processing_fence::text as processing_fence,
            c.active_turn_id,
            (c.processing_lease_until is not null and c.processing_lease_until > clock_timestamp()) as lease_valid,
            c.mode,
            c.protected_suspension,
            c.attention_epoch::text as attention_epoch,
            a.enabled as assistant_enabled,
            a.activation_epoch::text as assistant_activation_epoch,
            a.config_revision::text as assistant_config_revision
       from app.conversations c
       join app.turns t
         on t.tenant_id = c.tenant_id
        and t.conversation_id = c.id
        and t.id = $3::uuid
       join app.assistants a
         on a.tenant_id = c.tenant_id
        and a.id = c.assistant_id
      where c.tenant_id = $1::uuid
        and c.id = $2::uuid
        and c.contact_id = $4 and c.mastra_thread_id = $5 and c.mastra_resource_id = $6
        and c.assistant_id = $7 and c.connection_id = $8 and t.inbound_message_id = $9
        and c.archived_at is null
      for update of c`,
    [turn.tenantId, turn.conversationId, turn.turnId, turn.contactId, scope.threadId,
      scope.resourceId, turn.assistantId, turn.connectionId, turn.inboundMessageId],
  );
  const row = result.rows[0];
  if (!row) return 'turn_not_authorized';
  if (row.turn_status !== 'running') return 'turn_not_running';
  if (
    row.turn_fence !== turn.processingFence ||
    row.processing_fence !== turn.processingFence ||
    row.active_turn_id !== turn.turnId
  ) {
    return 'turn_fence_stale';
  }
  if (!row.lease_valid) return 'turn_lease_expired';
  if (row.mode !== 'automatic') return 'conversation_manual_mode';
  if (row.protected_suspension) return 'protected_suspension';
  if (!row.assistant_enabled) return 'assistant_disabled';
  if (
    row.assistant_activation_epoch !== turn.assistantActivationEpoch ||
    turn.activationEpoch !== turn.assistantActivationEpoch
  ) {
    return 'activation_epoch_changed';
  }
  if (row.attention_epoch !== turn.attentionEpoch) return 'attention_epoch_changed';
  if (row.assistant_config_revision !== assistantConfigRevision) {
    return 'assistant_config_changed';
  }
  return null;
}

export async function claimPendingTurnRepository(
  client: pg.PoolClient,
  tenantId: string,
  turnId: string,
  protectMemory: (turn: AuthorizedTurnContext) => Promise<void>,
): Promise<TurnContextRow | null> {
  // Serialize ownership changes with memory writes and completion.
  const lock = await client.query(
    `select c.processing_fence from app.conversations c
      join app.turns t on t.tenant_id=c.tenant_id and t.conversation_id=c.id
      where c.tenant_id=$1 and t.id=$2 and
        (c.active_turn_id is null or
          (c.active_turn_id=t.id and c.processing_lease_until <= clock_timestamp()))
        and c.archived_at is null
      for update of c`,
    [tenantId, turnId],
  );
  if (!lock.rowCount) return null;
  const claimed = await client.query<{
    id: string;
    conversation_id: string;
    fence: string;
    attempt_count: number;
  }>(
    `update app.turns
        set status = 'running',
            attempt_count = attempt_count + 1,
            fence = greatest(fence, $3::bigint) + 1,
            started_at = now(),
            debounce_closed_at = coalesce(debounce_closed_at, clock_timestamp()),
            error_code = null
      where tenant_id = $1::uuid and id = $2::uuid and status in ('pending','running')
      returning id, conversation_id, fence, attempt_count`,
    [tenantId, turnId, lock.rows[0].processing_fence],
  );
  const turn = claimed.rows[0];
  if (!turn) return null;

  const context = await client.query<{
    turn_id: string;
    tenant_id: string;
    fence: string;
    attempt_count: number;
    conversation_id: string;
    connection_id: string;
    contact_id: string;
    assistant_id: string;
    thread_id: string;
    resource_id: string;
    inbound_message_id: string;
    inbound_seq: string;
    inbound_text: string;
    mode: 'automatic' | 'manual';
    protected_suspension: boolean;
    attention_epoch: string;
    activation_epoch: string;
    config_revision: string;
    assistant_enabled: boolean;
    assistant_config_revision: string;
    assistant_activation_epoch: string;
    connection_revision: string;
  }>(
    `select t.id as turn_id, t.tenant_id, t.fence, t.attempt_count,
            c.id as conversation_id, c.connection_id, c.contact_id, c.assistant_id,
            c.mastra_thread_id as thread_id, c.mastra_resource_id as resource_id,
            m.id as inbound_message_id, m.seq::text as inbound_seq, m.body as inbound_text,
            c.mode, c.protected_suspension, t.attention_epoch::text as attention_epoch,
            t.activation_epoch::text as activation_epoch,
            t.config_revision::text as config_revision,
            a.enabled as assistant_enabled,
            a.config_revision::text as assistant_config_revision,
            a.activation_epoch::text as assistant_activation_epoch,
            ch.config_revision::text as connection_revision
       from app.turns t
       join app.conversations c on c.tenant_id = t.tenant_id and c.id = t.conversation_id
       join app.assistants a on a.tenant_id = c.tenant_id and a.id = c.assistant_id
       join app.channel_connections ch on ch.tenant_id = c.tenant_id and ch.id = c.connection_id
       join app.messages m
         on m.tenant_id = t.tenant_id
        and m.conversation_id = t.conversation_id
        and m.id = t.inbound_message_id
      where t.tenant_id = $1::uuid and t.id = $2::uuid`,
    [tenantId, turnId],
  );
  const row = context.rows[0];
  if (!row) throw new Error('Contexto de turno no encontrado');
  const batch = await client.query<{ id: string; seq: string; body: string }>(
    `select m.id, m.seq::text as seq, m.body
       from app.turn_inbound_messages tim
       join app.messages m
         on m.tenant_id = tim.tenant_id and m.conversation_id = tim.conversation_id
        and m.id = tim.message_id
      where tim.tenant_id = $1::uuid and tim.turn_id = $2::uuid
      order by m.seq asc`,
    [tenantId, turnId],
  );
  const inboundMessages = batch.rows.length > 0
    ? batch.rows.map((item) => ({ messageId: item.id, seq: item.seq, text: item.body }))
    : [{ messageId: row.inbound_message_id, seq: String(row.inbound_seq), text: row.inbound_text }];

  await client.query(
    `update app.conversations
        set processing_fence = $3::bigint,
            processing_lease_until = now() + interval '60 seconds',
            active_turn_id = $2::uuid
      where tenant_id = $1::uuid and id = $4::uuid`,
    [tenantId, turnId, row.fence, row.conversation_id],
  );

  const turnContext: TurnContextRow = {
    turnId: row.turn_id,
    tenantId: row.tenant_id,
    processingFence: String(row.fence),
    attemptCount: row.attempt_count,
    conversationId: row.conversation_id,
    connectionId: row.connection_id,
    contactId: row.contact_id,
    assistantId: row.assistant_id,
    threadId: row.thread_id,
    resourceId: row.resource_id,
    inboundMessageId: row.inbound_message_id,
    inboundSeq: String(row.inbound_seq),
    inboundText: inboundMessages.map((item) => item.text).join('\n'),
    inboundMessages,
    conversationMode: row.mode,
    protectedSuspension: row.protected_suspension,
    attentionEpoch: String(row.attention_epoch),
    activationEpoch: String(row.activation_epoch ?? '0'),
    configRevision: String(row.config_revision ?? '1'),
    assistantEnabled: row.assistant_enabled,
    assistantConfigRevision: String(row.assistant_config_revision),
    assistantActivationEpoch: String(row.assistant_activation_epoch),
    connectionRevision: String(row.connection_revision),
  };
  await protectMemory(turnContext);
  return turnContext;
}

export async function finishTurnRepository(
  client: pg.PoolClient,
  tenantId: string,
  context: AuthorizedTurnContext,
  status: 'awaiting_dispatch' | 'completed' | 'skipped' | 'failed' | 'needs_reconciliation',
  errorCode: string | null,
): Promise<void> {
  const owned = await client.query(
    `select 1 from app.conversations where tenant_id=$1 and id=$2 and active_turn_id=$3
       and processing_fence=$4 and processing_lease_until > clock_timestamp() for update`,
    [tenantId, context.conversationId, context.turnId, context.processingFence],
  );
  if (!owned.rowCount) throw new Error('turn_lease_lost');
  const updated = await client.query(
    `update app.turns
        set status = $3,
            finished_at = case when $3 = 'awaiting_dispatch' then null else now() end,
            error_code = $4
      where tenant_id = $1::uuid and id = $2::uuid and status='running' and fence=$5`,
    [tenantId, context.turnId, status, errorCode, context.processingFence],
  );
  if (!updated.rowCount) throw new Error('turn_fence_stale');
  await client.query(
    `update app.conversations
        set active_turn_id = null,
            processing_lease_until = null
      where tenant_id = $1::uuid and id = $2::uuid and active_turn_id = $3::uuid`,
    [tenantId, context.conversationId, context.turnId],
  );
}

export async function getEffectiveHistoryRepository(
  client: pg.PoolClient,
  tenantId: string,
  conversationId: string,
  beforeSeq: string,
): Promise<EffectiveHistoryMessage[]> {
  const result = await client.query<MessageRow>(
    `select recent.id, recent.seq::text as seq, recent.direction, recent.origin,
            recent.body, recent.operator_user_id, recent.delivery_status
       from (
         select id, seq, direction, origin, body, operator_user_id, delivery_status
           from app.messages
          where tenant_id = $1::uuid
            and conversation_id = $2::uuid
            and seq < $3::bigint
            and (
              (direction = 'inbound' and origin = 'customer' and delivery_status = 'received')
              or (direction = 'outbound' and delivery_status = 'accepted')
            )
          order by seq desc
          limit 50
       ) recent
      order by recent.seq asc`,
    [tenantId, conversationId, beforeSeq],
  );

  return result.rows.map((row) => {
    if (row.direction === 'inbound' && row.origin === 'customer') {
      return {
        seq: row.seq,
        role: 'user' as const,
        content: row.body ?? '',
        origin: row.origin,
      };
    }
    const body = row.body ?? '';
    let content = body;
    if (row.origin === 'operator') content = `[Operador humano] ${body}`;
    else if (row.origin === 'system') content = `[Aviso del sistema] ${body}`;
    return {
      seq: row.seq,
      role: 'assistant' as const,
      content,
      origin: row.origin,
    };
  });
}

export async function insertPendingAssistantMessageRepository(
  client: pg.PoolClient,
  input: {
    tenantId: string;
    conversationId: string;
    connectionId: string;
    turnId: string;
    body: string;
    sendKey: string;
    promptVersion: string;
    expectedAttentionEpoch: string;
    expectedActivationEpoch: string;
    expectedConnectionRevision: string;
  },
): Promise<string> {
  const seq = await allocateConversationMessageSeqRepository(
    client,
    input.tenantId,
    input.conversationId,
    false,
  );
  const result = await client.query<{ id: string }>(
    `insert into app.messages (
       tenant_id, conversation_id, connection_id, seq, direction, origin, kind,
       body, source_turn_id, send_key, delivery_status, assistant_prompt_version,
       expected_attention_epoch, expected_activation_epoch, expected_connection_revision
     ) values (
       $1::uuid, $2::uuid, $3::uuid, $4::bigint, 'outbound', 'assistant', 'text',
       $5, $6::uuid, $7, 'pending', $11,
       $8::bigint, $9::bigint, $10::bigint
     )
     returning id`,
    [
      input.tenantId,
      input.conversationId,
      input.connectionId,
      seq,
      input.body,
      input.turnId,
      input.sendKey,
      input.expectedAttentionEpoch,
      input.expectedActivationEpoch,
      input.expectedConnectionRevision,
      input.promptVersion,
    ],
  );
  const row = result.rows[0];
  if (!row) throw new Error('No se pudo insertar la respuesta pendiente');
  await client.query(
    `update app.contacts
        set last_interaction_at = now()
      where tenant_id = $1::uuid
        and id = (
          select contact_id from app.conversations
           where tenant_id = $1::uuid and id = $2::uuid
        )`,
    [input.tenantId, input.conversationId],
  );
  return row.id;
}

export interface ConversationSummaryRecord {
  id: string;
  contactDisplayName: string | null;
  externalContactKey: string;
  phoneE164: string | null;
  lastActivityAt: string;
  createdAt: string;
  archivedAt: string | null;
  cursorLastActivityAt: string;
}

export interface ConversationMessageRecord {
  id: string;
  seq: string;
  direction: 'inbound' | 'outbound';
  origin: 'customer' | 'assistant' | 'operator' | 'system';
  kind: 'text';
  body: string;
  deliveryStatus: ConversationDeliveryStatus;
  createdAt: string;
  acceptedAt: string | null;
}

interface ConversationSummaryQueryRow {
  id: string;
  display_name: string | null;
  external_contact_key: string;
  phone_e164: string | null;
  last_activity_at: Date | string;
  last_activity_cursor: string;
  created_at: Date | string;
  archived_at: Date | string | null;
}

interface ConversationMessageQueryRow {
  id: string;
  seq: string;
  direction: 'inbound' | 'outbound';
  origin: 'customer' | 'assistant' | 'operator' | 'system';
  kind: 'text';
  body: string | null;
  delivery_status: ConversationDeliveryStatus;
  created_at: Date | string;
  accepted_at: Date | string | null;
}

function mapConversationSummaryRow(row: ConversationSummaryQueryRow): ConversationSummaryRecord {
  return {
    id: row.id,
    contactDisplayName: row.display_name,
    externalContactKey: row.external_contact_key,
    phoneE164: row.phone_e164,
    lastActivityAt: toIsoString(row.last_activity_at) ?? '',
    createdAt: toIsoString(row.created_at) ?? '',
    archivedAt: toIsoString(row.archived_at),
    cursorLastActivityAt: row.last_activity_cursor,
  };
}

export async function listConversationSummariesRepository(
  client: pg.PoolClient,
  tenantId: string,
  options: {
    limit: number;
    cursor: { lastActivityAt: string; id: string } | null;
  },
): Promise<ConversationSummaryRecord[]> {
  const result = await client.query<ConversationSummaryQueryRow>(
    `select c.id,
            ct.display_name,
            ct.external_contact_key,
            ct.phone_e164,
            c.last_activity_at,
            c.last_activity_at::text as last_activity_cursor,
            c.created_at,
            c.archived_at
       from app.conversations c
       join app.contacts ct
         on ct.tenant_id = c.tenant_id
        and ct.id = c.contact_id
      where c.tenant_id = $1::uuid
        and (
          $2::timestamptz is null
          or (c.last_activity_at, c.id) < ($2::timestamptz, $3::uuid)
        )
      order by c.last_activity_at desc, c.id desc
      limit $4`,
    [
      tenantId,
      options.cursor?.lastActivityAt ?? null,
      options.cursor?.id ?? null,
      options.limit,
    ],
  );
  return result.rows.map(mapConversationSummaryRow);
}

export async function getConversationSummaryRepository(
  client: pg.PoolClient,
  tenantId: string,
  conversationId: string,
): Promise<ConversationSummaryRecord | null> {
  const result = await client.query<ConversationSummaryQueryRow>(
    `select c.id,
            ct.display_name,
            ct.external_contact_key,
            ct.phone_e164,
            c.last_activity_at,
            c.last_activity_at::text as last_activity_cursor,
            c.created_at,
            c.archived_at
       from app.conversations c
       join app.contacts ct
         on ct.tenant_id = c.tenant_id
        and ct.id = c.contact_id
      where c.tenant_id = $1::uuid
        and c.id = $2::uuid`,
    [tenantId, conversationId],
  );
  const row = result.rows[0];
  return row ? mapConversationSummaryRow(row) : null;
}

export async function archiveConversationRepository(
  client: pg.PoolClient,
  tenantId: string,
  conversationId: string,
  actorUserId: string,
): Promise<ConversationSummaryRecord | null> {
  const locked = await client.query<{ id: string; archived_at: Date | string | null; active_turn_id: string | null }>(
    `select id, archived_at, active_turn_id
       from app.conversations
      where tenant_id = $1::uuid and id = $2::uuid
      for update`,
    [tenantId, conversationId],
  );
  const conversation = locked.rows[0];
  if (!conversation) return null;
  if (conversation.archived_at === null) {
    if (conversation.active_turn_id !== null) {
      throw new Error('conversation_active_turn');
    }
    await client.query(
      `update app.jobs
          set status = 'cancelled', last_error_code = 'conversation_archived',
              lease_until = null, claimed_by = null
        where tenant_id = $1::uuid and conversation_id = $2::uuid and status = 'pending'`,
      [tenantId, conversationId],
    );
    await client.query(
      `update app.turns
          set status = 'skipped', error_code = 'conversation_archived', finished_at = clock_timestamp()
        where tenant_id = $1::uuid and conversation_id = $2::uuid and status = 'pending'`,
      [tenantId, conversationId],
    );
    await client.query(
      `update app.conversations
          set archived_at = clock_timestamp(), archived_by = $3::uuid
        where tenant_id = $1::uuid and id = $2::uuid`,
      [tenantId, conversationId, actorUserId],
    );
  }
  return getConversationSummaryRepository(client, tenantId, conversationId);
}

export async function listConversationMessagesRepository(
  client: pg.PoolClient,
  tenantId: string,
  conversationId: string,
  options: { limit: number; beforeSeq: string | null },
): Promise<ConversationMessageRecord[]> {
  const result = await client.query<ConversationMessageQueryRow>(
    `select id, seq::text as seq, direction, origin, kind, body,
            delivery_status, created_at, accepted_at
       from app.messages
      where tenant_id = $1::uuid
        and conversation_id = $2::uuid
        and ($3::bigint is null or seq < $3::bigint)
      order by messages.seq desc
      limit $4`,
    [tenantId, conversationId, options.beforeSeq, options.limit],
  );
  return result.rows.map((row) => ({
    id: row.id,
    seq: row.seq,
    direction: row.direction,
    origin: row.origin,
    kind: row.kind,
    body: row.body ?? '',
    deliveryStatus: row.delivery_status,
    createdAt: toIsoString(row.created_at) ?? '',
    acceptedAt: toIsoString(row.accepted_at),
  }));
}

export async function claimResponseReformulationRepository(
  client: pg.PoolClient,
  tenantId: string,
  turnId: string,
  fence: string,
): Promise<boolean> {
  const result = await client.query(
    `update app.turns
        set response_reformulation_used = true
      where tenant_id = $1::uuid and id = $2::uuid and fence = $3::bigint
        and status = 'running' and response_reformulation_used = false
      returning id`,
    [tenantId, turnId, fence],
  );
  return result.rowCount === 1;
}

export function toIso(value: Date | string | null): string | null {
  return toIsoString(value);
}
