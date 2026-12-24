import { acceptTurnFacts, normalizeForMatch } from './fact-validation.js';
import { discountSubject, resolveDiscountSubject } from './discount-focus.js';
import { explicitDiscountRequest, minimumQuote, negotiatedAmount, rejectedQuote } from './discount-response.js';
import { aliasOfferFrom, publicNameTokensMatch, significantNameTokens } from './public-catalog-match.js';
import { isRunFenceConflictError } from '@mastra/core/storage';
import { enqueueSendMessageJobRepository } from '../jobs/job-repository.js';
import { stageOfferRefs, projectAcceptedOffers } from './accepted-offers.js';
import { Agent } from '@mastra/core/agent';
import type { MastraModelConfig } from '@mastra/core/llm';
import type { Memory } from '@mastra/memory';
import type { TurnTraceData, TurnTraceStore } from '../tracing/turn-trace-repository.js';
import type { ChatBudget } from '../tracing/llm-budget.js';
import { AppError } from '../../infrastructure/errors.js';
import { isUuid } from '../../infrastructure/postgres/database.js';
import type { PostgresDatabase } from '../../infrastructure/postgres/database.js';
import {
  buildAssistantInstructions,
  buildAssistantPolicySnapshot,
  PROTECTED_ASSISTANT_PROMPT_VERSION,
} from '../assistant-config/assistant-instructions.js';
import { getAssistantForTenant } from '../assistant-config/assistant-repository.js';
import type { AssistantProfile } from '../assistant-config/assistant-repository.js';
import { decodeCatalogOfferRef, type CatalogItemSummary, type CatalogOffer } from '../catalog/catalog-contracts.js';
import type { CatalogService } from '../catalog/catalog-service.js';
import { protectedText } from '../catalog/catalog-visibility.js';
import type {
  CommercialActionAuthorization,
  CommercialActionSummary,
  CommercialTurnActionSummary,
} from '../commercial-control/commercial-contracts.js';
import type { CommercialControlService } from '../commercial-control/commercial-service.js';
import type { KnowledgeService } from '../knowledge/knowledge-service.js';
import {
  claimPendingTurnRepository,
  claimResponseReformulationRepository,
  finishTurnRepository,
  getEffectiveHistoryRepository,
  insertPendingAssistantMessageRepository,
  validateAuthorizedTurnRepository,
} from '../conversations/conversation-repository.js';
import type { Logger } from '../../infrastructure/observability/logger.js';
import type {
  AuthorizedTurnContext,
  TurnResult,
} from '../conversations/conversation-contracts.js';
import {
  buildCommercialMessages,
  buildSemanticMessages,
  TURN_DATA_AUTHORITY,
  toCommercialOfferContext,
  type AcceptedInterpretation,
  type AcceptedReference,
  type CommercialModelContext,
  type CommercialOfferContext,
  type SemanticModelContext,
} from './agent-context.js';
import { AGENT_MEMORY_OPTIONS, ensureFencedThread, memoryClaim, updateFencedThread } from './native-memory.js';
import { createCommercialControlTools, createSearchCatalogTool } from './commercial-tools.js';
import { commercialResponseSchema, validateCommercialResponseBlocks } from './commercial-blocks.js';
import { composeActionFallback, composeCommercialResponse, type ComposedCommercialResponse } from './response-composer.js';
import { resolveCommercialLocale } from './commercial-locale.js';
import { guardComposedResponse, guardResponseProseBlocks, guardServerFallback } from './commercial-guard.js';
import { guardCandidateResponse, type OutputGuardContext } from './output-guard.js';
import {
  isStandalonePriceObjection,
  SEMANTIC_BASE_INSTRUCTIONS,
  semanticTurnSchema,
  type RawSemanticTurn,
} from './semantic-schema.js';
import {
  parseWorkingMemory,
  reconcileWorkingMemory,
  workingMemorySchema,
  type WorkingMemory,
} from './working-memory.js';

export interface ConversationEngineDependencies {
  db: PostgresDatabase;
  memory: Memory;
  catalogService: CatalogService;
  knowledgeService: KnowledgeService;
  commercialControl: CommercialControlService;
  semanticModel: MastraModelConfig;
  commercialModel: MastraModelConfig;
  traceStore?: TurnTraceStore;
  modelInfo?: { semanticModel: string; commercialModel: string };
  llmBudget?: ChatBudget;
  llmOptions?: {
    semantic?: {
      modelSettings?: { maxOutputTokens: number };
      providerOptions?: Record<string, unknown>;
    };
    commercial?: {
      modelSettings?: { maxOutputTokens: number };
      providerOptions?: Record<string, unknown>;
    };
  };
  logger?: Logger;
}

export interface ConversationEngine {
  processClaimedTurn(context: AuthorizedTurnContext, abortSignal?: AbortSignal): Promise<TurnResult>;
  processTurn(tenantId: string, turnId: string): Promise<TurnResult>;
}

function reportedOpenRouterCost(result: unknown): number | null {
  const value = result as any;
  const steps = Array.isArray(value?.steps) ? value.steps : [];
  let sum = 0;
  let found = false;
  for (const step of steps) {
    const raw = step?.usage?.raw;
    const cost = raw?.raw?.cost ?? raw?.cost;
    if (typeof cost === 'number' && Number.isFinite(cost)) {
      sum += cost;
      found = true;
    }
  }
  if (found) return sum;
  const usage = value?.usage ?? value?.totalUsage;
  const raw = usage?.raw;
  const cost = raw?.raw?.cost ?? raw?.cost;
  return typeof cost === 'number' && Number.isFinite(cost) ? cost : null;
}

function literalPhraseSpan(message: string, query: string): { index: number; length: number } | null {
  const words = query.trim().split(/\s+/).filter(Boolean)
    .map(word => word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  if (!words.length) return null;
  const pattern = new RegExp(words.join('\\s+'), 'giu');
  for (const match of message.matchAll(pattern)) {
    const index = match.index ?? 0;
    const before = message[index - 1] ?? '';
    const after = message[index + match[0].length] ?? '';
    if (/[\p{L}\p{N}]/u.test(before) || /[\p{L}\p{N}]/u.test(after)) continue;
    return { index, length: match[0].length };
  }
  return null;
}

// A public phrase is usable for offer aliasing only when it appears literally
// and is not followed by an extra qualifier in the customer's message.
function literalQuerySpan(message: string, query: string): { index: number; length: number } | null {
  const span = literalPhraseSpan(message, query);
  if (!span) return null;
  return /^\s*(?:[.,?!;]|$)/.test(message.slice(span.index + span.length)) ? span : null;
}

// A shortened public alias can appear literally in the message while the
// interpreter already returned the full public name.
function literalAliasSpan(message: string, name: string): { index: number; length: number } | null {
  const words = [...message.matchAll(/[\p{L}\p{N}]+/gu)];
  for (let start = 0; start < words.length; start++) {
    for (let end = start + 1; end < words.length && end < start + 6; end++) {
      const first = words[start]!;
      const last = words[end]!;
      const index = first.index ?? 0;
      const length = (last.index ?? 0) + last[0].length - index;
      const phrase = message.slice(index, index + length);
      if (!publicNameTokensMatch(phrase, name)) continue;
      if (!/^\s*(?:[.,?!;]|$)/.test(message.slice(index + length))) continue;
      return { index, length };
    }
  }
  return null;
}

// Recover a separator dropped by the interpreter only from a literal span of this message.
function literalCatalogQuery(query: string, message: string): string {
  if (!query || normalizeForMatch(message).includes(normalizeForMatch(query))) return query;
  const words = query.split(/\s+/);
  if (words.length < 2 || !words.every(word => /^[\p{L}\p{N}]+$/u.test(word))) return query;
  const pattern = new RegExp('(?<![\\p{L}\\p{N}])' + words.join('[\\s:–—-]+') + '(?![\\p{L}\\p{N}])', 'iu');
  const literal = pattern.exec(message)?.[0];
  return literal && literal.length <= 200 ? literal : query;
}

// A comparison can name two families outside the first catalog page. Only carry
// the pair forward for a direct follow-up, never to authorize a selection.
export function comparisonQueries(message: string, previous: string): string[] {
  const followUp = /\b(?:cada una|cada uno|esas opciones|ambas|ambos|each|both)\b/.test(normalizeForMatch(message));
  const source = followUp ? previous : message;
  const pair = /\b(?:se diferencian|diferencias?(?:\s+hay)?\s+entre|compara|compare|difference(?:s)?(?:\s+are there)?\s+between)\s+([^?!.,;]{1,200}?)\s+(?:y|con|and|with|vs)\s+([^?!.,;]{1,200})(?:[?!.,;]|$)/iu.exec(source);
  if (!pair) return [];
  const terms = pair.slice(1).map(term => term.trim().replace(/^(?:el|la|los|las|the)\s+/i, ''));
  return terms.every(term => term.length > 1) ? terms : [];
}

// Prefer only within a single commercial label. Distinct public choices
// (e.g. colours) still need an explicit choice, even at the same price.
function presentationOffers(item: CatalogItemSummary): CatalogOffer[] {
  const preferred = item.offers.find(offer => offer.isDefault);
  if (!preferred || !item.offers.every(offer =>
    normalizeForMatch(offer.name) === normalizeForMatch(preferred.name))) return item.offers;
  return [preferred];
}

// A public "family: option" may be spoken as "option de family". Never
// authorize a permutation of arbitrary words or infer a missing qualifier.
function publicInversion(item: CatalogItemSummary, query:string, message:string, references:AcceptedReference[]) {
  const offers = presentationOffers(item);
  if (offers.length!==1) return;
  const offer = offers[0]!;
  const parts = normalizeForMatch(offer.name).split(':').map(p=>p.trim());
  if (parts.length!==2 || !parts.every(p=>p && /^[\p{L}\p{N} -]+$/u.test(p))) return;
  const phrase = parts[1]+' de '+parts[0];
  if (!(' '+phrase).endsWith(' '+normalizeForMatch(query))) return;
  const index = message.indexOf(phrase);
  if (index<0 || index!==message.lastIndexOf(phrase) ||
      /[\p{L}\p{N}-]$/u.test(message.slice(0,index)) ||
      !/^\s*(?:[.,?!;]|$)/.test(message.slice(index+phrase.length))) return;
  if (!references.every(r=>{
    const mention = normalizeForMatch(r.mention).replace(/^(?:el|la) /,'');
    return mention===phrase || mention===normalizeForMatch(query);
  })) return;
  return {phrase,offer};
}

// A direct price question may name a whole public family. Recover only the
// literal phrase; the catalog lookup still verifies the exact item name.
function familyPriceQuery(message: string): string | null {
  const match = /^(?:hola[, ]*)?¿?\s*(?:cu[aá]nto (?:cuesta|vale|sale)|cu[aá]l es el precio de|qu[eé] precio tiene)\s+(?:(?:el|la|los|las)\s+)?([^?!.,;]{2,200}?)\s*\??$/iu.exec(
    message.normalize('NFC').trim(),
  );
  const subject = match?.[1]?.trim();
  if (!subject) return null;
  return /\b(?:opciones|alternativas|algo m[aá]s barato|otra opci[oó]n|menos costoso|planes disponibles)\b/i.test(subject)
    ? null : subject;
}

// Quote every public variant of the one recovered family. The guard verifies
// each public label against its own official amount and currency.
function familyPriceQuote(item: CatalogItemSummary, english: boolean): string | null {
  const offers = presentationOffers(item);
  if (offers.length < 2 || offers.length > 5) return null;
  if (new Set(offers.map(offer => normalizeForMatch(offer.name))).size !== offers.length) return null;
  const lines: string[] = [];
  for (const offer of offers) {
    if (!offer.name.trim() || offer.priceAmount === null) return null;
    const amount = Number(offer.priceAmount);
    if (!Number.isFinite(amount)) return null;
    const price = offer.currency === 'PEN'
      ? 'S/ ' + amount.toString()
      : amount.toString() + ' ' + offer.currency;
    lines.push(english
      ? offer.name + ' costs ' + price + '.'
      : offer.name + ' cuesta ' + price + '.');
  }
  return lines.join(' ');
}

function selectionQuestion(item: CatalogItemSummary | undefined, english: boolean) {
  const fallback = {
    text: english ? 'Which option would you like to choose?' : '¿Qué opción quieres elegir?',
    refs: [] as string[],
  };
  if (!item || item.offers.length < 2 || item.offers.length > 5) return fallback;
  const names = item.offers.map(offer => offer.name.trim());
  if (new Set(names.map(normalizeForMatch)).size !== names.length) return fallback;
  const options = new Intl.ListFormat(english ? 'en' : 'es', {type: 'disjunction'}).format(names);
  return {
    text: english ? `Which option would you prefer, ${options}?` : `¿Qué opción prefieres, ${options}?`,
    refs: item.offers.map(offer => offer.offerRef),
  };
}

// Treat a customer-supplied private suffix as a constraint, never an alias.
// A bare category, a conditional or a competing choice cannot select an offer.
function qualifiedChoice(message:string, query:string, terms:readonly string[]) {
  const text = normalizeForMatch(message);
  const match = /^(?:cambio de idea,? )?(?:quiero elegir|elijo|i choose) (?:(?:el|la|the) )?([^.!?]+)(?:[.!] *(?:prefiero|i prefer) [\p{L} ]+)?[.!]*$/u.exec(text);
  if (!match?.[1]) return null;
  const choice = match[1].replace(/ en vez (?:del|de la) [\p{L}]+$/u,'');
  const matches = terms.filter(term=>choice.endsWith(' '+normalizeForMatch(term)));
  if (matches.length!==1) return null;
  const qualifier = matches[0]!;
  const label = choice.slice(0,-normalizeForMatch(qualifier).length).trim();
  const key = (value:string)=>normalizeForMatch(value).replace(/[:–—-]+/g,' ').replace(/\s+/g,' ');
  if (!label || ![key(choice),key(label)].includes(key(query))) return null;
  // Use the user's original spelling for accent-sensitive catalog searches.
  const literal = message.normalize('NFC').replace(/\s+/g,' ').trim();
  const index = normalizeForMatch(literal).indexOf(label,match[0].indexOf(match[1]));
  return index<0 ? null : {label:literal.slice(index,index+label.length),qualifier};
}

function deriveAcceptedSelectionOfferRef(
  accepted: AcceptedInterpretation,
  offers: readonly CatalogOffer[],
  message: string,
): string | null {
  if (!accepted.intents.includes('selection')) return null;
  const refs = new Set(accepted.references.flatMap(r => r.offerRef ? [r.offerRef] : []));
  const text = ' ' + normalizeForMatch(message).replace(/[^\p{L}\p{N}]+/gu, ' ') + ' ';
  const named = offers.filter(offer => {
    const name = normalizeForMatch(offer.name).replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
    return name.length > 0 && text.includes(' ' + name + ' ');
  });
  const target = named.filter(o => normalizeForMatch(o.name) === normalizeForMatch(accepted.catalogQuery ?? ''));
  // A correction can refer to the old choice as well as naming its replacement.
  if (target.length === 1 && accepted.intents.includes('correction')) return target[0]!.offerRef;
  if (refs.size > 1 || named.length > 1) return null;
  const ref = accepted.references.find(r => r.offerRef)?.offerRef;
  if (ref && named[0] && ref !== named[0].offerRef) return null;
  return ref ?? named[0]?.offerRef ?? null;
}

// Bound retrieval to two explicitly named offers. Preserve the original
// query for other questions, including follow-ups about a single offer.
export function knowledgeQueries(query: string, message: string, names: string[]): string[] {
  const text = ' ' + normalizeForMatch(message).replace(/[^\p{L}\p{N}]+/gu,' ') + ' ';
  if (!/\b(?:compara\w*|compare\w*|comparison|difer\w*|distint\w*|difference\w*|versus|vs)\b/.test(text)) return [query];
  const named = [...new Set(names)].filter(name => {
    const key = normalizeForMatch(name).replace(/[^\p{L}\p{N}]+/gu,' ').trim();
    return key && text.includes(' '+key+' ');
  });
  return named.length === 2 ? named : [query];
}

// Only an unqualified declaration naming a single public offer can
// resolve a missed selection. The server still checks capabilities and tools.
export function declaredChoice(message: string, names: string[]): boolean {
  const parts = normalizeForMatch(message).split(/[.!]/).map(p=>p.trim()).filter(Boolean);
  if (parts.length > 2 || (parts[1] && !/^prefiero (?:atencion |modalidad )?[\p{L}]+$/u.test(parts[1]))) return false;
  const choice = /^(?:quiero elegir|elijo|i choose) (?:(?:el|la|the) )?(.+)$/.exec(parts[0] ?? '')?.[1];
  return !!choice && names.filter(n=>normalizeForMatch(n)===choice).length===1;
}

function deriveAcceptedPreferenceAction(
  accepted: AcceptedInterpretation,
): { value: string | null } | null {
  const preferenceFacts = accepted.facts.filter((fact) => fact.kind === 'preference');
  if (preferenceFacts.length === 0) return null;
  const lastFact = preferenceFacts[preferenceFacts.length - 1];
  if (!lastFact) return null;
  if (lastFact.operation === 'remove') return { value: null };
  return { value: lastFact.value };
}

function errorLooksInvalid(error: unknown): boolean {
  const text = `${error instanceof Error ? error.name : ''} ${error instanceof Error ? error.message : String(error)}`;
  return /schema|validation|json|structured|parse|invalid/i.test(text);
}

function errorIsTruncated(error: unknown): boolean {
  const text = `${error instanceof Error ? error.name : ''} ${error instanceof Error ? error.message : String(error)}`;
  const id = error instanceof Error ? (error as Error & { id?: unknown }).id : undefined;
  return id === 'STRUCTURED_OUTPUT_TRUNCATED' || /structured_output_truncated/i.test(text) ||
    (/truncated/i.test(text) && /reason\s*["']?length["']?/i.test(text));
}

export function createConversationEngine(
  deps: ConversationEngineDependencies,
): ConversationEngine {
  const {
    db,
    memory,
    catalogService,
    knowledgeService,
    commercialControl,
    semanticModel,
    commercialModel,
    traceStore,
    modelInfo,
    llmBudget,
    llmOptions,
    logger,
  } = deps;

  type ReformulationClaim =
    | { kind: 'claimed' }
    | { kind: 'already_used' }
    | { kind: 'not_authorized'; reasonCode: string };

  async function claimResponseReformulation(
    tenantId: string,
    context: AuthorizedTurnContext,
  ): Promise<ReformulationClaim> {
    return db.withTenant(tenantId, async (client) => {
      const invalid = await validateAuthorizedTurnRepository(client, context, context.configRevision);
      if (invalid) return { kind: 'not_authorized', reasonCode: invalid };
      const claimed = await claimResponseReformulationRepository(
        client, tenantId, context.turnId, context.processingFence,
      );
      return claimed ? { kind: 'claimed' } : { kind: 'already_used' };
    });
  }

  // Only a query whose terms resolve to one public offer may use token search.
  // The catalog service still applies tenant scope and protected-term filters.
  async function aliasCatalogSearch(tenantId: string, query: string) {
    const tokens = [...new Set(significantNameTokens(query))]
      .filter(token => token.length >= 3).slice(0, 4);
    if (tokens.length < 2) return null;
    const matches = new Map<string, { item: CatalogItemSummary; offer: CatalogOffer }>();
    for (const token of tokens) {
      const { items } = await catalogService.searchCatalog(tenantId, { query: token, limit: 5 });
      for (const item of items) {
        const offer = aliasOfferFrom(presentationOffers(item), query);
        if (offer) matches.set(offer.offerRef, { item, offer });
      }
    }
    if (matches.size !== 1) return null;
    return [...matches.values()][0]!;
  }

  // For a broad informational query, a unique item matching one of its
  // descriptive tokens can be shown with all of its public offers.
  async function uniqueCatalogItemByTokens(tenantId: string, query: string) {
    const tokens = [...new Set(significantNameTokens(query))]
      .filter(token => token.length >= 4).slice(0, 4);
    if (tokens.length < 2) return null;
    const items = new Map<string, CatalogItemSummary>();
    for (const token of tokens) {
      const result = await catalogService.searchCatalog(tenantId, { query: token, limit: 5 });
      for (const item of result.items) items.set(item.name, item);
    }
    return items.size === 1 ? [...items.values()][0]! : null;
  }

  async function finishTurn(
    tenantId: string,
    context: AuthorizedTurnContext,
    status: 'awaiting_dispatch' | 'completed' | 'skipped' | 'failed' | 'needs_reconciliation',
    errorCode: string | null,
  ): Promise<void> {
    await db.withTenant(tenantId, (client) =>
      finishTurnRepository(client, tenantId, context, status, errorCode),
    );
  }

  async function failTurn(
    tenantId: string,
    context: AuthorizedTurnContext,
    reasonCode: string,
    retryable: boolean,
  ): Promise<TurnResult> {
    await finishTurn(tenantId, context, 'failed', reasonCode).catch(() => undefined);
    return { kind: 'failed', reasonCode, retryable };
  }

  async function skipTurn(
    tenantId: string,
    context: AuthorizedTurnContext,
    reasonCode: string,
  ): Promise<TurnResult> {
    await finishTurn(tenantId, context, 'skipped', reasonCode);
    return { kind: 'skipped', reasonCode };
  }

  async function loadWorkingMemory(turn: AuthorizedTurnContext): Promise<WorkingMemory> {
    await ensureFencedThread(memory, turn);
    const {threadId, resourceId} = turn;
    const raw = await memory.getWorkingMemory({ threadId, resourceId });
    return parseWorkingMemory(raw);
  }

  async function updateWorkingMemoryLocked(
    tenantId: string,
    authorization: CommercialActionAuthorization,
    mutate: (current: WorkingMemory) => WorkingMemory,
  ): Promise<{ ok: true } | { ok: false; reasonCode: string }> {
    return db.withTenant(tenantId, async client => {
      const invalid = await validateAuthorizedTurnRepository(
        client, authorization.turn, authorization.assistantConfigRevision,
      );
      if (invalid) return { ok: false, reasonCode: invalid };
      await updateFencedThread(memory, authorization.turn, metadata => {
        const raw = metadata.workingMemory;
        if (raw != null && typeof raw !== 'string') throw new Error('working_memory_invalid');
        const next = workingMemorySchema.parse(mutate(parseWorkingMemory(raw)));
        return { workingMemory: JSON.stringify(next) };
      });
      return { ok: true };
    });
  }

  async function savePendingResponse(
    tenantId: string,
    context: AuthorizedTurnContext,
    body: string,
    refs: string[] = [],
  ): Promise<TurnResult> {
    try {
      const messageId = await db.withTenant(tenantId, async (client) => {
        const invalid = await validateAuthorizedTurnRepository(client, context, context.configRevision);
        if (invalid) throw new Error(invalid);
        const id = await insertPendingAssistantMessageRepository(client, {
          tenantId,
          conversationId: context.conversationId,
          connectionId: context.connectionId,
          turnId: context.turnId,
          body,
          sendKey: `turn:${context.turnId}:response`,
          promptVersion: PROTECTED_ASSISTANT_PROMPT_VERSION,
          expectedAttentionEpoch: context.attentionEpoch,
          expectedActivationEpoch: context.assistantActivationEpoch,
          expectedConnectionRevision: context.connectionRevision,
        });
        if (refs.length) await stageOfferRefs(memory, context, id, refs);
        await enqueueSendMessageJobRepository(client, tenantId, context.conversationId, id);
        await finishTurnRepository(
          client,
          tenantId,
          context,
          'awaiting_dispatch',
          null,
        );
        return id;
      });
      return { kind: 'response_ready', messageId };
    } catch (error) {
      if (isRunFenceConflictError(error)) return { kind: 'skipped', reasonCode: 'turn_fence_stale' };
      return failTurn(tenantId, context, 'response_persistence_failed', true);
    }
  }

  const engine: ConversationEngine = {
    async processTurn(tenantId, turnId): Promise<TurnResult> {
      if (!isUuid(tenantId) || !isUuid(turnId)) {
        throw new AppError('invalid_request', 400, 'Turno inválido');
      }

      const context = await db.withTenant(tenantId, (client) =>
        claimPendingTurnRepository(client, tenantId, turnId, memoryClaim(memory)),
      );
      if (!context) {
        return { kind: 'skipped', reasonCode: 'turn_not_pending' };
      }

      return engine.processClaimedTurn(context);
    },

    async processClaimedTurn(context, abortSignal): Promise<TurnResult> {
      const { tenantId } = context;
      const traceState: TurnTraceData = {
        inbound: {
          text: context.inboundText,
          messageId: context.inboundMessageId,
          seq: context.inboundSeq,
          ...(context.inboundMessages ? { messages: context.inboundMessages } : {}),
        },
        models: modelInfo ?? null,
        semantic: { status: 'not_reached' },
        catalog: null,
        knowledge: null,
        actions: [],
        tools: [],
        commercial: null,
        response: null,
        error: null,
      };
      const persistTrace = async (result?: TurnResult): Promise<void> => {
        if (!traceStore) return;
        try {
          if (result && result.kind !== 'response_ready') {
            traceState.error = traceState.error ?? result.reasonCode;
          }
          await traceStore.save({
            tenantId,
            conversationId: context.conversationId,
            turnId: context.turnId,
            inboundMessageId: context.inboundMessageId,
            data: traceState,
          });
        } catch (error) {
          logger?.warn('turn_trace.persist_failed', {
            errorName: error instanceof Error ? error.name : 'unknown',
          });
        }
      };
      // eslint-disable-next-line @typescript-eslint/no-shadow
      async function failTurn(
        traceTenantId: string,
        traceContext: AuthorizedTurnContext,
        reasonCode: string,
        retryable: boolean,
      ): Promise<TurnResult> {
        await finishTurn(traceTenantId, traceContext, 'failed', reasonCode).catch(() => undefined);
        const result: TurnResult = { kind: 'failed', reasonCode, retryable };
        await persistTrace(result);
        return result;
      }
      // eslint-disable-next-line @typescript-eslint/no-shadow
      async function skipTurn(
        traceTenantId: string,
        traceContext: AuthorizedTurnContext,
        reasonCode: string,
      ): Promise<TurnResult> {
        await finishTurn(traceTenantId, traceContext, 'skipped', reasonCode);
        const result: TurnResult = { kind: 'skipped', reasonCode };
        await persistTrace(result);
        return result;
      }
      if (context.configRevision !== context.assistantConfigRevision) {
        return skipTurn(tenantId, context, 'assistant_config_changed');
      }
      if (!context.assistantEnabled) {
        return skipTurn(tenantId, context, 'assistant_disabled');
      }
      if (context.conversationMode !== 'automatic') {
        return skipTurn(tenantId, context, 'manual_mode');
      }
      if (context.protectedSuspension) {
        return skipTurn(tenantId, context, 'protected_suspension');
      }
      if (context.activationEpoch !== context.assistantActivationEpoch) {
        return skipTurn(tenantId, context, 'activation_epoch_changed');
      }

      const invalid = await db.withTenant(tenantId, client =>
        validateAuthorizedTurnRepository(client, context, context.configRevision));
      if (invalid) {
        if (invalid === 'turn_lease_expired') return {kind:'failed', reasonCode:invalid, retryable:true};
        if (invalid.startsWith('turn_')) return {kind:'skipped', reasonCode:invalid};
        return skipTurn(tenantId, context, invalid);
      }

      let assistant: AssistantProfile | null;
      try {
        assistant = await db.withTenant(tenantId, (client) =>
          getAssistantForTenant(client, tenantId),
        );
      } catch {
        return failTurn(tenantId, context, 'assistant_load_failed', true);
      }
      if (!assistant) return failTurn(tenantId, context, 'assistant_missing', false);
      if (assistant.configRevision !== context.configRevision) {
        return skipTurn(tenantId, context, 'assistant_config_changed');
      }

      let protectedTerms: string[] = [];
      const makeGuardContext = (options: {
        offers?: readonly CatalogOffer[];
        knowledgeHits?: ReadonlyArray<{ documentId: string }>;
        commercialActionState?: OutputGuardContext['commercialActionState'];
        selectedRef?: string | null;
      } = {}): OutputGuardContext => {
        const guardOffers = options.offers ?? [];
        const guardKnowledge = options.knowledgeHits ?? [];
        const allowedPrices = assistant.allowPriceInformation
          ? guardOffers.flatMap((offer) => {
              if (offer.priceAmount === null) return [];
              const amount = Number(offer.priceAmount);
              if (!Number.isFinite(amount)) return [];
            return [{ offerName: offer.name, itemName: offer.itemName, currency: offer.currency, amount,
              ...(options.commercialActionState?.selectionApplied && offer.offerRef === options.selectedRef
                ? {selectedDescription:offer.description} : {}),
            }];
            })
          : [];
        return {
          priceInformationAllowed: assistant.allowPriceInformation,
          discountAllowed: assistant.allowAuthorizedDiscount,
          allowedPrices,
          internalValues: [
            context.tenantId,
            context.conversationId,
            context.contactId,
            context.turnId,
            context.connectionId,
            context.assistantId,
            context.inboundMessageId,
            ...guardOffers.map((offer) => offer.offerRef),
            ...guardKnowledge.map((hit) => hit.documentId),
          ],
          protectedTerms,
          ...(options.commercialActionState ? { commercialActionState: options.commercialActionState } : {}),
        };
      };
      const guardAndSave = async (
        body: string,
        guardContext: OutputGuardContext,
        refs: string[] = [],
      ): Promise<TurnResult> => {
        const checked = guardCandidateResponse(body, guardContext);
        if (!checked.ok) return failTurn(tenantId, context, checked.reasonCode, false);
        traceState.response = body;
        const result = await savePendingResponse(tenantId, context, body, refs);
        await persistTrace(result);
        return result;
      };

      let effectiveHistory;
      try {
        effectiveHistory = await db.withTenant(tenantId, (client) =>
          getEffectiveHistoryRepository(
            client,
            tenantId,
            context.conversationId,
            context.inboundSeq,
          ),
        );
      } catch {
        return failTurn(tenantId, context, 'history_load_failed', true);
      }

      let workingMemory: WorkingMemory;
      try {
        await projectAcceptedOffers(db, memory, tenantId, context.conversationId, context.processingFence);
        workingMemory = await loadWorkingMemory(context);
      } catch (error) {
        if (isRunFenceConflictError(error)) return { kind: 'skipped', reasonCode: 'turn_fence_stale' };
        return failTurn(tenantId, context, 'working_memory_invalid', false);
      }

      const policySnapshot = buildAssistantPolicySnapshot(assistant);
      const assistantInstructions = buildAssistantInstructions(assistant);
      const aliasToOfferRef = new Map<string, string>();
      for (const ref of [...new Set([
        ...workingMemory.recentOfferRefs,
        ...(workingMemory.currentItemRef ? [workingMemory.currentItemRef] : []),
      ])]) {
        const alias = `offer-${aliasToOfferRef.size + 1}`;
        aliasToOfferRef.set(alias, ref);
      }

      // Restrict replay of old labels without making an urgent response
      // depend on successful access to the catalog.
      let visibilityUnavailable = false;
      let publicNames = new Map<string,string>();
      try {
        const visibility = await catalogService.getTurnVisibility(tenantId,
          policySnapshot.capabilities.queryCatalog ? [...aliasToOfferRef.values()] : []);
        protectedTerms = visibility.terms;
        publicNames = visibility.names;
      } catch {
        visibilityUnavailable = true;
      }
      const hidden = protectedText(protectedTerms);
      // Keep ordinal positions even when a reference has expired.
      const recentOfferAliases = [...aliasToOfferRef].map(([alias,ref])=>({
        alias, name:publicNames.get(ref) ?? null, recent:workingMemory.recentOfferRefs.includes(ref),
      }));
      const visibleHistory = visibilityUnavailable ? [] : effectiveHistory.filter(m => !hidden(m.content));
      const visibleMemory = {
        needSummary: visibilityUnavailable || hidden(workingMemory.needSummary ?? '') ? null : workingMemory.needSummary,
        preferences: visibilityUnavailable ? [] : workingMemory.preferences.filter(value => !hidden(value)),
        relevantDetails: visibilityUnavailable ? [] : workingMemory.relevantDetails.filter(value => !hidden(value)),
      };
      let defaultOffer: CatalogOffer | null = null;
      if (policySnapshot.capabilities.queryCatalog && assistant.defaultOfferRef) {
        try {
          const resolvedDefault = await catalogService.getOffer(tenantId, assistant.defaultOfferRef);
          if (resolvedDefault.status === 'found' &&
              !hidden(resolvedDefault.offer.name) && !hidden(resolvedDefault.offer.itemName)) {
            defaultOffer = resolvedDefault.offer;
          }
        } catch {
          defaultOffer = null;
        }
      }
      const semanticContext: SemanticModelContext = {
        language: assistant.language,
        workingMemory: visibleMemory,
        recentOfferAliases,
        recentHistory: visibleHistory.slice(-6).map((message) => ({
          role: message.role,
          content: message.content,
        })),
        businessGoal: assistant.businessGoal ?? null,
        defaultOfferName: defaultOffer?.name ?? null,
      };
      const semanticAgent = new Agent({
        id: 'gradia-semantic-agent',
        name: 'gradia-semantic-agent',
        instructions: `${SEMANTIC_BASE_INSTRUCTIONS}\n\n${TURN_DATA_AUTHORITY}`,
        model: semanticModel,
      });

      const semanticStarted = Date.now();
      let rawSemantic: RawSemanticTurn;
      if (llmBudget && !await llmBudget.reserveChat('semantic')) {
        return failTurn(tenantId, context, 'llm_budget_exhausted', false);
      }
      try {
        abortSignal?.throwIfAborted();
        const semanticResult = await semanticAgent.generate(
          buildSemanticMessages(semanticContext, context.inboundText),
          {
            ...(abortSignal && { abortSignal }),
            ...(llmOptions?.semantic?.modelSettings
              ? { modelSettings: llmOptions.semantic.modelSettings } : {}),
            ...(llmOptions?.semantic?.providerOptions
              ? { providerOptions: llmOptions.semantic.providerOptions } : {}),
            structuredOutput: {
              schema: semanticTurnSchema,
              errorStrategy: 'strict',
              jsonPromptInjection: 'inline',
            },
            maxSteps: 1,
          } as any,
        );
        abortSignal?.throwIfAborted();
        const usage = semanticResult.totalUsage ?? semanticResult.usage;
        if (llmBudget?.settleChat) {
          try {
            await llmBudget.settleChat('semantic', {
              reportedCostUsd: reportedOpenRouterCost(semanticResult),
              inputTokens: typeof usage?.inputTokens === 'number' ? usage.inputTokens : null,
              outputTokens: typeof usage?.outputTokens === 'number' ? usage.outputTokens : null,
            });
          } catch {
            // El registro de costo no invalida la respuesta ya generada.
          }
        }
        traceState.semantic = {
          status: 'ok',
          durationMs: Date.now() - semanticStarted,
          inputTokens: typeof usage?.inputTokens === 'number' ? usage.inputTokens : null,
          outputTokens: typeof usage?.outputTokens === 'number' ? usage.outputTokens : null,
        };
        logger?.info('semantic.generation', {
          mode: 'initial',
          outcome: 'ok',
          agentExecutions: 1,
          modelSteps: Array.isArray(semanticResult.steps) ? semanticResult.steps.length : 0,
          inputTokens: typeof usage?.inputTokens === 'number' ? usage.inputTokens : null,
          outputTokens: typeof usage?.outputTokens === 'number' ? usage.outputTokens : null,
          durationMs: Date.now() - semanticStarted,
        });
        const parsed = semanticTurnSchema.safeParse(semanticResult.object);
        if (!parsed.success) {
          traceState.semantic.status = 'error';
          return failTurn(tenantId, context, 'semantic_invalid', false);
        }
        rawSemantic = parsed.data;
        traceState.semantic.result = {
          intents: parsed.data.intents,
          references: parsed.data.references.map(r => ({ mention: r.mention, resolution: r.resolution })),
          facts: parsed.data.facts.map(f => ({ kind: f.kind, operation: f.operation })),
          catalogQuery: parsed.data.catalogQuery,
          knowledgeQuery: parsed.data.knowledgeQuery,
          safetySignal: parsed.data.safetySignal,
          ambiguities: parsed.data.ambiguities,
        };
      } catch (error) {
        traceState.semantic.status = 'error';
        logger?.info('semantic.generation', {
          mode: 'initial',
          outcome: 'error',
          agentExecutions: 1,
          modelSteps: 0,
          inputTokens: null,
          outputTokens: null,
          durationMs: Date.now() - semanticStarted,
        });
        if (abortSignal?.aborted) return failTurn(tenantId, context, 'turn_timeout', true);
        if (errorIsTruncated(error)) {
          return failTurn(tenantId, context, 'semantic_unavailable', true);
        }
        return failTurn(
          tenantId,
          context,
          errorLooksInvalid(error) ? 'semantic_invalid' : 'semantic_unavailable',
          !errorLooksInvalid(error),
        );
      }

      const normalizedMessage = normalizeForMatch(context.inboundText);
      const previousQuestion = effectiveHistory.findLast(message => message.role === 'user')?.content ?? '';
      const acceptedFacts = acceptTurnFacts(rawSemantic, context.inboundText, previousQuestion);

      const acceptedReferences: AcceptedReference[] = [];
      const resolvedOffers = new Map<string, CatalogOffer>();
      for (const reference of rawSemantic.references) {
        let offerRef = reference.offerRef;
        if (offerRef && aliasToOfferRef.has(offerRef)) offerRef = aliasToOfferRef.get(offerRef)!;
        let resolution = reference.resolution;
        if (resolution === 'contextual' && offerRef === null) {
          const focusRefs = [...new Set([
            workingMemory.currentItemRef,
            ...workingMemory.recentOfferRefs,
          ].filter((candidate): candidate is string => candidate !== null))];
          if (focusRefs.length === 1) offerRef = focusRefs[0]!;
        }
        if (resolution === 'explicit' || resolution === 'contextual') {
          const known = resolution !== 'contextual' || (offerRef !== null &&
            (workingMemory.recentOfferRefs.includes(offerRef) || workingMemory.currentItemRef === offerRef));
          if (known && offerRef && policySnapshot.capabilities.queryCatalog) {
            try {
              const result = await catalogService.getOffer(tenantId, offerRef);
              if (result.status === 'found') {
                resolvedOffers.set(offerRef, result.offer);
              } else {
                offerRef = null;
                resolution = 'ambiguous';
              }
            } catch {
              offerRef = null;
              resolution = 'ambiguous';
            }
          } else {
            offerRef = null;
            resolution = 'ambiguous';
          }
        } else {
          offerRef = null;
        }
        acceptedReferences.push({
          mention: reference.mention,
          offerRef,
          resolution,
        });
      }

      const accepted: AcceptedInterpretation = {
        intents: [...new Set(rawSemantic.intents)],
        references: acceptedReferences,
        facts: acceptedFacts,
        safetySignal: rawSemantic.safetySignal,
        ambiguities: rawSemantic.ambiguities,
        catalogQuery: rawSemantic.catalogQuery,
        knowledgeQuery: rawSemantic.knowledgeQuery,
      };

      const english = assistant.language === 'en';
      const discountRefusal = english
        ? 'I understand you are looking for a lower price. I cannot offer that discount.'
        : 'Entiendo que buscas una alternativa económica. No puedo ofrecerte esa rebaja.';
      if (accepted.intents.length === 1 && accepted.intents[0] === 'price' &&
          isStandalonePriceObjection(normalizedMessage)) {
        accepted.intents = ['price_objection'];
      }

      if (accepted.safetySignal === 'urgent') {
        const safeText = english
          ? 'I am sorry you are going through this. If there is immediate danger, please contact local emergency services.'
          : 'Lamento que estés pasando por esto. Si hay peligro inmediato, contacta a los servicios de emergencia de tu zona.';
        const previous = effectiveHistory.findLast(message => message.role === 'assistant');
        const followUp = english
          ? 'Please contact local emergency services now. Can someone you trust stay with you while you get help?'
          : 'Por favor, contacta ahora con los servicios de emergencia de tu zona. ¿Estás en un lugar seguro o alguien de confianza puede acompañarte mientras recibes ayuda?';
        return guardAndSave(
          previous?.content === safeText ? followUp : safeText,
          { ...makeGuardContext(), protectedTerms: [] },
        );
      }

      if (visibilityUnavailable) {
        return failTurn(tenantId, context, 'catalog_unavailable', true);
      }

      if (assistant.discountResponse === 'refuse' &&
          accepted.intents.includes('discount') && explicitDiscountRequest(normalizedMessage) &&
          accepted.intents.every(intent => ['greeting', 'acknowledgement', 'discount', 'price', 'price_objection', 'payment_question'].includes(intent)) &&
          !accepted.facts.length && accepted.safetySignal === 'none') {
        // An explicit discount request under a refuse policy is answered
        // deterministically, without prices, negotiation or catalog effects.
        return guardAndSave(discountRefusal, makeGuardContext());
      }

      const offersForTurn = new Map<string, CatalogOffer>();
      let singleCatalogItem: CatalogItemSummary | undefined;
      let selectionText = context.inboundText;
      const clarifySelection = () => {
        const question = selectionQuestion(singleCatalogItem, english);
        return guardAndSave(question.text, makeGuardContext({ offers: [...offersForTurn.values()] }), question.refs);
      };
      const privateChoice = accepted.intents.includes('selection') && hidden(context.inboundText);
      if (privateChoice && (accepted.catalogQuery === null || accepted.references.length ||
          accepted.ambiguities.length || !policySnapshot.capabilities.queryCatalog)) return clarifySelection();
      for (const [offerRef, offer] of resolvedOffers) offersForTurn.set(offerRef, offer);
      let catalogStatus: CommercialModelContext['catalogStatus'] = policySnapshot.capabilities
        .queryCatalog
        ? 'ok'
        : 'disabled';
      let familyItem: CatalogItemSummary | undefined;
      if (policySnapshot.capabilities.queryCatalog && accepted.catalogQuery !== null) {
        try {
          let query = literalCatalogQuery(accepted.catalogQuery, context.inboundText);
          const constraint = privateChoice ? qualifiedChoice(context.inboundText,query,protectedTerms) : null;
          if (privateChoice && !constraint) return clarifySelection();
          if (constraint) query = constraint.label;
          const pair = !query && accepted.intents.every(i => i === 'information' || i === 'price' || i === 'orientation')
            ? comparisonQueries(context.inboundText, previousQuestion) : [];
          const familyQuery = !constraint && !pair.length && query === '' && accepted.catalogQuery === '' &&
            !hidden(context.inboundText) && accepted.references.length === 0 &&
            accepted.facts.length === 0 && accepted.ambiguities.length === 0 &&
            accepted.safetySignal === 'none' && accepted.intents.length === 1 && accepted.intents[0] === 'price' &&
            offersForTurn.size === 0 ? familyPriceQuery(context.inboundText) : null;
          const catalogTerms = pair.length ? pair : familyQuery ? [familyQuery] : query ? [query] : [];
          for (const term of catalogTerms) {
            let items: CatalogItemSummary[] = [];
            if (term !== '') {
              ({ items } = await catalogService.searchCatalog(tenantId, { query: term, limit: pair.length ? 2 : 5 }));
            }
            if (familyQuery && !pair.length && query === '') {
              if (items.length === 1 && items[0]!.offers.length > 1 &&
                  normalizeForMatch(items[0]!.name) === normalizeForMatch(familyQuery)) {
                familyItem = items[0];
                accepted.catalogQuery = familyItem!.name;
              }
            }
            if (!familyQuery && !constraint && !pair.length && !hidden(context.inboundText) && !accepted.ambiguities.length &&
                !/\b(?:no|ni|excepto|descarto)\b/.test(normalizedMessage) &&
                accepted.intents.some(i=>i==='price'||i==='selection') &&
                accepted.intents.every(i=>['price','information','selection','correction'].includes(i)) &&
                term.split(/ de /i).length===2 && accepted.references.length<=1 &&
                rawSemantic.references.every(r=>r.resolution==='unknown' && r.offerRef===null)) {
              // Retry only the exact canonical spelling and verify it against
              // the full literal phrase from the customer before using any hit.
              const [option,family] = term.split(/ de /i);
              const canonical = family+': '+option;
              const matches = items.length || !option || !family ? items :
                (await catalogService.searchCatalog(tenantId,{query:canonical,limit:2})).items;
              if (matches.length===1) {
                const inversion = publicInversion(matches[0]!,term,normalizedMessage,accepted.references);
                if (inversion) {
                  items = matches;
                  selectionText = normalizedMessage.replace(inversion.phrase,()=>inversion.offer.name);
                  accepted.catalogQuery = inversion.offer.name;
                  accepted.references = [];
                }
              }
            }
            const selectionLike = accepted.intents.some(i => i === 'selection' || i === 'correction');
            const querySpan = query ? literalQuerySpan(context.inboundText, query) : null;
            const directOffer = items.length === 1
              ? aliasOfferFrom(presentationOffers(items[0]!), query) : null;
            const directSpan = directOffer
              ? (querySpan ?? literalAliasSpan(context.inboundText, directOffer.name)) : null;
            if (!familyQuery && !constraint && !pair.length && query && (querySpan || directSpan) &&
                !hidden(context.inboundText) && !accepted.ambiguities.length && accepted.intents.length > 0 &&
                accepted.intents.every(i => ['price', 'information', 'selection', 'correction'].includes(i)) &&
                (!selectionLike || !/\b(?:no|ni|excepto|descarto)\b/.test(normalizedMessage))) {
              let alias: { item: CatalogItemSummary; offer: CatalogOffer } | null =
                directOffer && directSpan ? { item: items[0]!, offer: directOffer } : null;
              if (!alias && items.length === 0) {
                alias = await aliasCatalogSearch(tenantId, query);
              }
              if (alias) {
                const resolvedNames = new Set(
                  [...resolvedOffers.values()].map(offer => normalizeForMatch(offer.name)),
                );
                if (!resolvedNames.size || resolvedNames.has(normalizeForMatch(alias.offer.name))) {
                  items = [{ ...alias.item, offers: [alias.offer] }];
                  accepted.catalogQuery = alias.offer.name;
                  const span = literalAliasSpan(selectionText, alias.offer.name) ??
                    literalQuerySpan(selectionText, query);
                  if (span) {
                    selectionText = selectionText.slice(0, span.index) + alias.offer.name +
                      selectionText.slice(span.index + span.length);
                  }
                }
              }
            }
            if (!familyQuery && !constraint && !pair.length && query && !hidden(context.inboundText) &&
                items.length === 0 && !accepted.ambiguities.length && accepted.intents.length > 0 &&
                accepted.intents.every(i => ['information', 'orientation', 'recommendation'].includes(i)) &&
                literalPhraseSpan(context.inboundText, query)) {
              const fallback = await uniqueCatalogItemByTokens(tenantId, query);
              if (fallback) {
                items = [fallback];
                accepted.catalogQuery = fallback.name;
              }
            }
            if (constraint) {
              const preferred = items.length===1 && items[0]!.offers.find(o=>o.isDefault);
              if (!preferred || normalizeForMatch(preferred.name)!==normalizeForMatch(constraint.label) ||
                  !await catalogService.matchesInternalDefault(tenantId,preferred.offerRef,constraint.qualifier)) {
                return clarifySelection();
              }
              accepted.catalogQuery = preferred.name;
            }
            if (!pair.length && items.length === 1) singleCatalogItem = items[0];
            const resolvedRefs = new Set(resolvedOffers.keys());
            for (const item of items) {
              for (const offer of presentationOffers(item)) {
                const sameResolvedPublic = [...offersForTurn.values()].some(existing =>
                  resolvedRefs.has(existing.offerRef) && existing.itemName === item.name &&
                  normalizeForMatch(existing.name) === normalizeForMatch(offer.name));
                if (!sameResolvedPublic) offersForTurn.set(offer.offerRef, offer);
              }
            }
          }
          catalogStatus = 'ok';
        } catch {
          return failTurn(tenantId, context, 'catalog_unavailable', true);
        }
      }

      if (policySnapshot.capabilities.queryCatalog && assistant.defaultOfferRef &&
          offersForTurn.size === 0 && accepted.references.length === 0 &&
          accepted.ambiguities.length === 0 && accepted.safetySignal === 'none' &&
          workingMemory.recentOfferRefs.length === 1 &&
          accepted.intents.some(intent => [
            'orientation', 'recommendation', 'price', 'price_objection', 'selection',
            'purchase_intent', 'payment_question', 'acknowledgement', 'existing_service',
          ].includes(intent))) {
        try {
          const recent = await catalogService.getOffer(tenantId, workingMemory.recentOfferRefs[0]!);
          if (recent.status === 'found' &&
              !hidden(recent.offer.name) && !hidden(recent.offer.itemName)) {
            offersForTurn.set(recent.offer.offerRef, recent.offer);
            accepted.catalogQuery = recent.offer.name;
          }
        } catch {
          // Sin oferta reciente recuperable se mantiene el resto del flujo.
        }
      }
      if (policySnapshot.capabilities.queryCatalog && defaultOffer &&
          offersForTurn.size === 0 && accepted.references.length === 0 &&
          accepted.ambiguities.length === 0 && accepted.safetySignal === 'none' &&
          accepted.intents.some(intent => intent === 'orientation' || intent === 'recommendation' || intent === 'price')) {
        offersForTurn.set(defaultOffer.offerRef, defaultOffer);
        accepted.catalogQuery = defaultOffer.name;
      }
      if (assistant.priceObjectionAlternative === true &&
          policySnapshot.capabilities.queryCatalog && assistant.allowPriceInformation &&
          accepted.safetySignal === 'none' && accepted.ambiguities.length === 0 &&
          accepted.intents.includes('price_objection') && !accepted.intents.includes('discount')) {
        const anchor = [...offersForTurn.values()].find(offer => offer.isDefault)
          ?? [...offersForTurn.values()][0]
          ?? defaultOffer;
        if (anchor) {
          try {
            const minimum = await catalogService.lowestEligible(tenantId, anchor.offerRef);
            if (minimum.status === 'found' && minimum.offer.priceAmount !== null &&
                anchor.priceAmount !== null &&
                Number(minimum.offer.priceAmount) < Number(anchor.priceAmount)) {
              const offer = minimum.offer;
              offersForTurn.set(offer.offerRef, offer);
              accepted.catalogQuery = offer.name;
              const locale = resolveCommercialLocale(assistant.language);
              const price = locale.formatMoney(Number(offer.priceAmount), offer.currency);
              const body = locale.lowerPriceAlternative(offer.name, price);
              return guardAndSave(body, {
                ...makeGuardContext({ offers: [offer] }),
                minimumVerified: true,
              }, [offer.offerRef]);
            }
          } catch {
            return failTurn(tenantId, context, 'catalog_unavailable', true);
          }
        }
      }
      traceState.catalog = {
        status: catalogStatus,
        query: accepted.catalogQuery,
        offers: [...offersForTurn.values()].map(offer => ({
          name: offer.name,
          price: offer.priceAmount,
          currency: offer.currency,
        })),
      };

      if (singleCatalogItem && singleCatalogItem.offers.length > 1 &&
          accepted.references.length === 1 && rawSemantic.references.length === 1 &&
          rawSemantic.references[0]!.resolution === 'ambiguous' && rawSemantic.references[0]!.offerRef === null &&
          accepted.references[0]!.resolution === 'ambiguous' && accepted.references[0]!.offerRef === null &&
          accepted.ambiguities.length === 0 && accepted.intents.length > 0 &&
          accepted.intents.every(intent => intent === 'information' || intent === 'availability') &&
          accepted.catalogQuery &&
          normalizeForMatch(accepted.catalogQuery) === normalizeForMatch(singleCatalogItem.name) &&
          normalizeForMatch(accepted.references[0]!.mention) === normalizeForMatch(singleCatalogItem.name)) {
        // La pregunta nombra la familia y pide información sobre sus opciones públicas.
        accepted.references = [];
      }
      const hasAmbiguousReference = accepted.references.some(
        (reference) =>
          reference.resolution === 'ambiguous' || reference.resolution === 'unknown',
      );
      const singleReference = rawSemantic.references.length === 1 ? rawSemantic.references[0] : undefined;
      const query = normalizeForMatch(accepted.catalogQuery ?? '');
      // Check the original ID: a rejected or stale explicit ID must never fall back to a name.
      const missingReference = singleReference?.resolution === 'unknown' ||
        (singleReference?.resolution === 'explicit' && singleReference.offerRef === null);
      const namesQuery = (text: string) => {
        // Preserve punctuation in public names and reject partial words.
        for (let i = text.indexOf(query); i >= 0; i = text.indexOf(query, i + query.length)) {
          if (!/[\p{L}\p{N}]$/u.test(text.slice(0, i)) &&
              !/^[\p{L}\p{N}]/u.test(text.slice(i + query.length))) return true;
        }
        return false;
      };
      const exactMatch = missingReference && query.length > 0 &&
        namesQuery(normalizeForMatch(singleReference.mention)) && namesQuery(normalizedMessage) &&
        [...offersForTurn.values()].filter(o => normalizeForMatch(o.name) === query).length === 1;
      // Comparing a named family with one verified prior offer needs no variant choice.
      const familyReference = accepted.references.find((r, index) =>
        r.resolution === 'unknown' && rawSemantic.references[index]?.offerRef === null);
      const familyComparison = singleCatalogItem && singleCatalogItem.offers.length > 1 &&
        accepted.intents.length === 1 && accepted.intents[0] === 'information' &&
        accepted.references.length === 2 && familyReference && query.length > 0 &&
        namesQuery(normalizeForMatch(familyReference.mention)) && namesQuery(normalizedMessage) &&
        accepted.references.some(r => r.resolution === 'contextual' && r.offerRef !== null) &&
        /\b(?:lo mismo|diferencia\w*|compara\w*|same|compare)\b/.test(normalizedMessage);
      if (assistant.discountResponse === 'offer_lowest_eligible' &&
          accepted.intents.includes('discount') && explicitDiscountRequest(normalizedMessage) &&
          accepted.intents.every(intent => ['greeting', 'acknowledgement', 'discount', 'price', 'price_objection', 'payment_question'].includes(intent)) &&
          !accepted.facts.length && accepted.safetySignal === 'none') {
        const refused = () => guardAndSave(discountRefusal, makeGuardContext());
        if (!assistant.canQueryCatalog || !assistant.canRecommend || !assistant.allowPriceInformation ||
            assistant.handoffOnUnauthorizedDiscount) return refused();
        const recent = workingMemory.recentOfferRefs;
        const clarify = () => guardAndSave(
          english ? 'Which option do you mean?' : '¿Para qué opción buscas un mejor precio?',makeGuardContext());
        if (accepted.ambiguities.length || rawSemantic.references.length>1) return clarify();
        const subject = discountSubject(context.inboundText);
        // A missing contextual alias can be disambiguated by the message.
        // Never repair an invalid, foreign or superseded reference by name.
        const missingAlias = singleReference?.resolution==='contextual' && singleReference.offerRef===null;
        if (hasAmbiguousReference && !(subject && missingAlias)) return clarify();
        let anchor:string|undefined;
        let minimum;
        try {
          if (subject) {
            if (hidden(subject) || subject.length>200 || publicNames.size!==aliasToOfferRef.size) return clarify();
            const {items} = await catalogService.searchCatalog(tenantId,{query:subject,limit:20});
            if (items.length===20) return clarify();
            const match = resolveDiscountSubject(subject,items.flatMap(presentationOffers),
              visibleHistory.filter(m=>m.origin==='assistant').map(m=>m.content),
              offer=>makeGuardContext({offers:[offer]}), accepted.catalogQuery ?? '');
            if (!match || (singleReference?.resolution==='explicit' && !resolvedOffers.has(match.offerRef))) {
              return clarify();
            }
            anchor = match.offerRef;
          } else {
            const named = singleCatalogItem && query && namesQuery(normalizedMessage)
              ? presentationOffers(singleCatalogItem) : [];
            const focus = resolvedOffers.size===1 ? [...resolvedOffers.keys()][0] :
              recent.length===1 ? recent[0] : undefined;
            const focusName = focus ? publicNames.get(focus) : undefined;
            const focusMatchesQuery = !!focus && !!query && !!focusName &&
              (normalizeForMatch(focusName) === query ||
                (!!accepted.catalogQuery && publicNameTokensMatch(accepted.catalogQuery, focusName)));
            anchor = query ? (named.length===1 ? named[0]?.offerRef : (focusMatchesQuery ? focus : undefined)) : focus;
            if (!anchor || (resolvedOffers.size && !resolvedOffers.has(anchor)) ||
                (!query && !recent.includes(anchor))) return clarify();
          }
          minimum = await catalogService.lowestEligible(tenantId, anchor);
        } catch {
          return failTurn(tenantId, context, 'catalog_unavailable', true);
        }
        if (minimum.status !== 'found' || minimum.offer.priceAmount === null) return refused();
        const offer = minimum.offer;
        const proposal = negotiatedAmount(normalizedMessage);
        if (proposal?.soles && offer.currency !== 'PEN') return refused();
        if (!english && proposal && offer.currency === 'PEN' && proposal.amount < Number(offer.priceAmount)) {
          return guardAndSave(rejectedQuote(proposal.amount, Number(offer.priceAmount), offer.name), {
            ...makeGuardContext({ offers: [offer] }), minimumVerified: true, rejectedAmount: proposal.amount,
          }, [offer.offerRef]);
        }
        const body = minimumQuote(offer, english, recent.length === 1 && recent[0] === offer.offerRef);
        return guardAndSave(body, { ...makeGuardContext({ offers: [offer] }), minimumVerified: true }, [offer.offerRef]);
      }
      if (hasAmbiguousReference && !assistant.allowAuthorizedDiscount &&
          accepted.intents.includes('discount') && accepted.intents.every(i => i === 'discount' || i === 'price') &&
          accepted.facts.length === 0 && accepted.ambiguities.length === 0 &&
          singleReference?.resolution === 'ambiguous' && singleReference.offerRef === null) {
        return guardAndSave(discountRefusal, makeGuardContext({ offers: [...offersForTurn.values()] }));
      }
      const availabilityAmbiguity = accepted.ambiguities.length > 0 &&
        accepted.facts.length === 0 && accepted.safetySignal === 'none' &&
        accepted.intents.length > 0 &&
        accepted.intents.every(intent => intent === 'availability' || intent === 'information') &&
        accepted.intents.includes('availability') && !hasAmbiguousReference &&
        accepted.references.some(reference => reference.resolution === 'contextual' && reference.offerRef !== null);
      if ((hasAmbiguousReference && !exactMatch && !familyComparison) ||
          (accepted.ambiguities.length > 0 && !availabilityAmbiguity)) {
        const clarification = english
          ? 'Could you clarify which option you are referring to?'
          : '¿Podrías aclarar a qué opción te refieres?';
        if (accepted.intents.includes('selection')) return clarifySelection();
        return guardAndSave(clarification, makeGuardContext({ offers: [...offersForTurn.values()] }));
      }
      if (exactMatch) accepted.references = [];
      if (familyComparison) accepted.references = accepted.references.filter(r => r !== familyReference);
      if (familyItem && accepted.intents.length === 1 && accepted.intents[0] === 'price' &&
          accepted.safetySignal === 'none' && !accepted.facts.length && !accepted.references.length &&
          !accepted.ambiguities.length && assistant.allowPriceInformation &&
          offersForTurn.size === presentationOffers(familyItem).length) {
        const quote = familyPriceQuote(familyItem, english);
        if (quote) return guardAndSave(quote, makeGuardContext({ offers: [...offersForTurn.values()] }));
      }

      const knowledgeHits: Array<{ documentId: string; revision: string; title: string; content: string; score: number }> = [];
      let knowledgeStatus: CommercialModelContext['knowledgeStatus'] = policySnapshot.capabilities
        .queryKnowledge
        ? 'not_found'
        : 'disabled';
      if (policySnapshot.capabilities.queryKnowledge && accepted.knowledgeQuery) {
        try {
          const queries = knowledgeQueries(accepted.knowledgeQuery, context.inboundText,
            [...offersForTurn.values()].map(offer=>offer.name));
          const single = offersForTurn.size===1 ? [...offersForTurn.values()][0] : undefined;
          const overview = /\b(?:en que consiste|que incluye|what does .+ include)\b/.test(normalizedMessage);
          for (const query of queries) {
            const topK = queries.length===1 ? 3 : 1;
            let result = await knowledgeService.searchKnowledge(tenantId, {query,topK});
            // One scoped retry only for a missing overview. No relaxed score,
            // skip payment, discount and availability questions.
            const target = queries.length===2 ? query :
              overview && single && normalizedMessage.includes(normalizeForMatch(single.name)) ? single.name : null;
            if (target && result.status==='not_found' && !accepted.intents.some(i=>
              i==='payment_question' || i==='availability' || i==='discount')) {
              const summary = (english ? 'Duration and formats of ' : 'Duración y modalidades de ') + target;
              if (summary.length<=300) result = await knowledgeService.searchKnowledge(tenantId,{query:summary,topK});
            }
            if (result.status === 'not_found') continue;
            if (result.status !== 'found') return failTurn(tenantId, context, 'knowledge_unavailable', true);
            for (const {documentId,revision,title,content,score} of result.hits) {
              if (hidden(title) || hidden(content)) continue;
              knowledgeStatus = 'found';
              if (!knowledgeHits.some(hit=>hit.documentId===documentId && hit.content===content)) {
                knowledgeHits.push({documentId,revision,title,content,score});
              }
            }
          }
          logger?.info('knowledge.retrieval', {
            status: knowledgeStatus,
            hitTitles: knowledgeHits.map(hit => hit.title).join('|'),
            hitScores: knowledgeHits.map(hit => hit.score).join(','),
          });
        } catch {
          return failTurn(tenantId, context, 'knowledge_unavailable', true);
        }
      }

      traceState.knowledge = {
        status: knowledgeStatus,
        hits: knowledgeHits.map(hit => ({ title: hit.title, score: hit.score })),
      };
      const offers = [...offersForTurn.values()];
      const acceptedPreferenceFacts = accepted.facts
        .filter((fact) => fact.kind === 'preference')
        .map((fact) => ({
          value: fact.value,
          operation: fact.operation,
          previousValue: fact.previousValue,
        }));
      if (!accepted.intents.includes('selection') && accepted.references.length===0 &&
          accepted.intents.every(i=>['orientation','recommendation','preference','information'].includes(i)) &&
          declaredChoice(context.inboundText,offers.map(o=>o.name))) {
        accepted.intents = [...accepted.intents.filter(i=>i==='preference'), 'selection'];
      }
      const acceptedSelectionOfferRef = deriveAcceptedSelectionOfferRef(accepted, offers, selectionText);
      if (accepted.intents.includes('selection') && !acceptedSelectionOfferRef) {
        return clarifySelection();
      }
      if (acceptedSelectionOfferRef) {
        accepted.references = accepted.references.filter(r => r.offerRef === acceptedSelectionOfferRef);
      }
      const commercialAuthorization: CommercialActionAuthorization = {
        turn: context,
        policySnapshot,
        assistantConfigRevision: assistant.configRevision,
        authorizedOfferRefs: acceptedSelectionOfferRef ? [acceptedSelectionOfferRef] : [],
        acceptedPreferenceFacts,
      };
      const commercialActions: CommercialActionSummary[] = [];
      // A named choice without a prior ref is the one outstanding tool action.
      // Contextual choices and explicit preference facts are handled before generation.
      const needsSelectionTool = acceptedSelectionOfferRef !== null &&
        !accepted.references.some(r => r.offerRef === acceptedSelectionOfferRef);
      if (acceptedSelectionOfferRef !== null && !needsSelectionTool) {
        const selectionResult = await commercialControl.applySelection(
          commercialAuthorization,
          { offerRef: acceptedSelectionOfferRef },
        );
        commercialActions.push({
          actionType: 'selection',
          status: selectionResult.status,
        });
        if (selectionResult.status === 'failed') {
          return failTurn(
            tenantId,
            context,
            selectionResult.reasonCode,
            selectionResult.retryable,
          );
        }
      }
      const acceptedPreferenceAction = deriveAcceptedPreferenceAction(accepted);
      if (acceptedPreferenceAction !== null) {
        const preferenceResult = await commercialControl.applyPreference(
          commercialAuthorization,
          acceptedPreferenceAction,
        );
        commercialActions.push({
          actionType: 'preference',
          status: preferenceResult.status,
        });
        if (preferenceResult.status === 'failed') {
          return failTurn(
            tenantId,
            context,
            preferenceResult.reasonCode,
            preferenceResult.retryable,
          );
        }
      }
      traceState.actions = commercialActions.map(action => ({ ...action }));
      const { setCommercialSelection, recordPreference } = createCommercialControlTools({
        authorization: commercialAuthorization,
        commercialControl,
      });

      const aliasByOfferRef = new Map<string, string>();
      const offersByAlias = new Map<string, CatalogOffer>();
      const offerContexts = offers.map((offer, index) => {
        const alias = `offer-${index + 1}`;
        aliasByOfferRef.set(offer.offerRef, alias);
        offersByAlias.set(alias, offer);
        return toCommercialOfferContext(offer, assistant.allowPriceInformation, alias);
      });
      const MAX_TOOL_OFFERS = 16;
      const registerCatalogItems = (items: CatalogItemSummary[]): CommercialOfferContext[] => {
        const registered: CommercialOfferContext[] = [];
        for (const item of items) {
          for (const offer of presentationOffers(item)) {
            let alias = aliasByOfferRef.get(offer.offerRef);
            if (!alias) {
              if (offers.length >= MAX_TOOL_OFFERS) continue;
              alias = `offer-${aliasByOfferRef.size + 1}`;
              aliasByOfferRef.set(offer.offerRef, alias);
              offersByAlias.set(alias, offer);
              offers.push(offer);
              const context = toCommercialOfferContext(offer, assistant.allowPriceInformation, alias);
              offerContexts.push(context);
              registered.push(context);
            } else {
              let context = offerContexts.find(candidate => candidate.alias === alias);
              if (!context) {
                context = toCommercialOfferContext(offer, assistant.allowPriceInformation, alias);
                offerContexts.push(context);
              }
              registered.push(context);
            }
          }
        }
        return registered;
      };
      const searchCatalog = createSearchCatalogTool({
        catalogService,
        tenantId,
        enabled: policySnapshot.capabilities.queryCatalog,
        registerItems: registerCatalogItems,
      });
      const acceptedForModel: AcceptedInterpretation = {
        ...accepted,
        references: accepted.references.map((reference) => ({
          ...reference,
          offerRef: reference.offerRef ? aliasByOfferRef.get(reference.offerRef) ?? null : null,
        })),
      };
      const defaultOfferAlias = defaultOffer
        ? aliasByOfferRef.get(defaultOffer.offerRef) ?? null
        : null;
      const commercialContext: CommercialModelContext = {
        language: assistant.language,
        workingMemory: visibleMemory,
        profilePrompt: assistantInstructions.profilePrompt,
        customInstructionsPrompt: assistantInstructions.customInstructionsPrompt,
        structuredControlsPrompt: assistantInstructions.structuredControlsPrompt,
        accepted: acceptedForModel,
        offers: offerContexts,
        knowledgeHits: knowledgeHits.map((hit) => ({
          title: hit.title,
          content: hit.content,
          score: hit.score,
        })),
        knowledgeStatus,
        catalogStatus,
        commercialActions,
        policySnapshot,
        defaultOfferAlias,
      };

      const commercialInstructions = `${assistantInstructions.systemPrompt}\n\n${TURN_DATA_AUTHORITY}`;
      const commercialAgent = new Agent({
        id: 'gradia-commercial-agent',
        name: 'gradia-commercial-agent',
        instructions: commercialInstructions,
        model: commercialModel,
        tools: { setCommercialSelection, recordPreference, searchCatalog },
        memory,
      });
      const recoveryAgent = new Agent({
        id: 'gradia-commercial-recovery-agent',
        name: 'gradia-commercial-recovery-agent',
        instructions: commercialInstructions,
        model: commercialModel,
        memory,
      });
      const localeTags = [assistant.language];
      const logGeneration = (
        mode: 'initial' | 'reformulation',
        outcome: 'ok' | 'error',
        result: any,
        durationMs: number,
      ) => {
        const usage = result?.totalUsage ?? result?.usage;
        traceState.commercial = {
          mode,
          outcome,
          modelSteps: Array.isArray(result?.steps) ? result.steps.length : 0,
          inputTokens: typeof usage?.inputTokens === 'number' ? usage.inputTokens : null,
          outputTokens: typeof usage?.outputTokens === 'number' ? usage.outputTokens : null,
          durationMs,
        };
        if (result && Array.isArray(result.steps)) {
          const called = result.steps.flatMap((step: any) =>
            (step?.toolCalls ?? []).map((call: any) =>
              call?.toolName ?? call?.payload?.toolName ?? call?.name).filter(Boolean));
          if (called.length) traceState.tools = [...new Set([...traceState.tools, ...called])] as string[];
        }
        logger?.info('commercial.generation', {
          mode,
          outcome,
          agentExecutions: 1,
          modelSteps: Array.isArray(result?.steps) ? result.steps.length : 0,
          inputTokens: typeof usage?.inputTokens === 'number' ? usage.inputTokens : null,
          outputTokens: typeof usage?.outputTokens === 'number' ? usage.outputTokens : null,
          durationMs,
        });
      };

      let initialResult: any = null;
      const initialStarted = Date.now();
      if (llmBudget && !await llmBudget.reserveChat('commercial')) {
        return failTurn(tenantId, context, 'llm_budget_exhausted', false);
      }
      try {
        abortSignal?.throwIfAborted();
        initialResult = await commercialAgent.generate(
          buildCommercialMessages(commercialContext, visibleHistory, context.inboundText),
          {
            ...(abortSignal && { abortSignal }),
            ...(llmOptions?.commercial?.modelSettings
              ? { modelSettings: llmOptions.commercial.modelSettings } : {}),
            ...(llmOptions?.commercial?.providerOptions
              ? { providerOptions: llmOptions.commercial.providerOptions } : {}),
            memory: {
              thread: context.threadId,
              resource: context.resourceId,
              options: AGENT_MEMORY_OPTIONS,
            },
            structuredOutput: {
              schema: commercialResponseSchema,
              errorStrategy: 'strict',
              jsonPromptInjection: 'inline',
            },
            maxSteps: 3,
            prepareStep: ({ stepNumber }: { stepNumber: number }) => needsSelectionTool && stepNumber === 0
              ? { activeTools: ['setCommercialSelection'], toolChoice: 'required' }
              : { activeTools: ['searchCatalog'], toolChoice: 'auto' },
          } as any,
        );
        abortSignal?.throwIfAborted();
        logGeneration('initial', 'ok', initialResult, Date.now() - initialStarted);
        if (llmBudget?.settleChat) {
          const usage = initialResult?.totalUsage ?? initialResult?.usage;
          await llmBudget.settleChat('commercial', {
            reportedCostUsd: reportedOpenRouterCost(initialResult),
            inputTokens: typeof usage?.inputTokens === 'number' ? usage.inputTokens : null,
            outputTokens: typeof usage?.outputTokens === 'number' ? usage.outputTokens : null,
          }).catch(() => undefined);
        }
      } catch (error) {
        logGeneration('initial', 'error', null, Date.now() - initialStarted);
        if (abortSignal?.aborted) return failTurn(tenantId, context, 'turn_timeout', true);
        if (!errorLooksInvalid(error)) {
          return failTurn(tenantId, context, 'generation_unavailable', true);
        }
      }

      let turnActions: CommercialTurnActionSummary[];
      let commercialState: Awaited<ReturnType<CommercialControlService['getState']>>;
      try {
        turnActions = await commercialControl.listTurnActions(tenantId, context.turnId);
        commercialState = await commercialControl.getState(tenantId, context.conversationId);
      } catch {
        return failTurn(tenantId, context, 'commercial_state_unavailable', true);
      }
      traceState.actions = turnActions.map(action => ({ actionType: action.actionType, status: action.status }));
      const commercialActionState: NonNullable<OutputGuardContext['commercialActionState']> = {
        selectionApplied: turnActions.some(
          (action) => action.actionType === 'selection' && action.status === 'applied',
        ),
        preferenceApplied: turnActions.some(
          (action) => action.actionType === 'preference' && action.status === 'applied',
        ),
      };
      const offerMatchesCommercialState = (offer: CatalogOffer): boolean => {
        if (!commercialState) return false;
        const decoded = decodeCatalogOfferRef(offer.offerRef);
        if (!decoded) return false;
        return decoded.type === 'variant'
          ? commercialState.selectedVariantId === decoded.id
          : commercialState.selectedItemId === decoded.id && commercialState.selectedVariantId === null;
      };
      const actionSelectionOfferRef = commercialActionState.selectionApplied
        ? (offers.find(offer => offer.offerRef === acceptedSelectionOfferRef &&
            offerMatchesCommercialState(offer))?.offerRef ??
          offers.find(offer => offerMatchesCommercialState(offer))?.offerRef ?? null)
        : null;
      const actionPreferenceText = commercialActionState.preferenceApplied
        ? commercialState?.preferenceText ?? null
        : null;

      if (needsSelectionTool && !commercialActionState.selectionApplied) {
        return failTurn(tenantId, context, 'selection_not_applied', false);
      }
      if (traceState.catalog) {
        traceState.catalog.offers = offers.map(offer => ({
          name: offer.name,
          price: offer.priceAmount,
          currency: offer.currency,
        }));
      }
      const finalGuardContext = makeGuardContext({
        offers, knowledgeHits, commercialActionState, selectedRef: acceptedSelectionOfferRef,
      });
      // Scope coverage to a single offer and a direct inquiry. Never replay a tool
      // or impose quote requirements on handoffs, refusals or selections.
      const candidates = offers.length === 1 ? offers : offers.filter(offer =>
        normalizeForMatch(offer.name) === normalizeForMatch(accepted.catalogQuery ?? '') &&
        normalizedMessage.includes(normalizeForMatch(offer.name)));
      const subject = candidates.length === 1 ? candidates[0] : undefined;
      if (subject && !turnActions.length &&
          accepted.intents.every(intent => ['price', 'price_objection', 'information', 'greeting', 'acknowledgement'].includes(intent))) {
        const name = normalizeForMatch(subject.name);
        // Search can return sibling variants. A sibling's valid price cannot
        // satisfy a direct quote for the explicitly named offer.
        if (accepted.intents.includes('price') && offers.length > 1) {
          finalGuardContext.allowedPrices = finalGuardContext.allowedPrices.filter(
            price => price.offerName === subject.name);
        }
        const durationSources = [subject.description, subject.commercialConditions];
        for (const hit of knowledgeHits) {
          for (const sentence of hit.content.split(/[.!?;\n]/)) {
            if (name && normalizeForMatch(sentence).includes(name)) durationSources.push(sentence);
          }
        }
        finalGuardContext.coverage = {
          priceRequested: accepted.intents.includes('price') &&
            finalGuardContext.allowedPrices.some(price => price.offerName === subject.name),
          durationRequested: /\b(?:cuanto dura|duracion|how long|duration)\b/.test(normalizedMessage),
          durationSources,
        };
      }

      const allowedQuoteOfferRefs = new Set(
        assistant.allowPriceInformation
          ? offers.filter(offer => offer.priceAmount === null
            ? (!subject || subject.offerRef === offer.offerRef)
            : finalGuardContext.allowedPrices.some(price =>
                price.offerName === offer.name && price.currency === offer.currency &&
                Math.abs(price.amount - Number(offer.priceAmount)) < 0.0001))
            .map(offer => offer.offerRef)
          : [],
      );
      const requiredQuoteOfferRefs = finalGuardContext.coverage?.priceRequested && subject
        ? [subject.offerRef] : [];
      const recoverableGuardCodes = new Set([
        'commercial_invalid_blocks',
        'commercial_unknown_offer_alias',
        'commercial_quote_offer_not_allowed',
        'guard_missing_price',
        'guard_ungrounded_price',
      ]);
      type BlockEvaluation =
        | { ok: true; composed: ComposedCommercialResponse }
        | { ok: false; reasonCode: string; feedback: string; recoverable: boolean };
      const evaluateBlocks = (input: unknown): BlockEvaluation => {
        const validation = validateCommercialResponseBlocks(input, {
          offersByAlias,
          allowedQuoteOfferRefs,
          requiredQuoteOfferRefs,
          priceAllowed: assistant.allowPriceInformation,
        });
        if (!validation.ok) {
          return {
            ok: false,
            reasonCode: validation.reasonCode,
            feedback: validation.feedback,
            recoverable: validation.reasonCode !== 'guard_price_not_allowed',
          };
        }
        const proseGuard = guardResponseProseBlocks(
          validation.response, localeTags, assistant.allowPriceInformation,
        );
        if (!proseGuard.ok) {
          return {
            ok: false,
            reasonCode: proseGuard.reasonCode,
            feedback: 'No escribas importes ni monedas en bloques prose; usa un bloque quote para cotizar.',
            recoverable: proseGuard.reasonCode !== 'guard_price_not_allowed',
          };
        }
        let composed: ComposedCommercialResponse;
        try {
          composed = composeCommercialResponse(validation.response, offersByAlias, assistant.language);
        } catch {
          return {
            ok: false,
            reasonCode: 'commercial_invalid_blocks',
            feedback: 'No se pudo componer la respuesta desde los bloques; revisa aliases y estructura.',
            recoverable: true,
          };
        }
        const guard = guardComposedResponse(composed.text, finalGuardContext, composed);
        if (!guard.ok) {
          return {
            ok: false,
            reasonCode: guard.reasonCode,
            feedback: 'La respuesta no cumple las invariantes de seguridad o composición; corrígela sin inventar datos.',
            recoverable: recoverableGuardCodes.has(guard.reasonCode),
          };
        }
        return { ok: true, composed };
      };

      let evaluation: BlockEvaluation;
      if (initialResult) {
        evaluation = evaluateBlocks(initialResult.object);
      } else {
        evaluation = {
          ok: false,
          reasonCode: 'commercial_invalid_blocks',
          feedback: 'La respuesta anterior no cumplió el schema de bloques; devuelve solo bloques prose/quote válidos.',
          recoverable: true,
        };
      }

      if (!evaluation.ok && evaluation.recoverable) {
        let claim: ReformulationClaim;
        try {
          claim = await claimResponseReformulation(tenantId, context);
        } catch {
          return failTurn(tenantId, context, 'response_persistence_failed', true);
        }
        if (claim.kind === 'not_authorized') {
          if (claim.reasonCode === 'turn_lease_expired') {
            return { kind: 'failed', reasonCode: claim.reasonCode, retryable: true };
          }
          if (claim.reasonCode.startsWith('turn_')) {
            return { kind: 'skipped', reasonCode: claim.reasonCode };
          }
          return skipTurn(tenantId, context, claim.reasonCode);
        }
        if (claim.kind === 'claimed') {
          if (llmBudget && !await llmBudget.reserveChat('commercial')) {
            return failTurn(tenantId, context, 'llm_budget_exhausted', false);
          }
          const recoveryStarted = Date.now();
          try {
            abortSignal?.throwIfAborted();
            const recoveryResult = await recoveryAgent.generate(
              buildCommercialMessages(
                { ...commercialContext, recovery: { errors: [evaluation.feedback] } },
                visibleHistory,
                context.inboundText,
              ),
              {
                ...(abortSignal && { abortSignal }),
                ...(llmOptions?.commercial?.modelSettings
                  ? { modelSettings: llmOptions.commercial.modelSettings } : {}),
                ...(llmOptions?.commercial?.providerOptions
                  ? { providerOptions: llmOptions.commercial.providerOptions } : {}),
                memory: {
                  thread: context.threadId,
                  resource: context.resourceId,
                  options: AGENT_MEMORY_OPTIONS,
                },
                structuredOutput: {
                  schema: commercialResponseSchema,
                  errorStrategy: 'strict',
                  jsonPromptInjection: 'inline',
                },
                activeTools: [],
                toolChoice: 'none',
                maxSteps: 1,
              } as any,
            );
            abortSignal?.throwIfAborted();
            logGeneration('reformulation', 'ok', recoveryResult, Date.now() - recoveryStarted);
            if (llmBudget?.settleChat) {
              const usage = recoveryResult?.totalUsage ?? recoveryResult?.usage;
              await llmBudget.settleChat('commercial', {
                reportedCostUsd: reportedOpenRouterCost(recoveryResult),
                inputTokens: typeof usage?.inputTokens === 'number' ? usage.inputTokens : null,
                outputTokens: typeof usage?.outputTokens === 'number' ? usage.outputTokens : null,
              }).catch(() => undefined);
            }
            evaluation = evaluateBlocks(recoveryResult.object);
          } catch (error) {
            logGeneration('reformulation', 'error', null, Date.now() - recoveryStarted);
            if (abortSignal?.aborted) return failTurn(tenantId, context, 'turn_timeout', true);
            if (!errorLooksInvalid(error)) {
              return failTurn(tenantId, context, 'generation_unavailable', true);
            }
            evaluation = {
              ok: false,
              reasonCode: 'commercial_invalid_blocks',
              feedback: 'La respuesta de reformulación no cumplió el schema de bloques.',
              recoverable: true,
            };
          }
        }
      }

      if (!evaluation.ok) {
        if ((evaluation.reasonCode === 'guard_ungrounded_price' ||
             evaluation.reasonCode === 'guard_discount_not_allowed') &&
            accepted.intents.includes('discount') &&
            !assistant.allowAuthorizedDiscount && turnActions.length === 0) {
          // Discard the entire untrusted quote/promise. A refusal has no monetary claims or effects.
          return guardAndSave(discountRefusal, makeGuardContext({ offers, knowledgeHits }));
        }
        if (commercialActionState.selectionApplied || commercialActionState.preferenceApplied) {
          const fallback = composeActionFallback({
            language: assistant.language,
            selectionOfferName: actionSelectionOfferRef
              ? offers.find(offer => offer.offerRef === actionSelectionOfferRef)?.name ?? null
              : null,
            selectionApplied: commercialActionState.selectionApplied,
            preference: actionPreferenceText,
            preferenceApplied: commercialActionState.preferenceApplied,
          });
          let fallbackGuard = guardServerFallback(fallback.text, finalGuardContext);
          if (!fallbackGuard.ok) {
            const generic = composeActionFallback({
              language: assistant.language,
              selectionOfferName: null,
              selectionApplied: commercialActionState.selectionApplied,
              preference: null,
              preferenceApplied: commercialActionState.preferenceApplied,
            });
            const genericGuard = guardServerFallback(generic.text, finalGuardContext);
            if (genericGuard.ok) evaluation = { ok: true, composed: generic };
            else return failTurn(tenantId, context, genericGuard.reasonCode, false);
          } else {
            evaluation = { ok: true, composed: fallback };
          }
        } else if (evaluation.recoverable) {
          const fallback = composeActionFallback({
            language: assistant.language,
            selectionOfferName: null,
            selectionApplied: false,
            preference: null,
            preferenceApplied: false,
          });
          const fallbackGuard = guardServerFallback(fallback.text, finalGuardContext);
          if (fallbackGuard.ok) evaluation = { ok: true, composed: fallback };
          else return failTurn(tenantId, context, fallbackGuard.reasonCode, false);
        } else {
          return failTurn(tenantId, context, evaluation.reasonCode, false);
        }
      }

      let composed = evaluation.composed;
      let candidateText = composed.text;
      // A reaction to cost alone neither requests nor rules out a concession.
      if (!english && !turnActions.length && accepted.intents.length === 1 &&
          accepted.intents[0] === 'price_objection' && accepted.safetySignal === 'none' &&
          /\b(?:descuentos?|rebajas?|promocion(?:es)?|precio (?:minimo|mas bajo)|no (?:hay|tenemos) alternativas)\b/.test(
            normalizeForMatch(candidateText))) {
        candidateText = assistant.canRecommend && assistant.canQueryCatalog
          ? 'Entiendo, es una inversión importante. ¿Quieres que revisemos otras opciones?'
          : 'Entiendo que el precio te preocupe. Puedes tomarte tu tiempo para decidir.';
        composed = { text: candidateText, facts: [], monetaryValues: [], communicatedOfferRefs: [] };
      }

      const priceMigrated = composed.facts.length > 0 ||
        finalGuardContext.coverage?.priceRequested === true || accepted.intents.includes('price');
      if (priceMigrated) {
        const legacy = guardCandidateResponse(candidateText, finalGuardContext);
        if (!legacy.ok) {
          logger?.warn('guard.shadow_price_discrepancy', {
            route: 'commercial_blocks',
            legacyReasonCode: legacy.reasonCode,
            newBlocked: false,
            quoteCount: composed.facts.length,
          });
        } else {
          logger?.debug('guard.shadow_price_agreement', {
            route: 'commercial_blocks',
            quoteCount: composed.facts.length,
          });
        }
      }

      const resolvedCurrentRef = commercialActionState.selectionApplied
        ? actionSelectionOfferRef
        : accepted.references.find((reference) => reference.offerRef !== null)?.offerRef ?? null;
      const recentOfferRefs = composed.communicatedOfferRefs.slice(0, 5);

      let workingMemoryResult:
        | { ok: true }
        | { ok: false; reasonCode: string };
      try {
        workingMemoryResult = await updateWorkingMemoryLocked(
          tenantId,
          commercialAuthorization,
          (current) => reconcileWorkingMemory(current, {
            facts: commercialActionState.preferenceApplied
              ? accepted.facts
              : accepted.facts.filter(fact => fact.kind !== 'preference'),
            selectionApplied: commercialActionState.selectionApplied,
            currentItemRef: resolvedCurrentRef,
            preferenceApplied: commercialActionState.preferenceApplied,
            preferenceText: actionPreferenceText,
          }),
        );
      } catch (error) {
        if (isRunFenceConflictError(error)) return { kind: 'skipped', reasonCode: 'turn_fence_stale' };
        return failTurn(tenantId, context, 'working_memory_failed', true);
      }
      if (!workingMemoryResult.ok) {
        if (!workingMemoryResult.reasonCode.startsWith('turn_')) {
          return skipTurn(tenantId, context, workingMemoryResult.reasonCode);
        }
        return workingMemoryResult.reasonCode === 'turn_lease_expired'
          ? { kind: 'failed', reasonCode: workingMemoryResult.reasonCode, retryable: true }
          : { kind: 'skipped', reasonCode: workingMemoryResult.reasonCode };
      }

      traceState.response = candidateText;
      const finalResult = await savePendingResponse(tenantId, context, candidateText, recentOfferRefs);
      await persistTrace(finalResult);
      return finalResult;
    },
  };
  return engine;
}
