import { z } from 'zod';
import { AppError } from '../../infrastructure/errors.js';

function requiredText(maxLength: number) {
  return z.string().trim().min(1).max(maxLength);
}

const identitySchema = z.strictObject({
  name: requiredText(200),
  language: z.enum(['es', 'en']),
});

const businessSchema = z.strictObject({
  name: requiredText(200),
  description: requiredText(1000),
  activity: requiredText(200),
  goal: requiredText(400),
  defaultOfferRef: z.string().trim().min(1).max(200).nullable().optional(),
});

const communicationSchema = z.strictObject({
  tone: z.enum(['cercano', 'formal', 'neutral']),
  formality: z.enum(['informal', 'neutral', 'formal']),
  responseLength: z.enum(['breve', 'media', 'detallada']),
  useEmojis: z.boolean(),
});

const customInstructionsSchema = z
  .string()
  .max(2000)
  .transform((value) => value.replace(/\r\n?/g, '\n').trim())
  .refine(
    (value) => !/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/.test(value),
    'Las instrucciones personalizadas contienen caracteres no permitidos',
  );

const capabilitiesSchema = z.strictObject({
  queryCatalog: z.boolean(),
  queryKnowledge: z.boolean(),
  recordPreferences: z.boolean(),
  recommendAlternatives: z.boolean(),
});

const policiesSchema = z.strictObject({
  priceInformation: z.boolean(),
  authorizedDiscount: z.boolean(),
  discountResponse: z.enum(['refuse', 'offer_lowest_eligible']).optional(),
  knownAvailability: z.boolean(),
  handoffOnPurchaseIntent: z.boolean(),
  handoffOnUnauthorizedDiscount: z.boolean(),
  handoffOnUnknownInformation: z.boolean(),
  priceObjectionAlternative: z.boolean().optional(),
});

/**
 * Seis secciones editables por el administrador. La activación se gestiona por
 * una operación separada (activation_epoch) y los controles protegidos del
 * sistema no forman parte de este contrato.
 */
const conversationDebounceSchema = z.strictObject({
  windowMs: z.number().int().min(0).max(60_000),
  maxWaitMs: z.number().int().min(0).max(120_000),
}).refine(
  (value) => value.windowMs === 0 ? value.maxWaitMs === 0 : value.maxWaitMs >= value.windowMs,
  'maxWaitMs debe ser mayor o igual que windowMs',
);

export const assistantConfigUpdateSchema = z.strictObject({
  identity: identitySchema,
  business: businessSchema,
  communication: communicationSchema,
  customInstructions: customInstructionsSchema,
  capabilities: capabilitiesSchema,
  policies: policiesSchema,
  conversationDebounce: conversationDebounceSchema.optional(),
});

export const assistantActivationUpdateSchema = z.strictObject({
  enabled: z.boolean(),
});

export type AssistantConfigUpdate = z.infer<typeof assistantConfigUpdateSchema>;
export type AssistantActivationUpdate = z.infer<typeof assistantActivationUpdateSchema>;

export function parseAssistantConfigUpdate(input: unknown): AssistantConfigUpdate {
  const parsed = assistantConfigUpdateSchema.safeParse(input);
  if (!parsed.success) {
    throw new AppError('invalid_request', 400, 'Configuración inválida');
  }
  return parsed.data;
}

export function parseAssistantActivationUpdate(input: unknown): AssistantActivationUpdate {
  const parsed = assistantActivationUpdateSchema.safeParse(input);
  if (!parsed.success) {
    throw new AppError('invalid_request', 400, 'Solicitud inválida');
  }
  return parsed.data;
}
