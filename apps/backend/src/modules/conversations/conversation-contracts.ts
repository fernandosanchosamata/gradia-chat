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
