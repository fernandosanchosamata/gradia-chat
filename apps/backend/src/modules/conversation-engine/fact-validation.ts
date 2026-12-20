import type { RawSemanticTurn } from './semantic-schema.js';
import type { AcceptedFact } from './working-memory.js';

export function normalizeForMatch(value: string): string {
  return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
}

const relativeDay = /\b(?:ese dia|aquel dia|that day)\b/;
const days = /\b(?:(?:lunes|martes|miércoles|miercoles|jueves|viernes|sábado|sabado|domingo)(?: (?:por|en|de) la (?:mañana|tarde|noche))?|(?:monday|tuesday|wednesday|thursday|friday|saturday|sunday)(?: morning| afternoon| evening)?)\b/giu;

function resolveDay(previousUserMessage: string): string | null {
  const matches = previousUserMessage.match(days) ?? [];
  if (matches.length !== 1 || /\b(?:o|ni|or|no|not|excepto|except|menos)\b/.test(normalizeForMatch(previousUserMessage))) return null;
  return matches[0]!.toLowerCase();
}

// Validate evidence before it reaches either Working Memory or the commercial control plane.
export function acceptTurnFacts(
  raw: RawSemanticTurn, message: string, previousUserMessage: string,
): AcceptedFact[] {
  const clauses = message.split(/(?<=[.!?;\n])|(?=¿)/u).map(normalizeForMatch);
  const accepted: AcceptedFact[] = [];
  for (const fact of raw.facts) {
    const evidence = normalizeForMatch(fact.evidence).replace(/[,.;!?]+$/, '');
    if (!evidence) continue;
    const clause = clauses.find(part => part.includes(evidence) && !part.includes('?') && !part.includes('¿'));
    if (!clause || /^(?:que|cual|cuales|cuanto|como|hay|what|which|how|is there|can i)\b/.test(clause)) continue;
    let value = fact.value;
    if (fact.kind === 'preference') {
      if (fact.operation === 'remove') {
        if (!/\b(?:olvida|elimina|quita|borra|forget|remove|clear)\b/.test(clause)) continue;
      } else {
        const declaration = /\b(?:prefiero|mi preferencia es|solo puedo|solo tengo disponibilidad|me viene mejor|i prefer|my preference is|i can only)\b/.exec(clause);
        if (!declaration || /\b(?:no|si|if|never|not)\s+$/.test(clause.slice(0, declaration.index))) continue;
        if (relativeDay.test(clause)) {
          const day = resolveDay(previousUserMessage);
          if (!day) continue;
          const restrictive = /\b(?:solo puedo|solo tengo disponibilidad|i can only)\b/.test(clause);
          value = clause.includes('that day')
            ? (restrictive ? 'Only available on ' : 'I prefer ') + day
            : (restrictive ? 'Solo puedo el ' : 'Prefiero el ') + day;
        } else {
          const stated = clause.slice(declaration.index + declaration[0].length).replace(/[,.;!]+$/, '').trim();
          if (!stated || relativeDay.test(normalizeForMatch(value))) continue;
          if (!clause.includes(normalizeForMatch(value))) {
            const literal = message.match(/(?:prefiero|mi preferencia es|i prefer|my preference is)\s+([^,;.?!¿]+)/i)?.[1]?.trim();
            if (!literal || normalizeForMatch(literal) !== stated) continue;
            value = literal;
          }
        }
      }
    }
    accepted.push({kind:fact.kind, value, operation:fact.operation, previousValue:fact.previousValue});
  }
  // A mixed turn can be classified solely as a question about availability.
  // Only recover a standalone, explicit restriction with a unique antecedent.
  const restriction = /^(?:solo puedo|solo tengo disponibilidad) (?:ese|aquel) dia[,.!;]*$|^i can only (?:come |attend )?that day[,.!;]*$/;
  const first = clauses[0] ?? '';
  if (restriction.test(first) && !accepted.some(f=>f.kind==='preference') &&
      clauses.slice(1).every(c=>!c || c.startsWith('¿') || /^(?:is|was|can|does)\b.*\?$/.test(c))) {
    const day = resolveDay(previousUserMessage);
    if (day) accepted.push({
      kind:'preference', operation:'add', previousValue:null,
      value:(first.startsWith('i can') ? 'Only available on ' : 'Solo puedo el ') + day,
    });
  }
  return accepted;
}
