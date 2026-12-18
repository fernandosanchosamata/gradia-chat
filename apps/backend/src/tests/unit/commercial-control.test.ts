import { describe, expect, it } from 'vitest';
import { encodeCatalogOfferRef } from '../../modules/catalog/catalog-contracts.js';
import {
  deriveInvalidCommercialEffectKey,
  derivePreferenceEffectKey,
  deriveSelectionEffectKey,
  normalizeCommercialText,
  normalizePreferenceStorage,
  parseCommercialPreferenceInput,
  parseCommercialSelectionInput,
} from '../../modules/commercial-control/commercial-contracts.js';
import { guardCandidateResponse } from '../../modules/conversation-engine/output-guard.js';

const TENANT_ALPHA = '11111111-1111-4111-8111-111111111111';
const TENANT_BETA = '22222222-2222-4222-8222-222222222222';
const TURN_ID = '33333333-3333-4333-8333-333333333333';

describe('BL-A06 - contratos y claves de efecto del Control Plane comercial', () => {
  it('deriva claves estables, acotadas a tenant/turno/tipo/objetivo y sin datos crudos', () => {
    const itemRef = encodeCatalogOfferRef({
      type: 'item',
      id: 'd1111111-1111-4111-8111-111111111101',
    });
    const base = deriveSelectionEffectKey({
      tenantId: TENANT_ALPHA,
      turnId: TURN_ID,
      offerRef: itemRef,
    });
    expect(base).toMatch(/^[0-9a-f]{64}$/);
    expect(
      deriveSelectionEffectKey({
        tenantId: TENANT_ALPHA,
        turnId: TURN_ID,
        offerRef: itemRef,
      }),
    ).toBe(base);
    expect(
      deriveSelectionEffectKey({
        tenantId: TENANT_BETA,
        turnId: TURN_ID,
        offerRef: itemRef,
      }),
    ).not.toBe(base);
    expect(
      deriveSelectionEffectKey({
        tenantId: TENANT_ALPHA,
        turnId: '44444444-4444-4444-8444-444444444444',
        offerRef: itemRef,
      }),
    ).not.toBe(base);

    const preference = derivePreferenceEffectKey({
      tenantId: TENANT_ALPHA,
      turnId: TURN_ID,
      value: 'Entrega  en   Domicilio',
    });
    expect(preference).toMatch(/^[0-9a-f]{64}$/);
    expect(
      derivePreferenceEffectKey({
        tenantId: TENANT_ALPHA,
        turnId: TURN_ID,
        value: 'entrega en domicilio',
      }),
    ).toBe(preference);
    expect(
      derivePreferenceEffectKey({
        tenantId: TENANT_ALPHA,
        turnId: TURN_ID,
        value: 'entrega en tienda',
      }),
    ).not.toBe(preference);
    expect(
      derivePreferenceEffectKey({
        tenantId: TENANT_ALPHA,
        turnId: TURN_ID,
        value: null,
      }),
    ).not.toBe(preference);

    const invalid = deriveInvalidCommercialEffectKey({
      tenantId: TENANT_ALPHA,
      turnId: TURN_ID,
      actionType: 'selection',
      rawInput: { offerRef: 'no-valida', tenantId: TENANT_BETA },
    });
    expect(invalid).toMatch(/^[0-9a-f]{64}$/);
    expect(invalid).not.toBe(
      deriveSelectionEffectKey({
        tenantId: TENANT_ALPHA,
        turnId: TURN_ID,
        offerRef: 'no-valida',
      }),
    );
  });

  it('valida entradas estrictas de tools y normaliza solo para comparar', () => {
    expect(parseCommercialSelectionInput({ offerRef: '  ref-1  ' })).toEqual({
      offerRef: 'ref-1',
    });
    expect(parseCommercialSelectionInput({ offerRef: 'ref-1', tenantId: TENANT_BETA })).toBeNull();
    expect(parseCommercialSelectionInput({ offerRef: '' })).toBeNull();
    expect(parseCommercialSelectionInput({ offerRef: 'x'.repeat(101) })).toBeNull();
    expect(parseCommercialSelectionInput(null)).toBeNull();

    expect(parseCommercialPreferenceInput({ value: null })).toEqual({ value: null });
    expect(parseCommercialPreferenceInput({ value: '  entrega en tienda  ' })).toEqual({
      value: 'entrega en tienda',
    });
    expect(parseCommercialPreferenceInput({ value: 'x', effectKey: 'forjada' })).toBeNull();
    expect(parseCommercialPreferenceInput({ value: '' })).toBeNull();
    expect(parseCommercialPreferenceInput({ value: 'x'.repeat(121) })).toBeNull();
    expect(parseCommercialPreferenceInput('entrega')).toBeNull();

    expect(normalizePreferenceStorage('  entrega   en tienda ')).toBe('entrega en tienda');
    expect(normalizeCommercialText('  Entrega   EN  Tienda ')).toBe('entrega en tienda');
  });
});

describe('BL-A06 - guardas de confirmación de acciones comerciales', () => {
  const base = {
    priceInformationAllowed: true,
    discountAllowed: false,
    allowedPrices: [
      { offerName: 'Plan Básico', currency: 'PEN', amount: 49 },
    ],
    internalValues: [],
  };

  it('bloquea confirmaciones de selección o preferencia sin acción aplicada', () => {
    for (const text of [
      'Selección registrada.',
      'He registrado tu selección.',
      'I have recorded your selection.',
      'Preferencia registrada.',
      'He registrado tu preferencia.',
      'I have recorded your preference.',
    ]) {
      expect(guardCandidateResponse(text, base)).toEqual({
        ok: false,
        reasonCode: 'guard_unconfirmed_action',
      });
      expect(
        guardCandidateResponse(text, {
          ...base,
          commercialActionState: { selectionApplied: false, preferenceApplied: false },
        }),
      ).toEqual({ ok: false, reasonCode: 'guard_unconfirmed_action' });
    }
    expect(
      guardCandidateResponse('He registrado tu selección.', {
        ...base,
        commercialActionState: { selectionApplied: false, preferenceApplied: true },
      }),
    ).toEqual({ ok: false, reasonCode: 'guard_unconfirmed_action' });
    expect(
      guardCandidateResponse('He registrado tu preferencia.', {
        ...base,
        commercialActionState: { selectionApplied: true, preferenceApplied: false },
      }),
    ).toEqual({ ok: false, reasonCode: 'guard_unconfirmed_action' });
  });

  it('permite confirmar solo acciones respaldadas y mantiene bloqueados otros efectos ficticios', () => {
    expect(
      guardCandidateResponse('He registrado tu selección.', {
        ...base,
        commercialActionState: { selectionApplied: true, preferenceApplied: false },
      }),
    ).toEqual({ ok: true });
    expect(
      guardCandidateResponse('He registrado tu preferencia.', {
        ...base,
        commercialActionState: { selectionApplied: false, preferenceApplied: true },
      }),
    ).toEqual({ ok: true });
    expect(
      guardCandidateResponse('No pude actualizar esa selección.', {
        ...base,
        commercialActionState: { selectionApplied: false, preferenceApplied: false },
      }),
    ).toEqual({ ok: true });
    expect(
      guardCandidateResponse('No pude registrar esa preferencia.', {
        ...base,
        commercialActionState: { selectionApplied: false, preferenceApplied: false },
      }),
    ).toEqual({ ok: true });
    expect(
      guardCandidateResponse('Tu compra confirmada está lista.', {
        ...base,
        commercialActionState: { selectionApplied: true, preferenceApplied: true },
      }),
    ).toEqual({ ok: false, reasonCode: 'guard_unconfirmed_action' });
  });
});
