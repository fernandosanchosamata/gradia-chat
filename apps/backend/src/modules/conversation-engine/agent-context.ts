import type { CatalogOffer } from '../catalog/catalog-contracts.js';
import type { CommercialActionSummary } from '../commercial-control/commercial-contracts.js';
import type { KnowledgeHit, KnowledgeUnavailableReason } from '../knowledge/knowledge-contracts.js';
import type { AssistantPolicySnapshot } from '../assistant-config/assistant-instructions.js';
import type { EffectiveHistoryMessage } from '../conversations/conversation-contracts.js';
import type { Intent } from './semantic-schema.js';
import type { AcceptedFact, WorkingMemory } from './working-memory.js';

export const TURN_CONTEXT_START = '[[GRADIA_CONTEXT_START]]';
export const TURN_CONTEXT_END = '[[GRADIA_CONTEXT_END]]';

export function serializeTurnContext(context: unknown): string {
  return `${TURN_CONTEXT_START}${JSON.stringify(context)}${TURN_CONTEXT_END}`;
}

function contentToText(content: unknown): string {
  if (typeof content === 'string') return content;
  if (!Array.isArray(content)) return '';
  return content
    .map((part) => {
      if (typeof part === 'string') return part;
      if (typeof part === 'object' && part !== null) {
        const text = (part as { text?: unknown }).text;
        return typeof text === 'string' ? text : '';
      }
      return '';
    })
    .join('');
}

export function extractTurnContextFromPrompt(prompt: unknown): unknown | null {
  if (!Array.isArray(prompt)) return null;
  const systemText = prompt
    .filter((message) => {
      return (
        typeof message === 'object' &&
        message !== null &&
        (message as { role?: unknown }).role === 'system'
      );
    })
    .map((message) => contentToText((message as { content?: unknown }).content))
    .join('\n');
  const start = systemText.indexOf(TURN_CONTEXT_START);
  const end = systemText.indexOf(TURN_CONTEXT_END, start + TURN_CONTEXT_START.length);
  if (start < 0 || end < 0) return null;
  const raw = systemText.slice(start + TURN_CONTEXT_START.length, end);
  try {
    return JSON.parse(raw) as unknown;
  } catch {
    return null;
  }
}

export interface SemanticModelContext {
  currentMessage: string;
  language: string;
  workingMemory: WorkingMemory;
  recentOfferRefs: readonly string[];
  recentHistory: ReadonlyArray<{ role: 'user' | 'assistant'; content: string }>;
}

export interface AcceptedReference {
  mention: string;
  offerRef: string | null;
  resolution: 'explicit' | 'contextual' | 'ambiguous' | 'unknown';
}

export interface AcceptedInterpretation {
  intents: Intent[];
  references: AcceptedReference[];
  facts: AcceptedFact[];
  safetySignal: 'none' | 'possible' | 'urgent';
  ambiguities: string[];
  catalogQuery: string | null;
  knowledgeQuery: string | null;
}

export interface CommercialOfferContext {
  offerRef: string;
  kind: string;
  name: string;
  itemName: string;
  description: string;
  currency: string;
  priceAmount: string | null;
  commercialConditions: string;
}

export interface CommercialModelContext {
  language: string;
  currentMessage: string;
  accepted: AcceptedInterpretation;
  offers: readonly CommercialOfferContext[];
  knowledgeHits: ReadonlyArray<{ title: string; content: string; score: number }>;
  knowledgeStatus: 'found' | 'not_found' | 'disabled' | 'unavailable';
  catalogStatus: 'ok' | 'disabled' | 'unavailable';
  commercialActions: readonly CommercialActionSummary[];
  policySnapshot: AssistantPolicySnapshot;
}

export interface CommercialGenerationSnapshot {
  effectiveHistory: readonly EffectiveHistoryMessage[];
  workingMemory: WorkingMemory;
  context: CommercialModelContext;
}

export function toCommercialOfferContext(
  offer: CatalogOffer,
  priceAllowed: boolean,
): CommercialOfferContext {
  return {
    offerRef: offer.offerRef,
    kind: offer.kind,
    name: offer.name,
    itemName: offer.itemName,
    description: offer.description,
    currency: offer.currency,
    // PostgreSQL numeric(14,4) includes padding that can look like a thousands separator.
    priceAmount: priceAllowed && offer.priceAmount !== null
      ? offer.priceAmount.replace(/(\.\d*?)0+$/, '$1').replace(/\.$/, '')
      : null,
    commercialConditions: offer.commercialConditions,
  };
}

export type { KnowledgeHit, KnowledgeUnavailableReason };
