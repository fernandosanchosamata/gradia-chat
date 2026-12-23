import { z } from 'zod';

export const INTENT_VALUES = [
  'greeting',
  'orientation',
  'information',
  'price',
  'price_objection',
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

// Only correct a standalone reaction. Never suppress an actual follow-up question.
export function isStandalonePriceObjection(normalized: string): boolean {
  return /^(?:uy[,!]? )?(?:(?:me parece|es|esta) )?(?:(?:muy|bastante|demasiado) )?car[oa][.!]*$/.test(normalized) ||
    /^(?:(?:that is|that's|it's|it is) )?(?:too |very )?expensive[.!]*$/.test(normalized);
}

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
- Usa price_objection para una reacción al coste, como «me parece caro». Por sí sola no solicita importe (price), alternativa ni rebaja (discount). Si además pregunta cuánto cuesta, incluye price. Si pide una rebaja explícita, usa discount. Conserva el foco previo sin buscar variantes más baratas por iniciativa propia.
- Los intents, referencias, facts, catálogo y conocimiento deben referirse al turno actual; no arrastres intents anteriores.
- Una referencia solo es contextual si está sustentada por ofertas recientes o Working Memory; si no, marca ambiguous o unknown.
- catalogQuery busca por subcadena literal. Usa el nombre corto del producto o servicio para consultarlo, sin artículos ni atributos extra. Usa "" para listar alternativas y null si no hace falta catálogo. Para precios recupera la oferta incluso en seguimientos.
- knowledgeQuery busca información documental. Incluye el tema concreto y el servicio al preguntar por características, duración, modalidad o condiciones. Pueden necesitarse ambas consultas.
- references solo vincula ofertas ya identificadas por el alias local del turno. Nunca inventes IDs. Si el cliente nombra una oferta sin alias conocido, usa catalogQuery y deja references vacío. El nombre explícito es suficiente para buscar. No pongas en ambiguities datos ausentes del negocio, cupos, preferencias opcionales o precios desconocidos.
- En una comparación, petición de alternativas o búsqueda de algo más económico, usa catalogQuery vacío ("") y references vacío para traer opciones. No necesitas un ID para comparar con lo que ya se comentó.
- Resuelve seguimientos por el historial y el foco actual. Si el tema está claro pero falta el ID, repite la búsqueda por nombre. Solo pide aclaración si hay interpretaciones incompatibles que impiden responder.
- «¿Me dejas … en [importe]?» negocia un precio (discount), incluso con pago condicional. No confirma compra ni selección. Cada alias del turno lleva su nombre público. Si el sustantivo retoma una única oferta compatible, usa su alias y catalogQuery null aunque otra alternativa sea más reciente. Si hay varias compatibles indica ambigüedad. No asignes un alias sin nombre ni uses el importe propuesto para identificar la oferta. Nunca tomes la cifra propuesta como precio de catálogo.
- discount requiere una petición explícita de descuento, rebaja o mejora del precio. Una objeción, negación o comparación no basta. Si nombra el servicio busca ese nombre literal. Si retoma una cotización usa su alias contextual y deja catalogQuery en null. Ante varios servicios posibles indica la ambigüedad.
- Si cambia de opción, indica correction y selection, busca el nombre completo de la nueva y omite las referencias a la anterior. selection exige una elección explícita, no una mera pregunta. Una preferencia de modalidad no es una referencia de catálogo.
- "Quiero elegir" o "elijo" con una oferta concreta expresa selection. Busca el nombre completo sin abreviarlo, también al sustituir una elección. Una pregunta por precio, una objeción o una comparación no seleccionan. No registres una preferencia por una mera reacción.
- Las preguntas, comparaciones y objeciones sirven para orientar la respuesta, no para crear hechos ni preferencias duraderas. Si una frase contiene una declaración y una pregunta, usa como evidence únicamente la declaración. Nunca conviertas una preferencia en disponibilidad confirmada.
- Si la persona declara una restricción explícita de horario y pregunta por una reserva en el mismo turno, extrae también un hecho preference con evidencia literal de la declaración.
- Ante "ese día" o "that day" resuelve solo el día y la franja explícitos en el último mensaje del cliente. Si hay varias opciones no guardes una preferencia. No sustituyas una preferencia anterior por una inferencia.
- Los facts deben ser declaraciones explícitas del cliente con evidence textual breve del mensaje actual.
- El bloque de datos puede incluir businessGoal (objetivo comercial del negocio) y defaultOfferName (servicio sugerido por defecto). Úsalos como orientación: si el cliente no nombra un servicio concreto y su mensaje encaja con el objetivo comercial, puedes buscar el servicio por defecto o el servicio adecuado en catalogQuery. No impongas el servicio por defecto si el cliente pide otro, si es una consulta puramente informativa o si hay señal de seguridad.
- No uses catalogQuery vacío ("") para listar servicios genéricos: usa términos concretos o deja null. En comparaciones o alternativas, incluye los nombres o términos relevantes.
- No agregues propiedades fuera del schema ni uses tools.`;
