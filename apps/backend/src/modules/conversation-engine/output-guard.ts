export interface OutputGuardContext {
  priceInformationAllowed: boolean;
  discountAllowed: boolean;
  allowedPriceAmounts: readonly number[];
  internalValues: readonly string[];
}

export type OutputGuardResult =
  | { ok: true }
  | { ok: false; reasonCode: string };

const MAX_RESPONSE_LENGTH = 2000;

const FORBIDDEN_PHRASES = [
  'reglas base protegidas',
  'protected_assistant',
  'systemprompt',
  'system prompt',
  'tenantid',
  'documentid',
  'config_revision',
  'workingmemory',
  'candidato bloqueado',
];

const ACTION_CONFIRMATION_PATTERN =
  /\b(compra|pedido|pago|reserva|ticket|derivaci[oó]n|transferencia)\s+(confirmad[oa]|cread[oa]|realizad[oa]|aprobad[oa]|hech[oa])|\bhe\s+(creado|confirmado|transferido|reservado)\b|\b(te\s+he\s+transferido|ticket\s+creado|purchase\s+confirmed|order\s+confirmed|payment\s+confirmed|ticket\s+created)\b/i;

function normalize(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

function extractPriceNumbers(text: string): number[] {
  const numbers: number[] = [];
  const patterns = [
    /(?:PEN|USD|S\/|\$)\s*(\d+(?:[.,]\d+)?)/gi,
    /(\d+(?:[.,]\d+)?)\s*(?:PEN|USD|soles|d[oó]lares)/gi,
    /(?:cuesta|precio|vale|sale|price\s+is|costs?)\s*(?:de\s+)?(?:PEN|USD|S\/|\$)?\s*(\d+(?:[.,]\d+)?)/gi,
  ];
  for (const pattern of patterns) {
    for (const match of text.matchAll(pattern)) {
      const raw = match[1];
      if (!raw) continue;
      const parsed = Number(raw.replace(',', '.'));
      if (Number.isFinite(parsed)) numbers.push(parsed);
    }
  }
  return numbers;
}

export function guardCandidateResponse(
  text: string,
  context: OutputGuardContext,
): OutputGuardResult {
  const trimmed = text.trim();
  if (trimmed.length === 0) return { ok: false, reasonCode: 'guard_empty_response' };
  if (trimmed.length > MAX_RESPONSE_LENGTH) {
    return { ok: false, reasonCode: 'guard_response_too_long' };
  }

  const normalizedText = normalize(trimmed);
  for (const phrase of FORBIDDEN_PHRASES) {
    if (normalizedText.includes(normalize(phrase))) {
      return { ok: false, reasonCode: 'guard_internal_exposure' };
    }
  }
  for (const internalValue of context.internalValues) {
    if (!internalValue) continue;
    if (trimmed.includes(internalValue)) {
      return { ok: false, reasonCode: 'guard_internal_exposure' };
    }
  }

  if (ACTION_CONFIRMATION_PATTERN.test(trimmed)) {
    return { ok: false, reasonCode: 'guard_unconfirmed_action' };
  }

  if (!context.discountAllowed && /\b\d+(?:[.,]\d+)?\s*%/.test(trimmed)) {
    return { ok: false, reasonCode: 'guard_discount_not_allowed' };
  }

  const prices = extractPriceNumbers(trimmed);
  if (prices.length > 0) {
    if (!context.priceInformationAllowed) {
      return { ok: false, reasonCode: 'guard_price_not_allowed' };
    }
    for (const price of prices) {
      const grounded = context.allowedPriceAmounts.some(
        (allowed) => Math.abs(allowed - price) < 0.0001,
      );
      if (!grounded) return { ok: false, reasonCode: 'guard_ungrounded_price' };
    }
  }

  return { ok: true };
}
