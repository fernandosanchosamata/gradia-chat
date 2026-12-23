import { z } from 'zod';

export const workingMemorySchema = z.strictObject({
  needSummary: z.string().trim().max(300).nullable(),
  preferences: z.array(z.string().trim().min(1).max(120)).max(10),
  relevantDetails: z.array(z.string().trim().min(1).max(200)).max(10),
  currentItemRef: z.string().trim().max(200).nullable(),
  recentOfferRefs: z.array(z.string().trim().min(1).max(200)).max(5),
});

export type WorkingMemory = z.infer<typeof workingMemorySchema>;

export const EMPTY_WORKING_MEMORY: WorkingMemory = {
  needSummary: null,
  preferences: [],
  relevantDetails: [],
  currentItemRef: null,
  recentOfferRefs: [],
};

export interface AcceptedFact {
  kind: 'need' | 'preference' | 'relevant_detail';
  value: string;
  operation: 'add' | 'replace' | 'remove';
  previousValue: string | null;
}

export function parseWorkingMemory(raw: string | null | undefined): WorkingMemory {
  if (raw === null || raw === undefined || raw.trim() === '') {
    return {
      ...EMPTY_WORKING_MEMORY,
      preferences: [],
      relevantDetails: [],
      recentOfferRefs: [],
    };
  }
  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(raw);
  } catch {
    throw new Error('working_memory_invalid_json');
  }
  const parsed = workingMemorySchema.safeParse(parsedJson);
  if (!parsed.success) throw new Error('working_memory_invalid_shape');
  return parsed.data;
}

function dedupe(values: readonly string[]): string[] {
  return [...new Set(values)];
}

function applyListFact(
  list: readonly string[],
  fact: AcceptedFact,
): string[] {
  if (fact.operation === 'remove') {
    const target = fact.previousValue ?? fact.value;
    return list.filter((entry) => entry !== target && entry !== fact.value);
  }
  const merged = [...list];
  if (fact.operation === 'add') {
    if (!merged.includes(fact.value)) merged.push(fact.value);
  } else {
    const previous = fact.previousValue;
    const previousIndex = previous ? merged.indexOf(previous) : -1;
    if (previous !== null && previousIndex >= 0) {
      merged[previousIndex] = fact.value;
    } else if (previousIndex < 0 && previous !== null) {
      // Si el valor anterior no existe, se agrega el nuevo sin perder otros hechos.
      if (!merged.includes(fact.value)) merged.push(fact.value);
    } else if (merged.length > 0) {
      const replacementIndex = merged.findIndex((entry) => entry !== fact.value);
      merged[replacementIndex >= 0 ? replacementIndex : 0] = fact.value;
    } else {
      merged.push(fact.value);
    }
  }
  return dedupe(merged).slice(-10);
}

export interface CommunicatedOfferCandidate {
  offerRef: string;
  name: string;
}

function normalizeForReference(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

/**
 * Conserva solo las ofertas cuya denominación pública aparece en la respuesta
 * (las realmente comunicadas), en el orden en que se mencionan. Un nombre
 * público duplicado entre ofertas no se asigna de forma arbitraria.
 */
export function deriveCommunicatedOfferRefs(
  text: string,
  offers: readonly CommunicatedOfferCandidate[],
  limit = 5,
): string[] {
  const normalizedText = normalizeForReference(text);
  const refsByName = new Map<string, string[]>();
  for (const offer of offers) {
    const name = normalizeForReference(offer.name).trim();
    if (!name) continue;
    const refs = refsByName.get(name) ?? [];
    if (!refs.includes(offer.offerRef)) refs.push(offer.offerRef);
    refsByName.set(name, refs);
  }

  const matched: Array<{ offerRef: string; index: number }> = [];
  for (const [name, refs] of refsByName) {
    if (refs.length !== 1) continue;
    const index = normalizedText.indexOf(name);
    if (index >= 0) matched.push({ offerRef: refs[0]!, index });
  }
  matched.sort((left, right) => left.index - right.index);
  return matched.slice(0, limit).map((entry) => entry.offerRef);
}

export interface CommercialWorkingMemoryReconciliation {
  facts: readonly AcceptedFact[];
  selectionApplied: boolean;
  currentItemRef: string | null;
  preferenceApplied: boolean;
  preferenceText: string | null;
}

/**
 * Alinea Working Memory con el estado comercial aplicado del turno. Es
 * idempotente y no marca ofertas comunicadas: la proyeccion de recentOfferRefs
 * sigue dependiendo de la aceptacion de la respuesta.
 */
export function reconcileWorkingMemory(
  current: WorkingMemory,
  reconciliation: CommercialWorkingMemoryReconciliation,
): WorkingMemory {
  let next = applyAcceptedFacts(current, reconciliation.facts);
  if (reconciliation.currentItemRef) {
    next = { ...next, currentItemRef: reconciliation.currentItemRef };
  }
  if (reconciliation.preferenceApplied) {
    const value = reconciliation.preferenceText?.trim();
    next = { ...next, preferences: value ? [value] : [] };
  }
  return workingMemorySchema.parse(next);
}

export function applyAcceptedFacts(
  current: WorkingMemory,
  facts: readonly AcceptedFact[],
): WorkingMemory {
  let needSummary = current.needSummary;
  let preferences = [...current.preferences];
  let relevantDetails = [...current.relevantDetails];

  for (const fact of facts) {
    if (fact.kind === 'need') {
      if (fact.operation === 'remove') {
        if (needSummary === fact.value || needSummary === fact.previousValue) needSummary = null;
      } else {
        needSummary = fact.value;
      }
      continue;
    }
    if (fact.kind === 'preference') {
      preferences = applyListFact(preferences, fact);
      continue;
    }
    relevantDetails = applyListFact(relevantDetails, fact);
  }

  return {
    ...current,
    needSummary,
    preferences,
    relevantDetails,
  };
}
