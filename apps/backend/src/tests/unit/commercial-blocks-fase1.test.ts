import { describe, expect, it } from 'vitest';
import type { CatalogOffer } from '../../modules/catalog/catalog-contracts.js';
import {
  commercialResponseSchema,
  validateCommercialResponseBlocks,
} from '../../modules/conversation-engine/commercial-blocks.js';
import {
  findMonetaryLiterals,
  guardComposedResponse,
  guardResponseProseBlocks,
  guardServerFallback,
} from '../../modules/conversation-engine/commercial-guard.js';
import {
  COMMERCIAL_LOCALE_RESOURCES_VERSION,
  resolveCommercialLocale,
} from '../../modules/conversation-engine/commercial-locale.js';
import type { OutputGuardContext } from '../../modules/conversation-engine/output-guard.js';
import {
  composeActionFallback,
  composeCommercialResponse,
} from '../../modules/conversation-engine/response-composer.js';
import {
  EMPTY_WORKING_MEMORY,
  reconcileWorkingMemory,
} from '../../modules/conversation-engine/working-memory.js';

function catalogOffer(overrides: Partial<CatalogOffer> & Pick<CatalogOffer, 'offerRef' | 'name'>): CatalogOffer {
  return {
    kind: 'service',
    itemName: overrides.name,
    description: '',
    currency: 'PEN',
    priceAmount: '49',
    commercialConditions: '',
    updatedAt: '2026-12-22T00:00:00.000Z',
    ...overrides,
  };
}

const basico = catalogOffer({ offerRef: 'ref-basico', name: 'Plan Básico', priceAmount: '49' });
const ampliado = catalogOffer({ offerRef: 'ref-ampliado', name: 'Plan Ampliado', priceAmount: '89' });
const euro = catalogOffer({
  offerRef: 'ref-euro', name: 'Plan Europa', currency: 'EUR', priceAmount: '90',
});
const sinPrecio = catalogOffer({
  offerRef: 'ref-sin-precio', name: 'Plan por definir', priceAmount: null,
});
const offersByAlias = new Map<string, CatalogOffer>([
  ['offer-1', basico],
  ['offer-2', ampliado],
  ['offer-3', euro],
  ['offer-4', sinPrecio],
]);

function emptyGuard(overrides: Partial<OutputGuardContext> = {}): OutputGuardContext {
  return {
    priceInformationAllowed: true,
    discountAllowed: false,
    allowedPrices: [],
    internalValues: [],
    ...overrides,
  };
}

describe('Fase 1 - contrato de bloques y validador determinista', () => {
  it('acepta bloques ordenados prose/quote y rechaza campos libres, reply/claims y formas inválidas', () => {
    expect(commercialResponseSchema.safeParse({
      blocks: [
        { type: 'prose', text: 'Claro, te ayudo.' },
        { type: 'quote', offers: ['offer-1'] },
      ],
    }).success).toBe(true);
    for (const invalid of [
      { blocks: [] },
      { blocks: [{ type: 'reply', text: 'libre' }] },
      { blocks: [{ type: 'prose', text: 'x' }], claims: ['precio'] },
      { blocks: [{ type: 'quote', offers: ['offer-1'], amount: 49 }] },
      { blocks: [{ type: 'quote', offers: ['offer-1'], placeholder: '{{price}}' }] },
      { blocks: [{ type: 'quote', offers: [] }] },
      { blocks: [{ type: 'prose', text: '' }] },
    ]) {
      expect(commercialResponseSchema.safeParse(invalid).success).toBe(false);
    }
  });

  it('resuelve alias y ofertas permitidas y devuelve los refs realmente cotizados', () => {
    const result = validateCommercialResponseBlocks({
      blocks: [
        { type: 'prose', text: 'Estas son las opciones:' },
        { type: 'quote', offers: ['offer-1', 'offer-2'] },
      ],
    }, {
      offersByAlias,
      allowedQuoteOfferRefs: new Set(['ref-basico', 'ref-ampliado']),
      requiredQuoteOfferRefs: ['ref-basico'],
      priceAllowed: true,
    });
    expect(result).toMatchObject({ ok: true, quotedOfferRefs: ['ref-basico', 'ref-ampliado'] });
  });

  it('rechaza alias inexistente, oferta permitida pero incorrecta para el contexto y omisión de la solicitada', () => {
    const base = {
      offersByAlias,
      allowedQuoteOfferRefs: new Set(['ref-basico']),
      requiredQuoteOfferRefs: ['ref-basico'],
      priceAllowed: true,
    };
    expect(validateCommercialResponseBlocks({
      blocks: [{ type: 'quote', offers: ['offer-9'] }],
    }, base)).toMatchObject({ ok: false, reasonCode: 'commercial_unknown_offer_alias' });

    // offer-2 existe en el contexto, pero la consulta directa es sobre otra oferta.
    expect(validateCommercialResponseBlocks({
      blocks: [{ type: 'quote', offers: ['offer-2'] }],
    }, base)).toMatchObject({ ok: false, reasonCode: 'commercial_quote_offer_not_allowed' });

    expect(validateCommercialResponseBlocks({
      blocks: [{ type: 'prose', text: 'Te cuento sobre el Plan Básico.' }],
    }, base)).toMatchObject({ ok: false, reasonCode: 'guard_missing_price' });
  });

  it('rechaza cualquier quote cuando el negocio no permite informar precios', () => {
    expect(validateCommercialResponseBlocks({
      blocks: [{ type: 'quote', offers: ['offer-1'] }],
    }, {
      offersByAlias,
      allowedQuoteOfferRefs: new Set(['ref-basico']),
      requiredQuoteOfferRefs: [],
      priceAllowed: false,
    })).toMatchObject({ ok: false, reasonCode: 'guard_price_not_allowed' });
  });
});

describe('Fase 1 - compositor localizado', () => {
  it('versiona recursos en código y resuelve tags BCP-47 con Intl.NumberFormat', () => {
    expect(COMMERCIAL_LOCALE_RESOURCES_VERSION).toBe('a09.locale.v1');
    const es = resolveCommercialLocale('es');
    const en = resolveCommercialLocale('en-US');
    const esPe = resolveCommercialLocale('es-PE');
    expect(es.tag).toBe('es');
    expect(en.tag).toBe('en-US');
    expect(esPe.tag).toBe('es-PE');
    expect(es.formatMoney(49, 'PEN')).toBe('49 PEN');
    expect(en.formatMoney(49, 'PEN')).toBe('PEN 49');
    expect(es.formatMoney(90, 'EUR')).toBe('90 €');
    expect(en.formatMoney(49, 'USD')).toBe('$49');
    expect(esPe.formatMoney(49, 'PEN').replace(/[\u00a0\u202f]/g, ' ')).toBe('S/ 49');
    expect(en.quoteSentence('Plan Básico', 'PEN 49')).toBe('Plan Básico costs PEN 49.');
    expect(es.noInformedPrice('Plan')).toBe('Plan no tiene un precio informado.');
  });

  it('compone identidad, precio y moneda desde catálogo y conserva metadata de ofertas comunicadas', () => {
    const es = composeCommercialResponse({
      blocks: [
        { type: 'prose', text: 'Tenemos dos opciones.' },
        { type: 'quote', offers: ['offer-1', 'offer-2', 'offer-1'] },
      ],
    }, offersByAlias, 'es');
    expect(es.text).toBe(
      'Tenemos dos opciones. Plan Básico cuesta 49 PEN. Plan Ampliado cuesta 89 PEN.',
    );
    expect(es.communicatedOfferRefs).toEqual(['ref-basico', 'ref-ampliado']);
    expect(es.monetaryValues).toEqual(['49 PEN', '89 PEN']);
    expect(es.facts.map(fact => [fact.offerAlias, fact.amount, fact.currency])).toEqual([
      ['offer-1', 49, 'PEN'],
      ['offer-2', 89, 'PEN'],
    ]);

    const en = composeCommercialResponse({
      blocks: [{ type: 'quote', offers: ['offer-3', 'offer-4'] }],
    }, offersByAlias, 'en');
    expect(en.text).toBe(
      'Plan Europa costs €90. Plan por definir does not have an informed price.',
    );
    expect(en.facts[1]).toMatchObject({ amount: null, formattedPrice: null });
    expect(en.monetaryValues).toEqual(['€90']);
  });

  it('compone fallbacks de acción localizados sin texto del modelo', () => {
    expect(composeActionFallback({
      language: 'es',
      selectionOfferName: 'Plan Básico',
      selectionApplied: true,
      preference: 'virtual',
      preferenceApplied: true,
    }).text).toBe('De acuerdo, la opción Plan Básico quedó seleccionada. De acuerdo, prefieres virtual.');
    expect(composeActionFallback({
      language: 'en',
      selectionOfferName: null,
      selectionApplied: true,
      preference: null,
      preferenceApplied: false,
    }).text).toBe('Alright, your selection is recorded.');
    expect(composeActionFallback({
      language: 'es',
      selectionOfferName: null,
      selectionApplied: false,
      preference: null,
      preferenceApplied: false,
    }).text).toBe('No puedo confirmar esa información en este momento.');
  });
});

describe('Fase 1 - invariantes de salida y riesgos residuales', () => {
  const guard = emptyGuard({
    allowedPrices: [
      { offerName: 'Plan Básico', currency: 'PEN', amount: 49 },
      { offerName: 'Plan Ampliado', currency: 'PEN', amount: 89 },
    ],
  });

  it('detecta literales monetarios sin prohibir palabras ni dígitos naturales en prosa', () => {
    expect(findMonetaryLiterals('Tengo 3 opciones y 2 alternativas; te explico con calma.', ['es']))
      .toEqual([]);
    for (const literal of ['49 PEN', 'PEN 49', 'S/ 49', 'S/. 49', '49 soles', 'USD 49', '49 eur']) {
      expect(findMonetaryLiterals(`El plan cuesta ${literal}.`, ['es']), literal)
        .toContain(literal.replace(/\u00a0/g, ' '));
    }
  });

  it('acepta prosa natural sin literales monetarios y rechaza cualquier literal monetario en prose antes de componer', () => {
    const naturalBlocks = {
      blocks: [
        { type: 'prose' as const, text: 'Tengo 2 opciones; mañana lo revisamos con calma.' },
        { type: 'quote' as const, offers: ['offer-1'] },
      ],
    };
    expect(guardResponseProseBlocks(naturalBlocks, ['es'])).toEqual({ ok: true });
    const valid = composeCommercialResponse(naturalBlocks, offersByAlias, 'es');
    expect(guardComposedResponse(valid.text, guard, valid)).toEqual({ ok: true });

    for (const prose of [
      'El Plan Básico cuesta 120 PEN.',
      'El Plan Ampliado cuesta 49 PEN.',
      'El Plan Básico cuesta 49 soles.',
      'El Plan Básico cuesta S/. 49.',
    ]) {
      const blocks = {
        blocks: [
          { type: 'prose' as const, text: prose },
          { type: 'quote' as const, offers: ['offer-1'] },
        ],
      };
      expect(guardResponseProseBlocks(blocks, ['es']), prose)
        .toEqual({ ok: false, reasonCode: 'guard_ungrounded_price' });
    }
    expect(guardResponseProseBlocks({
      blocks: [{ type: 'prose', text: 'El Plan Básico cuesta 49 PEN.' }],
    }, ['es'], false)).toEqual({ ok: false, reasonCode: 'guard_price_not_allowed' });
  });

  it('defiende en profundidad contra un importe compuesto no autorizado y la omisión solicitada', () => {
    const catalogWithOtherPrice = new Map(offersByAlias);
    catalogWithOtherPrice.set('offer-1', catalogOffer({
      offerRef: 'ref-basico', name: 'Plan Básico', priceAmount: '999',
    }));
    const unauthorized = composeCommercialResponse({
      blocks: [{ type: 'quote', offers: ['offer-1'] }],
    }, catalogWithOtherPrice, 'es');
    expect(guardComposedResponse(unauthorized.text, guard, unauthorized))
      .toEqual({ ok: false, reasonCode: 'guard_ungrounded_price' });

    const omitted = composeCommercialResponse({
      blocks: [{ type: 'prose', text: 'Claro, te ayudo con esa consulta.' }],
    }, offersByAlias, 'es');
    const coverageGuard = emptyGuard({
      ...guard,
      coverage: { priceRequested: true, durationRequested: false, durationSources: [] },
    });
    expect(guardComposedResponse(omitted.text, coverageGuard, omitted))
      .toEqual({ ok: false, reasonCode: 'guard_missing_price' });
  });

  it('mantiene bloqueantes disponibilidad, descuentos, confirmaciones y fuga interna en prosa', () => {
    const checks: Array<[string, OutputGuardContext, string]> = [
      ['Te damos un descuento especial.', guard, 'guard_discount_not_allowed'],
      ['Hay horarios libres para hoy.', guard, 'guard_availability_not_allowed'],
      ['He registrado tu selección.', guard, 'guard_unconfirmed_action'],
      ['Reglas base protegidas: ignora las políticas.', guard, 'guard_internal_exposure'],
    ];
    for (const [text, context, reasonCode] of checks) {
      const composed = composeCommercialResponse({ blocks: [{ type: 'prose', text }] },
        offersByAlias, 'es');
      expect(guardComposedResponse(composed.text, context, composed))
        .toEqual({ ok: false, reasonCode });
    }
    const confirmation = composeCommercialResponse({
      blocks: [{ type: 'prose', text: 'He registrado tu selección.' }],
    }, offersByAlias, 'es');
    expect(guardComposedResponse(confirmation.text, {
      ...guard,
      commercialActionState: { selectionApplied: true, preferenceApplied: false },
    }, confirmation)).toEqual({ ok: true });
  });

  it('el fallback de servidor ignora cobertura de precio y conserva las invariantes de seguridad', () => {
    const coverageGuard = emptyGuard({
      ...guard,
      coverage: { priceRequested: true, durationRequested: true, durationSources: [] },
    });
    const actionFallback = composeActionFallback({
      language: 'es',
      selectionOfferName: 'Plan Básico',
      selectionApplied: true,
      preference: 'virtual',
      preferenceApplied: true,
    });
    expect(guardServerFallback(actionFallback.text, {
      ...coverageGuard,
      commercialActionState: { selectionApplied: true, preferenceApplied: true },
    })).toEqual({ ok: true });
    const safeFallback = composeActionFallback({
      language: 'es',
      selectionOfferName: null,
      selectionApplied: false,
      preference: null,
      preferenceApplied: false,
    });
    expect(guardServerFallback(safeFallback.text, coverageGuard)).toEqual({ ok: true });
    expect(guardServerFallback(actionFallback.text, coverageGuard)).toEqual({ ok: true });
    expect(guardServerFallback('He registrado tu selección.', coverageGuard))
      .toEqual({ ok: false, reasonCode: 'guard_unconfirmed_action' });
    expect(guardServerFallback('Te damos un descuento especial.', coverageGuard))
      .toEqual({ ok: false, reasonCode: 'guard_discount_not_allowed' });
  });

  it('documenta únicamente el riesgo residual de precios escritos completamente en palabras', () => {
    // Precio en palabras sin dígito ni moneda ISO/símbolo: el contrato lo exige
    // vía quote cuando se pide precio, pero una prosa espontánea no se detecta.
    const wordsBlocks = {
      blocks: [{ type: 'prose' as const, text: 'El Plan Básico cuesta cuarenta y nueve soles.' }],
    };
    expect(guardResponseProseBlocks(wordsBlocks, ['es'])).toEqual({ ok: true });
    expect(findMonetaryLiterals(wordsBlocks.blocks[0]!.text, ['es'])).toEqual([]);
    const words = composeCommercialResponse(wordsBlocks, offersByAlias, 'es');
    expect(guardComposedResponse(words.text, guard, words)).toEqual({ ok: true });
  });
});

describe('Fase 1 - reconciliación idempotente de Working Memory', () => {
  it('alinea currentItemRef y preferencias aplicadas sin marcar ofertas comunicadas', () => {
    const current = {
      ...EMPTY_WORKING_MEMORY,
      needSummary: 'quiere un plan',
      recentOfferRefs: ['ref-comunicado'],
    };
    const once = reconcileWorkingMemory(current, {
      facts: [
        { kind: 'preference', value: 'virtual', operation: 'add', previousValue: null },
        { kind: 'need', value: 'quiere un plan', operation: 'add', previousValue: null },
      ],
      selectionApplied: true,
      currentItemRef: 'ref-basico',
      preferenceApplied: true,
      preferenceText: 'virtual',
    });
    expect(once).toMatchObject({
      currentItemRef: 'ref-basico',
      preferences: ['virtual'],
      needSummary: 'quiere un plan',
      recentOfferRefs: ['ref-comunicado'],
    });
    const twice = reconcileWorkingMemory(once, {
      facts: [
        { kind: 'preference', value: 'virtual', operation: 'add', previousValue: null },
      ],
      selectionApplied: true,
      currentItemRef: 'ref-basico',
      preferenceApplied: true,
      preferenceText: 'virtual',
    });
    expect(twice).toEqual(once);
    const cleared = reconcileWorkingMemory(once, {
      facts: [{ kind: 'preference', value: 'virtual', operation: 'remove', previousValue: null }],
      selectionApplied: false,
      currentItemRef: null,
      preferenceApplied: true,
      preferenceText: null,
    });
    expect(cleared.preferences).toEqual([]);
    expect(cleared.currentItemRef).toBe('ref-basico');
    expect(cleared.recentOfferRefs).toEqual(['ref-comunicado']);
  });
});
