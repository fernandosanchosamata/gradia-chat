import { createHash } from 'node:crypto';
import { z } from 'zod';
import type { AssistantPolicySnapshot } from '../assistant-config/assistant-instructions.js';
import { decodeCatalogOfferRef } from '../catalog/catalog-contracts.js';
import type { AuthorizedTurnContext } from '../conversations/conversation-contracts.js';

export const COMMERCIAL_ACTION_TYPES = ['selection', 'preference'] as const;
export type CommercialActionType = (typeof COMMERCIAL_ACTION_TYPES)[number];

export const COMMERCIAL_ACTION_STATUSES = ['applied', 'blocked', 'failed'] as const;
export type CommercialActionStatus = (typeof COMMERCIAL_ACTION_STATUSES)[number];

export type DomainActionResult<T> =
  | { status: 'applied'; value: T; replayed: boolean }
  | { status: 'blocked'; reasonCode: string }
  | { status: 'failed'; reasonCode: string; retryable: boolean };

export interface CommercialActionOutcome {
  actionType: CommercialActionType;
  stateRevision: string;
}

export interface CommercialActionSummary {
  actionType: CommercialActionType;
  status: CommercialActionStatus;
}

export interface CommercialTurnActionSummary extends CommercialActionSummary {
  reasonCode: string | null;
}

export interface CommercialState {
  conversationId: string;
  selectedItemId: string | null;
  selectedVariantId: string | null;
  preferenceText: string | null;
  stateRevision: string;
  updatedAt: string;
}

export interface CommercialPreferenceFact {
  value: string;
  operation: 'add' | 'replace' | 'remove';
  previousValue: string | null;
}

/**
 * Contexto autorizado reconstruido por el servidor para cada turno. Las tools
 * y el agente nunca deciden tenant, fence, IDs ni claves de efecto.
 */
export interface CommercialActionAuthorization {
  readonly turn: AuthorizedTurnContext;
  readonly policySnapshot: AssistantPolicySnapshot;
  readonly assistantConfigRevision: string;
  readonly authorizedOfferRefs: readonly string[];
  readonly acceptedPreferenceFacts: readonly CommercialPreferenceFact[];
}

export const commercialSelectionInputSchema = z.strictObject({
  offerRef: z.string().trim().min(1).max(100),
});
export type CommercialSelectionInput = z.infer<typeof commercialSelectionInputSchema>;

export const commercialPreferenceInputSchema = z.strictObject({
  value: z.string().trim().min(1).max(120).nullable(),
});
export type CommercialPreferenceInput = z.infer<typeof commercialPreferenceInputSchema>;

export function parseCommercialSelectionInput(
  input: unknown,
): CommercialSelectionInput | null {
  const parsed = commercialSelectionInputSchema.safeParse(input);
  return parsed.success ? parsed.data : null;
}

export function parseCommercialPreferenceInput(
  input: unknown,
): CommercialPreferenceInput | null {
  const parsed = commercialPreferenceInputSchema.safeParse(input);
  return parsed.success ? parsed.data : null;
}

/** Normaliza solo para comparar/derivar claves; no altera el texto persistido. */
export function normalizeCommercialText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

/** Texto breve validado que se conserva como preferencia comercial vigente. */
export function normalizePreferenceStorage(value: string): string {
  return value.replace(/\s+/g, ' ').trim();
}

function shortHash(value: string): string {
  return createHash('sha256').update(value, 'utf8').digest('hex');
}

function selectionCanonicalTarget(offerRef: string): string {
  const ref = decodeCatalogOfferRef(offerRef);
  if (!ref) return `invalid:${shortHash(offerRef.trim())}`;
  return `${ref.type}:${ref.id}`;
}

function preferenceCanonicalTarget(value: string | null): string {
  if (value === null) return 'clear';
  return `value:${normalizeCommercialText(value)}`;
}

function serializeForHash(value: unknown): string {
  try {
    return JSON.stringify(value) ?? 'undefined';
  } catch {
    return 'unserializable';
  }
}

/**
 * Identidad estable de efecto derivada en servidor de turno + tipo + objetivo
 * canónico validado; nunca del texto crudo ni de intentos de tool del modelo.
 */
export function deriveCommercialEffectKey(input: {
  tenantId: string;
  turnId: string;
  actionType: CommercialActionType;
  canonicalTarget: string;
}): string {
  return createHash('sha256')
    .update(
      JSON.stringify([
        'gradia:commercial-action:v1',
        input.tenantId,
        input.turnId,
        input.actionType,
        input.canonicalTarget,
      ]),
      'utf8',
    )
    .digest('hex');
}

export function deriveSelectionEffectKey(input: {
  tenantId: string;
  turnId: string;
  offerRef: string;
}): string {
  return deriveCommercialEffectKey({
    tenantId: input.tenantId,
    turnId: input.turnId,
    actionType: 'selection',
    canonicalTarget: selectionCanonicalTarget(input.offerRef),
  });
}

export function derivePreferenceEffectKey(input: {
  tenantId: string;
  turnId: string;
  value: string | null;
}): string {
  return deriveCommercialEffectKey({
    tenantId: input.tenantId,
    turnId: input.turnId,
    actionType: 'preference',
    canonicalTarget: preferenceCanonicalTarget(input.value),
  });
}

export function deriveInvalidCommercialEffectKey(input: {
  tenantId: string;
  turnId: string;
  actionType: CommercialActionType;
  rawInput: unknown;
}): string {
  return deriveCommercialEffectKey({
    tenantId: input.tenantId,
    turnId: input.turnId,
    actionType: input.actionType,
    canonicalTarget: `invalid-input:${shortHash(serializeForHash(input.rawInput))}`,
  });
}
