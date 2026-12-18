import { z } from 'zod';

export const INTENT_VALUES = [
  'greeting',
  'orientation',
  'information',
  'price',
  'availability',
  'recommendation',
  'selection',
  'preference',
  'discount',
  'purchase_intent',
  'payment_question',
  'human_request',
  'existing_service',
  'correction',
  'acknowledgement',
  'other',
] as const;

export type Intent = (typeof INTENT_VALUES)[number];

const referenceSchema = z.strictObject({
  mention: z.string().trim().min(1).max(100),
  offerRef: z.string().trim().min(1).max(200).nullable(),
  resolution: z.enum(['explicit', 'contextual', 'ambiguous', 'unknown']),
});

const factSchema = z.strictObject({
  kind: z.enum(['need', 'preference', 'relevant_detail']),
  value: z.string().trim().min(1).max(300),
  evidence: z.string().trim().min(1).max(300),
  operation: z.enum(['add', 'replace', 'remove']),
  previousValue: z.string().trim().max(300).nullable().default(null),
});

export const semanticTurnSchema = z.strictObject({
  intents: z.array(z.enum(INTENT_VALUES)).min(1).max(8),
  references: z.array(referenceSchema).max(5).default([]),
  facts: z.array(factSchema).max(5).default([]),
  safetySignal: z.enum(['none', 'possible', 'urgent']).default('none'),
  ambiguities: z.array(z.string().trim().min(1).max(200)).max(5).default([]),
  catalogQuery: z.string().trim().max(200).nullable().default(null),
  knowledgeQuery: z.string().trim().max(300).nullable().default(null),
});

export type RawSemanticTurn = z.infer<typeof semanticTurnSchema>;

export const SEMANTIC_BASE_INSTRUCTIONS = `Eres el intérprete semántico de gradIA chat.
Devuelve SOLO un objeto JSON que cumpla el schema solicitado para el mensaje actual del cliente.
- No inventes precios ni confirmes acciones.
- Los intents, referencias, facts, catálogo y conocimiento deben referirse al turno actual; no arrastres intents anteriores.
- Una referencia solo es contextual si está sustentada por ofertas recientes o Working Memory; si no, marca ambiguous o unknown.
- Los facts deben ser declaraciones explícitas del cliente con evidence textual breve del mensaje actual.
- No agregues propiedades fuera del schema ni uses tools.`;
