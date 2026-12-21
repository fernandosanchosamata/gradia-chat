import { describe, expect, it } from 'vitest';
import { Agent } from '@mastra/core/agent';
import { MastraLanguageModelV2Mock } from '@mastra/core/test-utils/llm-mock';
import {
  PROTECTED_ASSISTANT_INSTRUCTIONS,
  PROTECTED_ASSISTANT_PROMPT_VERSION,
  buildAssistantInstructions,
} from '../../modules/assistant-config/assistant-instructions.js';
import type { AssistantProfile } from '../../modules/assistant-config/assistant-repository.js';
import {
  buildCommercialMessages,
  buildSemanticMessages,
  extractCurrentMessageFromPrompt,
  extractTurnContextFromPrompt,
  TURN_DATA_AUTHORITY,
  toCommercialOfferContext,
  type CommercialModelContext,
  type SemanticModelContext,
} from '../../modules/conversation-engine/agent-context.js';
import {
  guardCandidateResponse,
  type OutputGuardContext,
} from '../../modules/conversation-engine/output-guard.js';

const baseProfile: AssistantProfile = {
  id: 'a1111111-1111-4111-8111-111111111111',
  tenantId: '11111111-1111-4111-8111-111111111111',
  name: 'Asistente A',
  language: 'es',
  businessName: 'ORG_A',
  businessDescription: 'Descripción A',
  businessActivity: 'Actividad A',
  businessGoal: 'Objetivo A',
  tone: 'cercano',
  formality: 'neutral',
  responseLength: 'breve',
  useEmojis: false,
  customInstructions: 'STYLE_A',
  enabled: true,
  configRevision: '1',
  activationEpoch: '0',
  canQueryCatalog: true,
  canQueryKnowledge: false,
  canRecordPreferences: false,
  canRecommend: true,
  allowPriceInformation: true,
  allowAuthorizedDiscount: false,
  allowKnownAvailability: false,
  handoffOnPurchaseIntent: false,
  handoffOnUnauthorizedDiscount: false,
  handoffOnUnknownInformation: false,
  createdAt: '2026-12-17T00:00:00.000Z',
  updatedAt: '2026-12-17T00:00:00.000Z',
};

function guardContext(overrides: Partial<OutputGuardContext> = {}): OutputGuardContext {
  return {
    priceInformationAllowed: true,
    discountAllowed: false,
    allowedPrices: [],
    internalValues: [],
    ...overrides,
  };
}

describe('A09 · regresiones de salida por negocio', () => {
  const pen = guardContext({
    allowedPrices: [{ offerName: 'Consulta', currency: 'PEN', amount: 90 }],
  });
  const inquiry = {
    ...pen,
    coverage: {priceRequested: true, durationRequested: true, durationSources: ['Consulta de 50 minutos.']},
  };
  it.each([
    ['La consulta cuesta 90 PEN.', 'guard_missing_duration'],
    ['La consulta dura 50 minutos.', 'guard_missing_price'],
    ['La consulta cuesta 90 PEN y dura 75 minutos.', 'guard_ungrounded_duration'],
    ['La consulta cuesta 120 PEN.', 'guard_ungrounded_price'],
  ])('comprueba ambas preguntas: %s', (text, reasonCode) => {
    expect(guardCandidateResponse(text, inquiry)).toEqual({ok:false, reasonCode});
  });
  it('acepta ambos hechos y evita inventar una duración sin respaldo o con conflicto', () => {
    const answer = 'La consulta cuesta 90 PEN y dura 50 minutos.';
    expect(guardCandidateResponse(answer, inquiry)).toEqual({ok:true});
    for (const durationSources of [[], ['50 minutes', '75 minutes']]) {
      const ctx = {...inquiry, coverage: {...inquiry.coverage, durationSources}};
      expect(guardCandidateResponse(answer, ctx)).toEqual({ok:false, reasonCode:'guard_ungrounded_duration'});
      expect(guardCandidateResponse('Consulta: 90 PEN. No puedo confirmar la duración.', ctx).ok).toBe(true);
    }
  });
  it.each(['90 eur', '999 €', '€999', '90 mXn', 'GBP 90', '£90', '90 **eur**'])(
    'rechaza %s con y sin permiso de precios', amount => {
      for (const priceInformationAllowed of [true, false]) {
        expect(guardCandidateResponse('Consulta: ' + amount, { ...pen, priceInformationAllowed }))
          .toEqual({ok: false, reasonCode: priceInformationAllowed ? 'guard_ungrounded_price' : 'guard_price_not_allowed'});
      }
    });
  it.each(['€90', '90 €', '90 eur', 'EUR 90'])('valida %s con la oferta EUR', amount => {
    const eur = guardContext({ allowedPrices: [{offerName:'Consulta', currency:'EUR', amount:90}] });
    expect(guardCandidateResponse('Consulta: ' + amount, eur).ok).toBe(true);
    expect(guardCandidateResponse('Consulta: ' + amount.replace('90','99'), eur).ok).toBe(false);
  });
  it.each(['Te damos un descuento especial.', 'Te ofrecemos una rebaja.', 'We offer a discount.',
    'No hay cupos, pero te damos un descuento.', 'Hay horarios libres para hoy.',
    'We have slots available today.', 'No hay descuento pero hay horarios libres.'])(
    'bloquea afirmación sin respaldo: %s', text => expect(guardCandidateResponse(text, pen).ok).toBe(false));
  it.each(['No podemos ofrecerte un descuento.', 'No hay horarios libres.', '¿Hay horarios libres?',
    '¿Quieres consultar si hay cupos?', 'We cannot offer a discount.', 'Son 50 minutos.', 'For 50 minutes.'])(
    'permite: %s', text => expect(guardCandidateResponse(text, pen).ok).toBe(true));
});

function semanticContext(profile: AssistantProfile): SemanticModelContext {
  return {
    language: profile.language,
    workingMemory: { needSummary: null, preferences: [], relevantDetails: [] },
    recentOfferAliases: [],
    recentHistory: [],
  };
}

function commercialContext(profile: AssistantProfile): CommercialModelContext {
  const instructions = buildAssistantInstructions(profile);
  return {
    language: profile.language,
    workingMemory: { needSummary: null, preferences: [], relevantDetails: [] },
    profilePrompt: instructions.profilePrompt,
    customInstructionsPrompt: instructions.customInstructionsPrompt,
    structuredControlsPrompt: instructions.structuredControlsPrompt,
    accepted: {
      intents: ['price'],
      references: [],
      facts: [],
      safetySignal: 'none',
      ambiguities: [],
      catalogQuery: 'x',
      knowledgeQuery: null,
    },
    offers: [],
    knowledgeHits: [],
    knowledgeStatus: 'not_found',
    catalogStatus: 'ok',
    commercialActions: [],
    policySnapshot: instructions.policySnapshot,
  };
}

describe('Fase 1 · autoridad del contexto y base protegida', () => {
  it('elimina ejemplos particulares de Senses y separa el system prompt de los datos del negocio', () => {
    const instructions = buildAssistantInstructions(baseProfile);
    expect(PROTECTED_ASSISTANT_PROMPT_VERSION).toBe('a09.v14');
    expect(instructions.basePrompt).not.toContain('orientación vocacional');
    expect(instructions.basePrompt).not.toContain('"PEN"');
    expect(instructions.basePrompt).not.toContain('"soles"');
    expect(instructions.systemPrompt).toBe(PROTECTED_ASSISTANT_INSTRUCTIONS);
    expect(instructions.systemPrompt).not.toContain('ORG_A');
    expect(instructions.systemPrompt).not.toContain('STYLE_A');
  });

  it('transporta perfil y datos en un bloque de menor autoridad y deja el inbound una sola vez', async () => {
    const alpha = buildAssistantInstructions(baseProfile);
    const betaProfile: AssistantProfile = {
      ...baseProfile,
      id: 'a2222222-2222-4222-8222-222222222222',
      tenantId: '22222222-2222-4222-8222-222222222222',
      name: 'Asistente B',
      businessName: 'ORG_B',
      businessDescription: 'Descripción B',
      businessActivity: 'Actividad B',
      businessGoal: 'Objetivo B',
      customInstructions: 'STYLE_B',
      language: 'en',
    };
    let captured: unknown[] = [];
    const model = new MastraLanguageModelV2Mock({
      provider: 'phase-one-test',
      modelId: 'boundary',
      doGenerate: async ({ prompt }) => {
        captured = prompt;
        return {
          content: [{ type: 'text' as const, text: 'ok' }],
          finishReason: 'stop' as const,
          usage: { inputTokens: 1, outputTokens: 1, totalTokens: 2 },
          warnings: [],
        };
      },
    });
    const commercialMessages = buildCommercialMessages(
      commercialContext(baseProfile),
      [],
      'MSG_CURRENT',
    );
    const agent = new Agent({
      id: 'phase-one-commercial',
      name: 'phase-one-commercial',
      instructions: `${alpha.systemPrompt}\n\n${TURN_DATA_AUTHORITY}`,
      model: model as never,
    });
    await agent.generate(commercialMessages, { maxSteps: 1 });

    const systemText = JSON.stringify(captured.filter((m: any) => m.role === 'system'));
    const entire = JSON.stringify(captured);
    expect(systemText).not.toContain('ORG_A');
    expect(systemText).not.toContain('STYLE_A');
    expect(systemText).not.toContain('MSG_CURRENT');
    expect(entire).not.toContain('ORG_B');
    expect(entire).not.toContain('STYLE_B');
    expect(entire.split('MSG_CURRENT').length - 1).toBe(1);
    expect(extractTurnContextFromPrompt(captured)).toMatchObject({ language: 'es' });
    expect(extractCurrentMessageFromPrompt(captured)).toBe('MSG_CURRENT');
    expect(JSON.stringify(extractTurnContextFromPrompt(captured))).not.toContain('offerRef');
    expect(buildSemanticMessages(semanticContext(baseProfile), 'MSG_CURRENT')).toHaveLength(2);

    let betaCaptured: unknown[] = [];
    const betaModel = new MastraLanguageModelV2Mock({
      provider: 'phase-one-test',
      modelId: 'boundary-beta',
      doGenerate: async ({ prompt }) => {
        betaCaptured = prompt;
        return {
          content: [{ type: 'text' as const, text: 'ok' }],
          finishReason: 'stop' as const,
          usage: { inputTokens: 1, outputTokens: 1, totalTokens: 2 },
          warnings: [],
        };
      },
    });
    const betaInstructions = buildAssistantInstructions(betaProfile);
    const betaAgent = new Agent({
      id: 'phase-one-commercial-beta',
      name: 'phase-one-commercial-beta',
      instructions: `${betaInstructions.systemPrompt}\n\n${TURN_DATA_AUTHORITY}`,
      model: betaModel as never,
    });
    await betaAgent.generate(
      buildCommercialMessages(commercialContext(betaProfile), [], 'MSG_BETA_CURRENT'),
      { maxSteps: 1 },
    );
    const betaSystem = JSON.stringify(betaCaptured.filter((m: any) => m.role === 'system'));
    const betaEntire = JSON.stringify(betaCaptured);
    expect(betaSystem).not.toContain('ORG_B');
    expect(betaSystem).not.toContain('STYLE_B');
    expect(betaEntire).toContain('ORG_B');
    expect(betaEntire).toContain('STYLE_B');
    expect(betaEntire).not.toContain('ORG_A');
    expect(betaEntire).not.toContain('STYLE_A');
    expect(betaEntire.split('MSG_BETA_CURRENT').length - 1).toBe(1);
    expect(extractTurnContextFromPrompt(betaCaptured)).toMatchObject({ language: 'en' });
  });

  it('el contexto comercial usa alias locales y no identificadores persistentes', () => {
    const offer = {
      offerRef: 'v:11111111-1111-4111-8111-111111111111',
      kind: 'service' as const,
      name: 'Plan Público',
      itemName: 'Plan',
      description: 'Descripción pública',
      currency: 'EUR',
      priceAmount: '500.0000',
      commercialConditions: '',
      updatedAt: '2026-12-17T00:00:00.000Z',
    };
    const projected = toCommercialOfferContext(offer, true, 'offer-1');
    expect(projected).toMatchObject({ alias: 'offer-1', name: 'Plan Público', priceAmount: '500' });
    expect(JSON.stringify(projected)).not.toContain('v:11111111');
    expect(JSON.stringify(projected)).not.toContain('offerRef');
  });
});

describe('Fase 1 · guarda de visibilidad, moneda y afirmaciones', () => {
  it('bloquea términos protegidos por tenant sin bloquear el término público de otro negocio', () => {
    expect(guardCandidateResponse('Tenemos Junior y Senior.', guardContext({
      protectedTerms: ['Junior', 'Senior'],
    }))).toEqual({ ok: false, reasonCode: 'guard_internal_exposure' });
    expect(guardCandidateResponse('No tenemos esa categoría.', guardContext({
      protectedTerms: ['Junior', 'Senior'],
    }))).toEqual({ ok: true });
    // En el negocio B los mismos términos son públicos: no se aplica un filtro global.
    expect(guardCandidateResponse('Tenemos Junior y Senior.', guardContext())).toEqual({ ok: true });
    expect(guardCandidateResponse('El modelo juniora es amplio.', guardContext({
      protectedTerms: ['Junior'],
    }))).toEqual({ ok: true });
  });

  it('valida monedas ISO del catálogo y falla cerrada ante moneda desconocida', () => {
    const eur = guardContext({
      allowedPrices: [{ offerName: 'Bicicleta', itemName: 'Bicicleta', currency: 'EUR', amount: 500 }],
    });
    expect(guardCandidateResponse('La Bicicleta cuesta 500 EUR.', eur)).toEqual({ ok: true });
    expect(guardCandidateResponse('La Bicicleta cuesta EUR 500.', eur)).toEqual({ ok: true });
    expect(guardCandidateResponse('La Bicicleta cuesta EUR 999.', eur)).toEqual({
      ok: false,
      reasonCode: 'guard_ungrounded_price',
    });
    expect(guardCandidateResponse('La Bicicleta está a 999 EUR.', eur)).toEqual({
      ok: false,
      reasonCode: 'guard_ungrounded_price',
    });
    expect(guardCandidateResponse('La Bicicleta cuesta 500 MXN.', eur)).toEqual({
      ok: false,
      reasonCode: 'guard_ungrounded_price',
    });
    expect(guardCandidateResponse('La Bicicleta cuesta 500 EUR.', {
      ...eur,
      priceInformationAllowed: false,
    })).toEqual({ ok: false, reasonCode: 'guard_price_not_allowed' });
  });

  it('bloquea promesas afirmativas de descuento y disponibilidad, permitiendo negativas', () => {
    expect(guardCandidateResponse('Puedo ofrecerte un descuento.', guardContext())).toEqual({
      ok: false,
      reasonCode: 'guard_discount_not_allowed',
    });
    expect(guardCandidateResponse('No puedo ofrecerte una rebaja.', guardContext())).toEqual({ ok: true });
    expect(guardCandidateResponse('Hay disponibilidad confirmada para hoy.', guardContext())).toEqual({
      ok: false,
      reasonCode: 'guard_availability_not_allowed',
    });
    expect(guardCandidateResponse('No hay disponibilidad confirmada para hoy.', guardContext())).toEqual({
      ok: true,
    });
    expect(guardCandidateResponse('Hay disponibilidad confirmada para hoy.', guardContext({
      availabilityEvidence: true,
    }))).toEqual({ ok: true });
  });
});
