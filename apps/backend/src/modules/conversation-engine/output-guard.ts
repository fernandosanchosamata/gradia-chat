export interface AllowedPriceOffer {
  offerName: string;
  currency: string;
  amount: number;
}

export interface OutputGuardContext {
  priceInformationAllowed: boolean;
  discountAllowed: boolean;
  allowedPrices: readonly AllowedPriceOffer[];
  internalValues: readonly string[];
  commercialActionState?: {
    selectionApplied: boolean;
    preferenceApplied: boolean;
  };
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

const SELECTION_CONFIRMATION_PATTERN =
  /\b(selecci[oó]n\s+(?:ha\s+sido\s+|fue\s+|qued[oó]\s+|est[aá]\s+)?(?:confirmada|registrada|guardada|actualizada|aplicada)|(?:he\s+)?(?:confirmado|registrado|guardado|actualizado|aplicado)\s+(?:tu|la)\s+selecci[oó]n|selection\s+(?:has\s+been\s+|was\s+|is\s+)?(?:confirmed|recorded|saved|updated|applied)|(?:i\s+have\s+|i've\s+)?(?:confirmed|recorded|saved|updated|applied)\s+(?:your|the)\s+selection)\b/i;

const PREFERENCE_CONFIRMATION_PATTERN =
  /\b(preferencia\s+(?:ha\s+sido\s+|fue\s+|qued[oó]\s+|est[aá]\s+)?(?:confirmada|registrada|guardada|actualizada|aplicada)|(?:he\s+)?(?:confirmado|registrado|guardado|actualizado|aplicado)\s+(?:tu|la)\s+preferencia|preference\s+(?:has\s+been\s+|was\s+|is\s+)?(?:confirmed|recorded|saved|updated|applied)|(?:i\s+have\s+|i've\s+)?(?:confirmed|recorded|saved|updated|applied)\s+(?:your|the)\s+preference)\b/i;

function normalize(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

const PRICE_PATTERN =
  /(?:(pen|usd|s\/\.?|\$)\s*(\d+(?:[.,]\d+)?))|(?:(\d+(?:[.,]\d+)?)\s*(pen|usd|soles|dolares)\b)|(?:(?:cuesta|vale|sale|precio(?:\s+es)?|price\s+is|costs?)\s*(?:de\s+)?(?:(pen|usd|s\/\.?|\$)\s*)?(\d+(?:[.,]\d+)?)\s*(?:(pen|usd|soles|dolares)\b)?)/gi;

interface PriceMention {
  amount: number;
  currency: string | null;
  start: number;
  end: number;
}

interface OfferOccurrence {
  offer: AllowedPriceOffer;
  start: number;
  end: number;
}

function normalizeCurrency(raw: string): string | null {
  const value = normalize(raw).replace(/\s+/g, '');
  if (
    value === 'pen' ||
    value === 's/' ||
    value === 's/.' ||
    value === 'soles' ||
    value === 'sol'
  ) {
    return 'PEN';
  }
  if (value === 'usd' || value === '$' || value === 'dolares' || value === 'dolar') {
    return 'USD';
  }
  return null;
}

function splitSegments(text: string): string[] {
  const segments: string[] = [];
  let start = 0;
  for (let index = 0; index < text.length; index += 1) {
    const char = text[index]!;
    const isCurrencyDot = char === '.' && text[index - 1] === '/';
    const isSentenceEnd =
      char === '.' &&
      !isCurrencyDot &&
      (index + 1 === text.length || /\s/.test(text[index + 1] ?? ''));
    if (
      char === ';' ||
      char === '\n' ||
      char === '\r' ||
      char === '?' ||
      char === '!' ||
      isSentenceEnd
    ) {
      if (index > start) segments.push(text.slice(start, index));
      start = index + 1;
    }
  }
  if (start < text.length) segments.push(text.slice(start));
  return segments;
}

function extractPriceMentions(text: string): PriceMention[] {
  const mentions: PriceMention[] = [];
  for (const match of text.matchAll(PRICE_PATTERN)) {
    const rawAmount = match[2] ?? match[3] ?? match[6];
    if (!rawAmount) continue;
    const rawCurrency = match[1] ?? match[4] ?? match[5] ?? match[7] ?? null;
    const amount = Number(rawAmount.replace(',', '.'));
    if (!Number.isFinite(amount)) continue;
    const start = match.index ?? 0;
    mentions.push({
      amount,
      currency: rawCurrency ? normalizeCurrency(rawCurrency) : null,
      start,
      end: start + match[0].length,
    });
  }
  return mentions;
}

function priceMentionsAreGrounded(
  normalizedText: string,
  allowedPrices: readonly AllowedPriceOffer[],
): boolean {
  const uniqueNames = new Map<string, AllowedPriceOffer>();
  const ambiguousNames = new Set<string>();
  for (const offer of allowedPrices) {
    const name = normalize(offer.offerName).trim();
    if (!name) continue;
    if (uniqueNames.has(name)) ambiguousNames.add(name);
    else uniqueNames.set(name, offer);
  }
  for (const name of ambiguousNames) uniqueNames.delete(name);

  for (const segment of splitSegments(normalizedText)) {
    const mentions = extractPriceMentions(segment);
    if (mentions.length === 0) continue;
    const occurrences: OfferOccurrence[] = [];
    for (const [name, offer] of uniqueNames) {
      let from = 0;
      while (from < segment.length) {
        const localIndex = segment.indexOf(name, from);
        if (localIndex < 0) break;
        occurrences.push({
          offer,
          start: localIndex,
          end: localIndex + name.length,
        });
        from = localIndex + name.length;
      }
    }
    for (const mention of mentions) {
      const preceding = occurrences
        .filter((occurrence) => occurrence.end <= mention.start)
        .sort((left, right) => right.end - left.end)[0];
      const following = occurrences
        .filter((occurrence) => occurrence.start >= mention.end)
        .sort((left, right) => left.start - right.start)[0];
      const matched = preceding ?? following;
      if (!matched) return false;
      if (Math.abs(matched.offer.amount - mention.amount) >= 0.0001) return false;
      if (
        !mention.currency ||
        normalizeCurrency(matched.offer.currency) !== mention.currency
      ) {
        return false;
      }
    }
  }
  return true;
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
  if (
    context.commercialActionState?.selectionApplied !== true &&
    SELECTION_CONFIRMATION_PATTERN.test(trimmed)
  ) {
    return { ok: false, reasonCode: 'guard_unconfirmed_action' };
  }
  if (
    context.commercialActionState?.preferenceApplied !== true &&
    PREFERENCE_CONFIRMATION_PATTERN.test(trimmed)
  ) {
    return { ok: false, reasonCode: 'guard_unconfirmed_action' };
  }

  if (!context.discountAllowed && /\b\d+(?:[.,]\d+)?\s*%/.test(trimmed)) {
    return { ok: false, reasonCode: 'guard_discount_not_allowed' };
  }

  const hasPriceMention = extractPriceMentions(normalizedText).length > 0;
  if (hasPriceMention) {
    if (!context.priceInformationAllowed) {
      return { ok: false, reasonCode: 'guard_price_not_allowed' };
    }
    if (!priceMentionsAreGrounded(normalizedText, context.allowedPrices)) {
      return { ok: false, reasonCode: 'guard_ungrounded_price' };
    }
  }

  return { ok: true };
}
