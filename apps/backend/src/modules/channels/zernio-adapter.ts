import { createHmac, timingSafeEqual } from 'node:crypto';

/**
 * Contrato mínimo Zernio para webhook entrante y envío de texto A08.
 * La verificación de firma es fail-closed: sin secreto o sin firma válida no
 * se procesa el evento.
 */
export interface ZernioInboundEvent {
  eventType: string;
  eventKey: string;
  providerMessageId?: string;
  accountId: string;
  conversationId: string;
  text: string;
  senderName: string | null;
  senderPhone: string | null;
  providerOccurredAt: string | null;
}

export type ZernioWebhookParseResult =
  | { status: 'message'; event: ZernioInboundEvent }
  | { status: 'ignored'; reason: string };

function asRecord(value: unknown): Record<string, unknown> | null {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function readString(record: Record<string, unknown> | null, key: string): string | null {
  const value = record?.[key];
  if (typeof value === 'string' && value.trim().length > 0) return value.trim();
  if (typeof value === 'number' && Number.isFinite(value)) return String(value);
  return null;
}

function firstString(...values: Array<string | null>): string | null {
  for (const value of values) {
    if (value !== null && value.length > 0) return value;
  }
  return null;
}

function nestedRecords(body: Record<string, unknown>): {
  body: Record<string, unknown>;
  data: Record<string, unknown> | null;
  message: Record<string, unknown> | null;
  dataMessage: Record<string, unknown> | null;
  conversation: Record<string, unknown> | null;
  sender: Record<string, unknown> | null;
  dataSender: Record<string, unknown> | null;
  bodyMessageSender: Record<string, unknown> | null;
} {
  const data = asRecord(body.data);
  const message = asRecord(body.message);
  const dataMessage = asRecord(data?.message);
  return {
    body,
    data,
    message,
    dataMessage,
    conversation: asRecord(body.conversation),
    sender: asRecord(body.sender) ?? asRecord(data?.sender),
    dataSender: asRecord(data?.sender),
    bodyMessageSender: asRecord(message?.sender),
  };
}

function normalizeSenderPhone(value: string | null): string | null {
  if (!value) return null;
  const localPart = value.split('@')[0] ?? value;
  const digits = localPart.replace(/[^0-9]/g, '');
  if (digits.length < 8 || digits.length > 15) return null;
  return `+${digits}`;
}

function parseOccurredAt(value: unknown): string | null {
  if (typeof value === 'string' && value.trim().length > 0) {
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? null : date.toISOString();
  }
  if (typeof value === 'number' && Number.isFinite(value)) {
    const millis = value > 10_000_000_000 ? value : value * 1000;
    const date = new Date(millis);
    return Number.isNaN(date.getTime()) ? null : date.toISOString();
  }
  return null;
}

export function verifyZernioSignature(
  rawBody: string,
  signatureHeader: string | null | undefined,
  secret: string,
): boolean {
  if (!secret || !signatureHeader) return false;
  const provided = signatureHeader.replace(/^sha256=/i, '').trim().toLowerCase();
  if (!/^[0-9a-f]{64}$/.test(provided)) return false;
  const expected = createHmac('sha256', secret).update(rawBody, 'utf8').digest('hex');
  const providedBuffer = Buffer.from(provided, 'hex');
  const expectedBuffer = Buffer.from(expected, 'hex');
  return (
    providedBuffer.length === expectedBuffer.length &&
    timingSafeEqual(providedBuffer, expectedBuffer)
  );
}

export function parseZernioWebhookBody(body: unknown): ZernioWebhookParseResult {
  const root = asRecord(body);
  if (!root) return { status: 'ignored', reason: 'invalid_body' };

  const event = firstString(readString(root, 'event'), readString(root, 'type')) ?? '';
  const acceptedEvents = new Set(['message.received', 'message_received', 'new_message']);
  if (event && !acceptedEvents.has(event)) {
    return { status: 'ignored', reason: 'unsupported_event' };
  }

  const nested = nestedRecords(root);
  const data = nested.data;
  const message = nested.message;
  const dataMessage = nested.dataMessage;

  const accountId = firstString(
    readString(asRecord(root.account), 'id'),
    readString(asRecord(root.account), 'accountId'),
    readString(asRecord(data?.account), 'id'),
    readString(asRecord(data?.account), 'accountId'),
    readString(data, 'accountId'),
    readString(root, 'accountId'),
  );
  if (!accountId) return { status: 'ignored', reason: 'missing_account' };

  const conversationId = firstString(
    readString(nested.conversation, 'id'),
    readString(message, 'conversationId'),
    readString(data, 'conversationId'),
    readString(dataMessage, 'conversationId'),
    readString(nested.sender, 'id'),
    readString(nested.bodyMessageSender, 'id'),
  );
  if (!conversationId) return { status: 'ignored', reason: 'missing_conversation' };

  const text = firstString(
    readString(message, 'text'),
    readString(dataMessage, 'text'),
    readString(asRecord(data?.content), 'text'),
    readString(data, 'text'),
    readString(root, 'text'),
  );
  if (!text) return { status: 'ignored', reason: 'non_text_or_empty' };

  const providerMessageId = firstString(
    readString(message, 'id'), readString(dataMessage, 'id'),
    readString(message, 'messageId'), readString(dataMessage, 'messageId'),
    readString(root, 'messageId'), readString(data, 'messageId'),
  );
  const eventKey = firstString(
    readString(root, 'id'), readString(root, 'eventId'),
    readString(data, 'id'), readString(data, 'eventId'), providerMessageId,
  );
  if (!eventKey) return { status: 'ignored', reason: 'missing_event_identity' };

  const senderName = firstString(
    readString(nested.bodyMessageSender, 'name'),
    readString(asRecord(root.conversation), 'participantUsername'),
    readString(nested.sender, 'name'),
    readString(nested.sender, 'username'),
    readString(nested.sender, 'displayName'),
    readString(nested.dataSender, 'name'),
  );
  const senderPhone = normalizeSenderPhone(firstString(
    readString(nested.bodyMessageSender, 'phoneNumber'),
    readString(asRecord(dataMessage?.sender), 'phoneNumber'),
    readString(nested.sender, 'phoneNumber'),
  ));
  const rawOccurredAt =
    message?.timestamp ?? dataMessage?.timestamp ?? root.timestamp ?? data?.timestamp;
  const providerOccurredAt = parseOccurredAt(rawOccurredAt);

  return {
    status: 'message',
    event: {
      eventType: event || 'message.received',
      eventKey: eventKey.slice(0, 300),
      ...(providerMessageId && { providerMessageId }),
      accountId,
      conversationId,
      text,
      senderName,
      senderPhone,
      providerOccurredAt,
    },
  };
}

export function parseZernioWebhookRawBody(rawBody: string): ZernioWebhookParseResult {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawBody);
  } catch {
    return { status: 'ignored', reason: 'invalid_json' };
  }
  return parseZernioWebhookBody(parsed);
}

export interface ZernioSendInput {
  apiBaseUrl: string;
  apiKey: string;
  conversationId: string;
  accountId: string;
  text: string;
  fetchImpl?: typeof fetch;
}

export interface ZernioSendResult {
  ok: boolean;
  status: number;
}

export async function sendZernioTextMessage(input: ZernioSendInput): Promise<ZernioSendResult> {
  if (!input.text.trim()) throw new Error('Zernio: texto vacío');
  if (!input.apiKey) throw new Error('Zernio: falta ZERNIO_API_KEY');
  const baseUrl = input.apiBaseUrl.replace(/\/$/, '');
  const url = `${baseUrl}/v1/inbox/conversations/${encodeURIComponent(input.conversationId)}/messages`;
  const fetchImpl = input.fetchImpl ?? fetch;
  const response = await fetchImpl(url, {
    method: 'POST',
    signal: AbortSignal.timeout(5000),
    redirect: 'error',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${input.apiKey}`,
      'User-Agent': 'GradIA-chat/1.0',
    },
    body: JSON.stringify({
      message: input.text,
      text: input.text,
      accountId: input.accountId,
    }),
  });
  return { ok: response.ok, status: response.status };
}
