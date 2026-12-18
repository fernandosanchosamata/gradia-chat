import type pg from 'pg';
import { isUuid } from '../../infrastructure/postgres/database.js';
import type { PostgresDatabase } from '../../infrastructure/postgres/database.js';
import { decodeCatalogOfferRef } from '../catalog/catalog-contracts.js';
import { getEligibleSelectionRepository } from '../catalog/catalog-repository.js';
import {
  deriveInvalidCommercialEffectKey,
  derivePreferenceEffectKey,
  deriveSelectionEffectKey,
  normalizeCommercialText,
  normalizePreferenceStorage,
  parseCommercialPreferenceInput,
  parseCommercialSelectionInput,
  type CommercialActionAuthorization,
  type CommercialActionOutcome,
  type CommercialActionType,
  type CommercialState,
  type CommercialTurnActionSummary,
  type DomainActionResult,
} from './commercial-contracts.js';
import {
  applyPreferenceStateRepository,
  applySelectionStateRepository,
  getCommercialActionByEffectKeyRepository,
  getCommercialStateRepository,
  hasConflictingTurnActionRepository,
  insertCommercialActionRepository,
  listCommercialTurnActionsRepository,
  updateCommercialActionRepository,
  validateAuthorizedCommercialTurnRepository,
} from './commercial-repository.js';

export interface CommercialControlService {
  applySelection(
    authorization: CommercialActionAuthorization,
    input: unknown,
  ): Promise<DomainActionResult<CommercialActionOutcome>>;

  applyPreference(
    authorization: CommercialActionAuthorization,
    input: unknown,
  ): Promise<DomainActionResult<CommercialActionOutcome>>;
  listTurnActions(tenantId: string, turnId: string): Promise<CommercialTurnActionSummary[]>;
  getState(tenantId: string, conversationId: string): Promise<CommercialState | null>;
}

type MutationEvaluation =
  | { status: 'applied'; stateRevision: string }
  | { status: 'blocked'; reasonCode: string };

/**
 * Control Plane comercial: autoridad determinista separada del LLM. Toda
 * acción revalida contexto/fence y persiste acción + estado en la misma
 * transacción; un efecto aplicado se reproduce sin volver a mutar el estado.
 */
export function createCommercialControlService(
  db: PostgresDatabase,
): CommercialControlService {
  async function persistOutcome(
    client: pg.PoolClient,
    input: {
      authorization: CommercialActionAuthorization;
      effectKey: string;
      actionType: CommercialActionType;
      existingId: string | null;
      status: 'applied' | 'blocked';
      reasonCode: string | null;
      resultStateRevision: string | null;
    },
  ): Promise<void> {
    const { turn } = input.authorization;
    if (input.existingId) {
      await updateCommercialActionRepository(client, {
        tenantId: turn.tenantId,
        id: input.existingId,
        status: input.status,
        reasonCode: input.reasonCode,
        resultStateRevision: input.resultStateRevision,
      });
      return;
    }
    await insertCommercialActionRepository(client, {
      tenantId: turn.tenantId,
      conversationId: turn.conversationId,
      turnId: turn.turnId,
      effectKey: input.effectKey,
      actionType: input.actionType,
      status: input.status,
      reasonCode: input.reasonCode,
      resultStateRevision: input.resultStateRevision,
    });
  }

  async function executeAction(
    authorization: CommercialActionAuthorization,
    actionType: CommercialActionType,
    effectKey: string,
    evaluate: (client: pg.PoolClient) => Promise<MutationEvaluation>,
  ): Promise<DomainActionResult<CommercialActionOutcome>> {
    const { tenantId, conversationId, turnId } = authorization.turn;
    if (!isUuid(tenantId) || !isUuid(conversationId) || !isUuid(turnId)) {
      return { status: 'blocked', reasonCode: 'turn_not_authorized' };
    }

    try {
      return await db.withTenant(tenantId, async (client) => {
        const authorizationFailure = await validateAuthorizedCommercialTurnRepository(
          client,
          authorization,
        );
        if (authorizationFailure) {
          return { status: 'blocked', reasonCode: authorizationFailure };
        }

        const existing = await getCommercialActionByEffectKeyRepository(
          client,
          tenantId,
          effectKey,
        );
        if (existing?.status === 'applied') {
          return {
            status: 'applied',
            value: {
              actionType,
              stateRevision: existing.resultStateRevision ?? '0',
            },
            replayed: true,
          };
        }
        if (existing?.status === 'blocked') {
          return {
            status: 'blocked',
            reasonCode: existing.reasonCode ?? 'action_blocked',
          };
        }

        const conflict = await hasConflictingTurnActionRepository(
          client,
          tenantId,
          turnId,
          actionType,
          effectKey,
        );
        const outcome: MutationEvaluation = conflict
          ? { status: 'blocked', reasonCode: 'action_conflict_same_turn' }
          : await evaluate(client);

        if (outcome.status === 'blocked') {
          await persistOutcome(client, {
            authorization,
            effectKey,
            actionType,
            existingId: existing?.id ?? null,
            status: 'blocked',
            reasonCode: outcome.reasonCode,
            resultStateRevision: null,
          });
          return { status: 'blocked', reasonCode: outcome.reasonCode };
        }

        await persistOutcome(client, {
          authorization,
          effectKey,
          actionType,
          existingId: existing?.id ?? null,
          status: 'applied',
          reasonCode: null,
          resultStateRevision: outcome.stateRevision,
        });
        return {
          status: 'applied',
          value: { actionType, stateRevision: outcome.stateRevision },
          replayed: false,
        };
      });
    } catch {
      return {
        status: 'failed',
        reasonCode: 'commercial_persistence_failed',
        retryable: true,
      };
    }
  }

  return {
    async applySelection(authorization, input) {
      const parsed = parseCommercialSelectionInput(input);
      const { tenantId, conversationId, turnId } = authorization.turn;
      const effectKey = parsed
        ? deriveSelectionEffectKey({
            tenantId,
            turnId,
            offerRef: parsed.offerRef,
          })
        : deriveInvalidCommercialEffectKey({
            tenantId,
            turnId,
            actionType: 'selection',
            rawInput: input,
          });

      return executeAction(authorization, 'selection', effectKey, async (client) => {
        if (!authorization.policySnapshot.capabilities.queryCatalog) {
          return { status: 'blocked', reasonCode: 'capability_disabled' };
        }
        if (!parsed) {
          return { status: 'blocked', reasonCode: 'offer_ref_invalid' };
        }
        const ref = decodeCatalogOfferRef(parsed.offerRef);
        if (!ref) {
          return { status: 'blocked', reasonCode: 'offer_ref_invalid' };
        }
        if (!authorization.authorizedOfferRefs.includes(parsed.offerRef)) {
          return { status: 'blocked', reasonCode: 'offer_not_authorized_for_turn' };
        }
        const eligible = await getEligibleSelectionRepository(client, tenantId, ref);
        if (!eligible || eligible.offer.offerRef !== parsed.offerRef) {
          return { status: 'blocked', reasonCode: 'offer_not_eligible' };
        }
        const stateRevision = await applySelectionStateRepository(client, {
          tenantId,
          conversationId,
          itemId: eligible.itemId,
          variantId: eligible.variantId,
        });
        return { status: 'applied', stateRevision };
      });
    },

    async applyPreference(authorization, input) {
      const parsed = parseCommercialPreferenceInput(input);
      const normalizedValue =
        parsed === null
          ? null
          : parsed.value === null
            ? null
            : normalizePreferenceStorage(parsed.value);
      const invalidPreference =
        parsed !== null &&
        normalizedValue !== null &&
        (normalizedValue.length < 1 || normalizedValue.length > 120);
      const { tenantId, conversationId, turnId } = authorization.turn;
      const effectKey =
        parsed === null || invalidPreference
          ? deriveInvalidCommercialEffectKey({
              tenantId,
              turnId,
              actionType: 'preference',
              rawInput: input,
            })
          : derivePreferenceEffectKey({
              tenantId,
              turnId,
              value: normalizedValue,
            });

      return executeAction(authorization, 'preference', effectKey, async (client) => {
        if (!authorization.policySnapshot.capabilities.recordPreferences) {
          return { status: 'blocked', reasonCode: 'capability_disabled' };
        }
        if (parsed === null || invalidPreference) {
          return { status: 'blocked', reasonCode: 'preference_invalid_input' };
        }
        const authorized =
          normalizedValue === null
            ? authorization.acceptedPreferenceFacts.some(
                (fact) => fact.operation === 'remove',
              )
            : authorization.acceptedPreferenceFacts.some(
                (fact) =>
                  fact.operation !== 'remove' &&
                  normalizeCommercialText(fact.value) ===
                    normalizeCommercialText(normalizedValue),
              );
        if (!authorized) {
          return { status: 'blocked', reasonCode: 'preference_not_authorized_for_turn' };
        }
        const stateRevision = await applyPreferenceStateRepository(client, {
          tenantId,
          conversationId,
          preferenceText: normalizedValue,
        });
        return { status: 'applied', stateRevision };
      });
    },

    async listTurnActions(tenantId, turnId) {
      if (!isUuid(tenantId) || !isUuid(turnId)) return [];
      return db.withTenant(tenantId, (client) =>
        listCommercialTurnActionsRepository(client, tenantId, turnId),
      );
    },

    async getState(tenantId, conversationId) {
      if (!isUuid(tenantId) || !isUuid(conversationId)) return null;
      return db.withTenant(tenantId, (client) =>
        getCommercialStateRepository(client, tenantId, conversationId),
      );
    },
  };
}
