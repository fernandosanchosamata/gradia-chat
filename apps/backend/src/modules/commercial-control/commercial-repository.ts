import type pg from 'pg';
import { validateAuthorizedTurnRepository } from '../conversations/conversation-repository.js';
import type {
  CommercialActionAuthorization,
  CommercialActionStatus,
  CommercialActionType,
  CommercialState,
  CommercialTurnActionSummary,
} from './commercial-contracts.js';

export interface CommercialActionRow {
  id: string;
  actionType: CommercialActionType;
  status: CommercialActionStatus;
  reasonCode: string | null;
  resultStateRevision: string | null;
}

interface CommercialStateRow {
  conversation_id: string;
  selected_item_id: string | null;
  selected_variant_id: string | null;
  preference_text: string | null;
  state_revision: string;
  updated_at: Date | string;
}

function toIso(value: Date | string): string {
  return value instanceof Date ? value.toISOString() : new Date(value).toISOString();
}

/**
 * Bloquea la conversación y revalida turno, fence, lease, modo, epochs y
 * revisión de configuración del asistente antes de cualquier acción comercial.
 * Devuelve un código saneado si el turno ya no está autorizado.
 */
export async function validateAuthorizedCommercialTurnRepository(
  client: pg.PoolClient,
  authorization: CommercialActionAuthorization,
): Promise<string | null> {
  return validateAuthorizedTurnRepository(
    client,
    authorization.turn,
    authorization.assistantConfigRevision,
  );
}

export async function getCommercialActionByEffectKeyRepository(
  client: pg.PoolClient,
  tenantId: string,
  effectKey: string,
): Promise<CommercialActionRow | null> {
  const result = await client.query<{
    id: string;
    action_type: CommercialActionType;
    status: CommercialActionStatus;
    reason_code: string | null;
    result_state_revision: string | null;
  }>(
    `select id, action_type, status, reason_code, result_state_revision::text as result_state_revision
       from app.commercial_actions
      where tenant_id = $1::uuid
        and effect_key = $2`,
    [tenantId, effectKey],
  );
  const row = result.rows[0];
  if (!row) return null;
  return {
    id: row.id,
    actionType: row.action_type,
    status: row.status,
    reasonCode: row.reason_code,
    resultStateRevision: row.result_state_revision,
  };
}

export async function hasConflictingTurnActionRepository(
  client: pg.PoolClient,
  tenantId: string,
  turnId: string,
  actionType: CommercialActionType,
  effectKey: string,
): Promise<boolean> {
  const result = await client.query<{ exists: boolean }>(
    `select exists (
       select 1
         from app.commercial_actions
        where tenant_id = $1::uuid
          and turn_id = $2::uuid
          and action_type = $3
          and effect_key <> $4
     ) as exists`,
    [tenantId, turnId, actionType, effectKey],
  );
  return result.rows[0]?.exists === true;
}

export async function insertCommercialActionRepository(
  client: pg.PoolClient,
  input: {
    tenantId: string;
    conversationId: string;
    turnId: string;
    effectKey: string;
    actionType: CommercialActionType;
    status: CommercialActionStatus;
    reasonCode: string | null;
    resultStateRevision: string | null;
  },
): Promise<void> {
  await client.query(
    `insert into app.commercial_actions (
       tenant_id, conversation_id, turn_id, effect_key, action_type, status,
       reason_code, result_state_revision, completed_at
     ) values (
       $1::uuid, $2::uuid, $3::uuid, $4, $5, $6, $7, $8::bigint, now()
     )`,
    [
      input.tenantId,
      input.conversationId,
      input.turnId,
      input.effectKey,
      input.actionType,
      input.status,
      input.reasonCode,
      input.resultStateRevision,
    ],
  );
}

export async function updateCommercialActionRepository(
  client: pg.PoolClient,
  input: {
    tenantId: string;
    id: string;
    status: CommercialActionStatus;
    reasonCode: string | null;
    resultStateRevision: string | null;
  },
): Promise<void> {
  await client.query(
    `update app.commercial_actions
        set status = $3,
            reason_code = $4,
            result_state_revision = $5::bigint,
            completed_at = now()
      where tenant_id = $1::uuid
        and id = $2::uuid`,
    [
      input.tenantId,
      input.id,
      input.status,
      input.reasonCode,
      input.resultStateRevision,
    ],
  );
}

export async function applySelectionStateRepository(
  client: pg.PoolClient,
  input: {
    tenantId: string;
    conversationId: string;
    itemId: string;
    variantId: string | null;
  },
): Promise<string> {
  const result = await client.query<{ state_revision: string }>(
    `insert into app.commercial_state (
       tenant_id, conversation_id, selected_item_id, selected_variant_id, state_revision
     ) values ($1::uuid, $2::uuid, $3::uuid, $4::uuid, 1)
     on conflict (tenant_id, conversation_id) do update
       set selected_item_id = excluded.selected_item_id,
           selected_variant_id = excluded.selected_variant_id,
           state_revision = app.commercial_state.state_revision + 1
     returning state_revision::text as state_revision`,
    [input.tenantId, input.conversationId, input.itemId, input.variantId],
  );
  const revision = result.rows[0]?.state_revision;
  if (!revision) throw new Error('No se pudo actualizar el estado comercial');
  return revision;
}

export async function applyPreferenceStateRepository(
  client: pg.PoolClient,
  input: {
    tenantId: string;
    conversationId: string;
    preferenceText: string | null;
  },
): Promise<string> {
  const result = await client.query<{ state_revision: string }>(
    `insert into app.commercial_state (
       tenant_id, conversation_id, preference_text, state_revision
     ) values ($1::uuid, $2::uuid, $3, 1)
     on conflict (tenant_id, conversation_id) do update
       set preference_text = excluded.preference_text,
           state_revision = app.commercial_state.state_revision + 1
     returning state_revision::text as state_revision`,
    [input.tenantId, input.conversationId, input.preferenceText],
  );
  const revision = result.rows[0]?.state_revision;
  if (!revision) throw new Error('No se pudo actualizar el estado comercial');
  return revision;
}

export async function getCommercialStateRepository(
  client: pg.PoolClient,
  tenantId: string,
  conversationId: string,
): Promise<CommercialState | null> {
  const result = await client.query<CommercialStateRow>(
    `select conversation_id, selected_item_id, selected_variant_id,
            preference_text, state_revision::text as state_revision, updated_at
       from app.commercial_state
      where tenant_id = $1::uuid
        and conversation_id = $2::uuid`,
    [tenantId, conversationId],
  );
  const row = result.rows[0];
  if (!row) return null;
  return {
    conversationId: row.conversation_id,
    selectedItemId: row.selected_item_id,
    selectedVariantId: row.selected_variant_id,
    preferenceText: row.preference_text,
    stateRevision: row.state_revision,
    updatedAt: toIso(row.updated_at),
  };
}

export async function listCommercialTurnActionsRepository(
  client: pg.PoolClient,
  tenantId: string,
  turnId: string,
): Promise<CommercialTurnActionSummary[]> {
  const result = await client.query<{
    action_type: CommercialActionType;
    status: CommercialActionStatus;
    reason_code: string | null;
  }>(
    `select action_type, status, reason_code
       from app.commercial_actions
      where tenant_id = $1::uuid
        and turn_id = $2::uuid
      order by created_at asc, id asc`,
    [tenantId, turnId],
  );
  return result.rows.map((row) => ({
    actionType: row.action_type,
    status: row.status,
    reasonCode: row.reason_code,
  }));
}
