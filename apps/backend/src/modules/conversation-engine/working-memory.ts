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
