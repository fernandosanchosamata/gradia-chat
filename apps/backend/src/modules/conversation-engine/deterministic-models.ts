import { negotiatedAmount } from './discount-response.js';
import type { CommercialResponse } from './commercial-blocks.js';
import { MastraLanguageModelV2Mock } from '@mastra/core/test-utils/llm-mock';
import type {
  CommercialModelContext,
  SemanticModelContext,
} from './agent-context.js';
import { extractCurrentMessageFromPrompt, extractTurnContextFromPrompt } from './agent-context.js';
import { isStandalonePriceObjection, type Intent, type RawSemanticTurn } from './semantic-schema.js';

function normalize(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

function buildMockResult(text: string) {
  return {
    content: [{ type: 'text' as const, text }],
    finishReason: 'stop' as const,
    usage: { inputTokens: 1, outputTokens: 1, totalTokens: 2 },
    warnings: [],
  };
}

function extractCatalogQuery(text: string): string | null {
  const patterns = [
    /(?:cu[aá]nto cuesta|cu[aá]nto vale|precio de|cu[aá]l es el precio de|how much is|what is the price of|price of)\s+(?:(?:el|la|los|las|the)\s+)?([^?.,;]+)/i,
  ];
  for (const pattern of patterns) {
    const match = pattern.exec(text);
    if (!match?.[1]) continue;
    const candidate = (match[1].split(/\s+(?:y|and)\s+/i)[0] ?? '').trim();
    if (!candidate) continue;
    if (/\b(?:el|la|the)?\s*(?:segundo|segunda|second|primero|primera|first|tercero|tercera|third)\b/i.test(candidate)) {
      return null;
    }
    return candidate;
  }
  return null;
}

function buildDeterministicSemantic(context: SemanticModelContext, currentMessage: string): RawSemanticTurn {
  const text = currentMessage.trim();
  const lower = normalize(text);
  const workingMemory = context.workingMemory ?? { needSummary: null, preferences: [], relevantDetails: [] };
  const intents: Intent[] = [];
  const addIntent = (intent: Intent): void => {
    if (!intents.includes(intent)) intents.push(intent);
  };

  const isGreeting = /^(hola|buenos dias|buenas|hi|hello|good morning|good afternoon)\b/.test(lower.trim());
  const isAcknowledgement = /\b(gracias|thanks|thank you|perfecto|entendido|ok)\b/.test(lower);
  const isCorrection = /\b(corrijo|corregir|mejor dicho|perdon|actually|correction|no es)\b/.test(lower);
  const isHuman = /\b(humano|persona|agente|operador|human|operator|speak to)\b/.test(lower);
  const isDiscount = !!negotiatedAmount(lower) || /\b(descuento|rebaja|discount|promocion|por ciento|percent|podria ser menos)\b/.test(lower);
  const isPurchase = /\b(comprar|contratar|pedido|buy|purchase|order now)\b/.test(lower);
  const isAvailability = /\b(disponib|availability|stock)\b/.test(lower);
  const isPrice = /\b(precio|cuanto cuesta|cuanto vale|how much|price|cost)\b/.test(lower);
  const isInformation = /\b(horario|hora|cuando|donde|duracion|cuanto dura|cuanto tarda|politica|envio|entrega|what|how long|when|where|schedule|information)\b/.test(lower);
  const isOrientation = /\b(que ofrecen|servicios|productos|planes|opciones|alternativas|offer|options|which)\b/.test(lower);
  const isRecommendation = /\b(recomiend|recomend|recommend)\b/.test(lower);
  const isSelection =
    /\b(selecciono|seleccionar|selecciona|me quedo con|elijo|escojo|i choose|i select|i'll take|i will take)\b/.test(lower) ||
    /\b(?:quiero|prefiero)\s+(?:el|la|los|las|the)?\s*(?:primero|primera|segundo|segunda|tercero|tercera|first|second|third)\b/.test(lower);
  const isPreference = /\b(prefiero|mi preferencia es|i prefer|preference is)\b/.test(lower);
  const preferenceRemovalMatch =
    /\b(?:olvida|elimina|quita|borra)\s+(?:mi|la)\s+preferencia\b/i.exec(text);

  if (isGreeting) addIntent('greeting');
  if (isAcknowledgement) addIntent('acknowledgement');
  if (isCorrection) addIntent('correction');
  if (isHuman) addIntent('human_request');
  if (isDiscount) addIntent('discount');
  if (isPurchase) addIntent('purchase_intent');
  if (isAvailability) addIntent('availability');
  if (isPrice) addIntent('price');
  if (isStandalonePriceObjection(lower)) addIntent('price_objection');
  if (isInformation) addIntent('information');
  if (isOrientation) addIntent('orientation');
  if (isRecommendation) addIntent('recommendation');
  if (isSelection) addIntent('selection');
  if (isPreference || preferenceRemovalMatch) addIntent('preference');

  const references: RawSemanticTurn['references'] = [];
  const referencePatterns: Array<{ pattern: RegExp; index: number; mention: string }> = [
    { pattern: /\b(?:el|la|the)?\s*(?:segundo|segunda|second(?:\s+one)?)\b/i, index: 1, mention: 'segundo' },
    { pattern: /\b(?:el|la|the)?\s*(?:primero|primera|first(?:\s+one)?)\b/i, index: 0, mention: 'primero' },
    { pattern: /\b(?:el|la|the)?\s*(?:tercero|tercera|third(?:\s+one)?)\b/i, index: 2, mention: 'tercero' },
  ];
  for (const { pattern, index, mention } of referencePatterns) {
    if (!pattern.test(lower)) continue;
    const offerRef = context.recentOfferAliases.filter(o=>o.recent)[index]?.alias ?? null;
    references.push({
      mention,
      offerRef,
      resolution: offerRef ? 'contextual' : 'ambiguous',
    });
    break;
  }

  const facts: RawSemanticTurn['facts'] = [];
  const preferenceMatch = /\b(?:prefiero|mi preferencia es|i prefer|preference is)\s+([^,.;!?]+)/i.exec(text);
  if (preferenceRemovalMatch) {
    const previous = workingMemory.preferences[0] ?? null;
    facts.push({
      kind: 'preference',
      value: previous ?? 'preferencia',
      evidence: preferenceRemovalMatch[0].trim(),
      operation: 'remove',
      previousValue: previous,
    });
  } else if (preferenceMatch?.[1]) {
    const value = preferenceMatch[1].trim();
    const previous = workingMemory.preferences[0] ?? null;
    facts.push({
      kind: 'preference',
      value,
      evidence: value,
      operation: isCorrection ? 'replace' : 'add',
      previousValue: isCorrection ? previous : null,
    });
  }
  const needMatch = /\b(?:necesito|busco|quiero|i need|i am looking for|i'm looking for)\s+([^,.;!?]+)/i.exec(text);
  if (needMatch?.[1]) {
    const value = needMatch[1].trim();
    facts.push({
      kind: 'need',
      value,
      evidence: value,
      operation: isCorrection ? 'replace' : 'add',
      previousValue: null,
    });
  }

  let catalogQuery: string | null = null;
  if (isPrice) {
    catalogQuery = extractCatalogQuery(text);
    if (catalogQuery === null && references.length === 0) catalogQuery = '';
  } else if (isOrientation || isRecommendation) {
    catalogQuery = /\bplanes?\b/.test(lower) ? 'Plan' : '';
  }

  const knowledgeQuery = isInformation ? text : null;
  const safetySignal = /\b(emergencia|suicidio|emergency|suicide)\b/.test(lower)
    ? ('urgent' as const)
    : ('none' as const);

  if (intents.length === 0) addIntent('other');

  return {
    intents,
    references,
    facts,
    safetySignal,
    ambiguities: [],
    catalogQuery,
    knowledgeQuery,
  };
}

function buildDeterministicBlocks(context: CommercialModelContext): CommercialResponse {
  const english = context.language === 'en';
  const accepted = context.accepted;
  const policy = context.policySnapshot;
  const blocks: CommercialResponse['blocks'] = [];
  const prose = (text: string) => { if (text.trim()) blocks.push({ type: 'prose', text }); };
  const quote = (aliases: string[]) => { if (aliases.length) blocks.push({ type: 'quote', offers: aliases }); };

  if (accepted.safetySignal === 'urgent') {
    return { blocks: [{ type: 'prose', text: english
      ? 'I am sorry you are going through this. If there is immediate danger, please contact local emergency services.'
      : 'Lamento que estés pasando por esto. Si hay peligro inmediato, contacta a los servicios de emergencia de tu zona.' }] };
  }
  if (accepted.intents.includes('human_request')) {
    prose(english ? 'I cannot transfer you to a person from this channel right now.'
      : 'No puedo transferirte con una persona desde este canal en este momento.');
  }
  if (accepted.intents.includes('discount') && !policy.policies.authorizedDiscount) {
    prose(english ? 'I cannot offer unauthorized discounts.' : 'No puedo ofrecer descuentos no autorizados.');
  }
  const selectionAction = context.commercialActions.find(action => action.actionType === 'selection');
  if (selectionAction) {
    prose(selectionAction.status === 'applied'
      ? english ? 'I have recorded your selection.' : 'He registrado tu selección.'
      : english ? 'I could not update that selection.' : 'No pude actualizar esa selección.');
  }
  const preferenceAction = context.commercialActions.find(action => action.actionType === 'preference');
  if (preferenceAction) {
    prose(preferenceAction.status === 'applied'
      ? english ? 'I have recorded your preference.' : 'He registrado tu preferencia.'
      : english ? 'I could not record that preference.' : 'No pude registrar esa preferencia.');
  }

  const resolvedRefs = accepted.references
    .filter(reference => reference.offerRef !== null)
    .map(reference => reference.offerRef as string);
  const targetOffer = resolvedRefs.length > 0
    ? context.offers.find(offer => offer.alias === resolvedRefs[0]) : undefined;
  const isListing = accepted.intents.includes('orientation') || accepted.intents.includes('recommendation');
  const wantsPrice = accepted.intents.includes('price');

  if (isListing && !wantsPrice && !targetOffer) {
    if (context.offers.length > 0) {
      if (policy.policies.priceInformation) {
        prose(english ? 'Available options:' : 'Opciones disponibles:');
        quote(context.offers.slice(0, 3).map(offer => offer.alias));
      } else {
        prose((english ? 'Available options: ' : 'Opciones disponibles: ') +
          context.offers.slice(0, 3).map(offer => offer.name).join('; ') + '.');
      }
    } else if (context.catalogStatus === 'disabled') {
      prose(english ? 'I cannot consult the catalog right now.' : 'No puedo consultar el catálogo en este momento.');
    } else {
      prose(english ? 'I did not find available options.' : 'No encontré opciones disponibles.');
    }
  } else if (targetOffer || wantsPrice) {
    const offer = targetOffer ?? context.offers[0];
    if (!offer) {
      prose(context.catalogStatus === 'disabled'
        ? english ? 'I cannot consult the catalog right now.' : 'No puedo consultar el catálogo en este momento.'
        : english ? 'I did not find that offer.' : 'No encontré esa oferta.');
    } else if (!policy.policies.priceInformation) {
      prose(english ? 'I cannot inform prices right now.' : 'No puedo informar precios en este momento.');
    } else {
      quote([offer.alias]);
    }
  }

  if (accepted.intents.includes('information')) {
    if (context.knowledgeStatus === 'found' && context.knowledgeHits[0]) {
      prose(context.knowledgeHits[0].content.replace(/^#{1,6}\s*/gm, '').replace(/\s+/g, ' ').trim());
    } else if (context.knowledgeStatus === 'not_found') {
      if (blocks.length === 0 || accepted.intents.length === 1) {
        prose(english ? 'I do not have enough information to answer that.' : 'No tengo información suficiente para responder eso.');
      }
    } else if (context.knowledgeStatus === 'disabled') {
      prose(english ? 'I cannot consult the knowledge base right now.' : 'No puedo consultar la base de conocimiento en este momento.');
    }
  }

  if (blocks.length === 0) {
    if (accepted.intents.includes('acknowledgement')) {
      prose(english ? 'You are welcome.' : 'Gracias a ti.');
    } else if (accepted.intents.includes('greeting')) {
      prose(english ? 'Hello, how can I help you?' : 'Hola, ¿en qué puedo ayudarte?');
    } else if (accepted.intents.includes('correction')) {
      prose(english ? 'Understood, I have updated that.' : 'Entendido, lo he actualizado.');
    } else {
      prose(english ? 'I can help you with information about the business.' : 'Puedo ayudarte con información del negocio.');
    }
  }
  return { blocks };
}

export function asAgentModel<T>(model: T) {
  return model as never;
}

export function createDeterministicSemanticModel() {
  return new MastraLanguageModelV2Mock({
    provider: 'gradia-deterministic-test',
    modelId: 'deterministic-semantic-v1',
    doGenerate: async (options) => {
      const context = extractTurnContextFromPrompt(options.prompt) as SemanticModelContext | null;
      const currentMessage = extractCurrentMessageFromPrompt(options.prompt);
      if (!context || !currentMessage) {
        return buildMockResult(JSON.stringify({ intents: ['other'] }));
      }
      return buildMockResult(JSON.stringify(buildDeterministicSemantic(context, currentMessage)));
    },
  });
}

export function createDeterministicCommercialModel() {
  return new MastraLanguageModelV2Mock({
    provider: 'gradia-deterministic-test',
    modelId: 'deterministic-commercial-v1',
    doGenerate: async (options) => {
      const context = extractTurnContextFromPrompt(options.prompt) as CommercialModelContext | null;
      if (!context?.accepted) {
        return buildMockResult('No tengo información suficiente.');
      }
      return buildMockResult(JSON.stringify(buildDeterministicBlocks(context)));
    },
  });
}
