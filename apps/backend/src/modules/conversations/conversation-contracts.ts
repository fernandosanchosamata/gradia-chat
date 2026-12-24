import { z } from 'zod';
import { AppError } from '../../infrastructure/errors.js';

export const ingestInboundSchema = z.strictObject({
  externalContactKey: z.string().trim().min(1).max(200),
  text: z.string().trim().min(1).max(4000),
  providerMessageId: z.string().trim().min(1).max(200).optional(),
});

export type IngestInboundInput = z.infer<typeof ingestInboundSchema>;

export interface IngestInboundResult {
  contactId: string;
  conversationId: string;
  messageId: string;
  turnId: string;
}

export function parseIngestInboundInput(input: unknown): IngestInboundInput {
  const parsed = ingestInboundSchema.safeParse(input);
  if (!parsed.success) {
    throw new AppError('invalid_request', 400, 'Mensaje entrante inválido');
  }
  return parsed.data;
}

export interface EffectiveHistoryMessage {
  seq: string;
  role: 'user' | 'assistant';
  content: string;
  origin: 'customer' | 'assistant' | 'operator' | 'system';
}

export interface AuthorizedTurnContext {
  tenantId: string;
  assistantId: string;
  connectionId: string;
  contactId: string;
  conversationId: string;
  threadId: string;
  resourceId: string;
  turnId: string;
  inboundMessageId: string;
  inboundSeq: string;
  inboundText: string;
  inboundMessages?: ReadonlyArray<{ messageId: string; seq: string; text: string }>;
  processingFence: string;
  attemptCount: number;
  attentionEpoch: string;
  activationEpoch: string;
  configRevision: string;
  connectionRevision: string;
  conversationMode: 'automatic' | 'manual';
  protectedSuspension: boolean;
  assistantEnabled: boolean;
  assistantActivationEpoch: string;
  assistantConfigRevision: string;
}

export type TurnResult =
  | { kind: 'response_ready'; messageId: string }
  | { kind: 'skipped'; reasonCode: string }
  | { kind: 'failed'; reasonCode: string; retryable: boolean };

export const CONVERSATION_DELIVERY_STATUSES = [
  'received',
  'pending',
  'sending',
  'accepted',
  'failed',
  'uncertain',
  'cancelled',
] as const;
export type ConversationDeliveryStatus = (typeof CONVERSATION_DELIVERY_STATUSES)[number];

export interface ConversationContactSummary {
  displayName: string | null;
  externalContactKey: string;
  phoneE164: string | null;
}

export interface ConversationSummary {
  id: string;
  contact: ConversationContactSummary;
  lastActivityAt: string;
  createdAt: string;
  archivedAt: string | null;
}

export interface ConversationMessageSummary {
  id: string;
  seq: string;
  direction: 'inbound' | 'outbound';
  origin: 'customer' | 'assistant' | 'operator' | 'system';
  kind: 'text';
  body: string;
  deliveryStatus: ConversationDeliveryStatus;
  createdAt: string;
  acceptedAt: string | null;
}

export interface ConversationListResponse {
  conversations: ConversationSummary[];
  nextCursor: string | null;
}

export interface ConversationHistoryResponse {
  conversation: ConversationSummary;
  messages: ConversationMessageSummary[];
  hasMore: boolean;
  nextBeforeSeq: string | null;
}

const CURSOR_TIMESTAMP_PATTERN =
  /^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}:\d{2}(?:\.\d{1,6})?(?: ?[+-]\d{2}(?::?\d{2})?)?$/;
const CURSOR_ID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const conversationCursorSchema = z.strictObject({
  lastActivityAt: z.string().trim().regex(CURSOR_TIMESTAMP_PATTERN),
  id: z.string().trim().regex(CURSOR_ID_PATTERN),
});

export type ConversationCursor = z.infer<typeof conversationCursorSchema>;

export function encodeConversationCursor(cursor: ConversationCursor): string {
  return Buffer.from(JSON.stringify(cursor), 'utf8').toString('base64url');
}

export function decodeConversationCursor(raw: string): ConversationCursor | null {
  try {
    const parsed = conversationCursorSchema.safeParse(
      JSON.parse(Buffer.from(raw, 'base64url').toString('utf8')),
    );
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

const conversationListQuerySchema = z.strictObject({
  limit: z
    .string()
    .trim()
    .regex(/^\d{1,3}$/)
    .transform(Number)
    .pipe(z.number().int().min(1).max(50))
    .optional(),
  cursor: z.string().trim().min(1).max(512).optional(),
});

const conversationHistoryQuerySchema = z.strictObject({
  limit: z
    .string()
    .trim()
    .regex(/^\d{1,3}$/)
    .transform(Number)
    .pipe(z.number().int().min(1).max(100))
    .optional(),
  beforeSeq: z.string().trim().regex(/^\d{1,18}$/).optional(),
});

export interface ConversationListQuery {
  limit: number;
  cursor: ConversationCursor | null;
}

export interface ConversationHistoryQuery {
  limit: number;
  beforeSeq: string | null;
}

export function parseConversationListQuery(input: unknown): ConversationListQuery {
  const parsed = conversationListQuerySchema.safeParse(input ?? {});
  if (!parsed.success) {
    throw new AppError('invalid_request', 400, 'Consulta de conversaciones inválida');
  }
  const cursor = parsed.data.cursor
    ? decodeConversationCursor(parsed.data.cursor)
    : null;
  if (parsed.data.cursor && !cursor) {
    throw new AppError('invalid_request', 400, 'Consulta de conversaciones inválida');
  }
  return { limit: parsed.data.limit ?? 20, cursor };
}

export function parseConversationHistoryQuery(input: unknown): ConversationHistoryQuery {
  const parsed = conversationHistoryQuerySchema.safeParse(input ?? {});
  if (!parsed.success) {
    throw new AppError('invalid_request', 400, 'Consulta de historial inválida');
  }
  return { limit: parsed.data.limit ?? 50, beforeSeq: parsed.data.beforeSeq ?? null };
}
