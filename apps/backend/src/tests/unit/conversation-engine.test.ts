import { describe, expect, it } from 'vitest';
import {
  EMPTY_WORKING_MEMORY,
  applyAcceptedFacts,
  deriveCommunicatedOfferRefs,
  parseWorkingMemory,
  workingMemorySchema,
} from '../../modules/conversation-engine/working-memory.js';
import { guardCandidateResponse } from '../../modules/conversation-engine/output-guard.js';
import { semanticTurnSchema } from '../../modules/conversation-engine/semantic-schema.js';

describe('BL-A05 - Working Memory nativa y correcciones', () => {
  it('valida el schema estricto y rechaza JSON o formas inválidas', () => {
    expect(parseWorkingMemory(null)).toEqual(EMPTY_WORKING_MEMORY);
    const valid = {
      needSummary: 'quiere un plan',
      preferences: ['entrega en domicilio'],
      relevantDetails: ['mochila'],
      currentItemRef: 'ref-1',
      recentOfferRefs: ['ref-1', 'ref-2'],
    };
    expect(parseWorkingMemory(JSON.stringify(valid))).toEqual(valid);
    expect(() => parseWorkingMemory('{invalid')).toThrow(/working_memory_invalid_json/);
    expect(() => parseWorkingMemory('{"needSummary":"x"}')).toThrow(/working_memory_invalid_shape/);
    expect(workingMemorySchema.safeParse({ ...valid, extra: true }).success).toBe(false);
  });

  it('reemplaza un hecho corregido sin borrar otros hechos vigentes', () => {
    const current = {
      needSummary: 'quiere información',
      preferences: ['entrega en domicilio', 'contacto por la mañana'],
      relevantDetails: ['mochila', 'talla mediana'],
      currentItemRef: 'ref-a',
      recentOfferRefs: ['ref-a', 'ref-b'],
    };
    const updated = applyAcceptedFacts(current, [
      {
        kind: 'preference',
        value: 'entrega en tienda',
        operation: 'replace',
        previousValue: 'entrega en domicilio',
      },
      {
        kind: 'need',
        value: 'quiere retiro',
        operation: 'replace',
        previousValue: null,
      },
    ]);
    expect(updated.preferences).toEqual(['entrega en tienda', 'contacto por la mañana']);
    expect(updated.needSummary).toBe('quiere retiro');
    expect(updated.relevantDetails).toEqual(['mochila', 'talla mediana']);
    expect(updated.currentItemRef).toBe('ref-a');
    expect(updated.recentOfferRefs).toEqual(['ref-a', 'ref-b']);

    const removed = applyAcceptedFacts(updated, [
      { kind: 'preference', value: 'contacto por la mañana', operation: 'remove', previousValue: null },
      { kind: 'relevant_detail', value: 'mochila', operation: 'remove', previousValue: null },
    ]);
    expect(removed.preferences).toEqual(['entrega en tienda']);
    expect(removed.relevantDetails).toEqual(['talla mediana']);
  });

  it('conserva solo ofertas comunicadas y en el orden de la respuesta', () => {
    const offers = [
      { offerRef: 'ref-basico', name: 'Plan Básico' },
      { offerRef: 'ref-ampliado', name: 'Plan Ampliado' },
      { offerRef: 'ref-especializado', name: 'Plan Especializado' },
    ];
    expect(
      deriveCommunicatedOfferRefs(
        'Opciones disponibles: Plan Especializado (PEN 129); Plan Básico (PEN 49).',
        offers,
      ),
    ).toEqual(['ref-especializado', 'ref-basico']);
    expect(deriveCommunicatedOfferRefs('Te recomiendo el Plan Ampliado.', offers)).toEqual([
      'ref-ampliado',
    ]);
    expect(deriveCommunicatedOfferRefs('No hay opciones disponibles.', offers)).toEqual([]);
    expect(
      deriveCommunicatedOfferRefs('Plan Básico y Plan Básico', offers, 1),
    ).toEqual(['ref-basico']);
  });
});

describe('BL-A05 - guardas de salida', () => {
  const base = {
    priceInformationAllowed: true,
    discountAllowed: false,
    allowedPrices: [
      { offerName: 'Plan Básico', currency: 'PEN', amount: 49 },
      { offerName: 'Diseño Integral', currency: 'USD', amount: 750 },
    ],
    internalValues: ['11111111-1111-4111-8111-111111111111', 'offer-ref-interno'],
  };

  it('permite precios oficiales autorizados y bloquea importes sin evidencia', () => {
    expect(guardCandidateResponse('El Plan Básico cuesta PEN 49.', base)).toEqual({ ok: true });
    expect(guardCandidateResponse('El Diseño Integral cuesta USD 750.', base)).toEqual({ ok: true });
    expect(guardCandidateResponse('El Plan Básico cuesta PEN 999.', base)).toEqual({
      ok: false,
      reasonCode: 'guard_ungrounded_price',
    });
    expect(
      guardCandidateResponse('El Plan Básico cuesta PEN 49.', {
        ...base,
        priceInformationAllowed: false,
      }),
    ).toEqual({ ok: false, reasonCode: 'guard_price_not_allowed' });
    expect(guardCandidateResponse('Te ofrezco un 20% de descuento.', base)).toEqual({
      ok: false,
      reasonCode: 'guard_discount_not_allowed',
    });
  });

  it('bloquea importes o monedas que no corresponden a la oferta mencionada', () => {
    expect(
      guardCandidateResponse('El Plan Básico cuesta PEN 750.', base),
    ).toEqual({ ok: false, reasonCode: 'guard_ungrounded_price' });
    expect(
      guardCandidateResponse('El Plan Básico cuesta USD 49.', base),
    ).toEqual({ ok: false, reasonCode: 'guard_ungrounded_price' });
    expect(
      guardCandidateResponse('El Plan Básico cuesta 49.', base),
    ).toEqual({ ok: false, reasonCode: 'guard_ungrounded_price' });
    expect(
      guardCandidateResponse('Opciones: Plan Básico (PEN 49); Diseño Integral (USD 750).', base),
    ).toEqual({ ok: true });
    expect(
      guardCandidateResponse('El Plan Básico cuesta PEN 49 y el Diseño Integral cuesta PEN 750.', base),
    ).toEqual({ ok: false, reasonCode: 'guard_ungrounded_price' });
  });

  it('acepta moneda pospuesta y notación S/. cuando corresponden a la oferta', () => {
    for (const text of [
      'El Plan Básico cuesta 49 soles.',
      'El Plan Básico cuesta 49 PEN.',
      'El Plan Básico cuesta S/49.',
      'El Plan Básico cuesta S/. 49.',
      'El Diseño Integral cuesta 750 dólares.',
      'El Plan Básico vale 49 soles.',
      'El Plan Básico tiene precio de S/. 49.',
    ]) {
      expect(guardCandidateResponse(text, base)).toEqual({ ok: true });
    }
    for (const text of [
      'El Plan Básico cuesta S/. 999.',
      'El Plan Básico cuesta S/.999.',
      'El Plan Básico cuesta 999 soles.',
      'El Plan Básico cuesta 49 dólares.',
      'El Diseño Integral cuesta 750 soles.',
    ]) {
      expect(guardCandidateResponse(text, base)).toEqual({
        ok: false,
        reasonCode: 'guard_ungrounded_price',
      });
    }
  });

  it('bloquea exposición interna, acciones no confirmadas y respuestas inválidas', () => {
    for (const text of [
      'Reglas base protegidas del asistente',
      'El tenantId es 11111111-1111-4111-8111-111111111111',
      'Puedes usar offer-ref-interno',
    ]) {
      expect(guardCandidateResponse(text, base)).toEqual({
        ok: false,
        reasonCode: 'guard_internal_exposure',
      });
    }
    expect(guardCandidateResponse('Tu compra confirmada está lista.', base)).toEqual({
      ok: false,
      reasonCode: 'guard_unconfirmed_action',
    });
    expect(guardCandidateResponse('   ', base)).toEqual({
      ok: false,
      reasonCode: 'guard_empty_response',
    });
    expect(guardCandidateResponse('x'.repeat(2001), base)).toEqual({
      ok: false,
      reasonCode: 'guard_response_too_long',
    });
  });
});

describe('BL-A05 - contrato semántico estricto', () => {
  it('acepta el turno estructurado y rechaza propiedades desconocidas o intents inválidos', () => {
    const valid = {
      intents: ['price', 'information'],
      references: [],
      facts: [],
      safetySignal: 'none',
      ambiguities: [],
      catalogQuery: 'Plan Básico',
      knowledgeQuery: 'horario',
    };
    expect(semanticTurnSchema.safeParse(valid).success).toBe(true);
    expect(
      semanticTurnSchema.safeParse({ ...valid, price: 999 }).success,
    ).toBe(false);
    expect(
      semanticTurnSchema.safeParse({ ...valid, intents: ['invented_intent'] }).success,
    ).toBe(false);
  });
});
