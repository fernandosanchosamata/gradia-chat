export interface AllowedPriceOffer {
  offerName: string;
  itemName?: string;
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
    .toLowerCase()
    // Markdown/WhatsApp emphasis markers must not hide prices or split offer names.
    .replace(/[*_~`]+/g, '');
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

function findOfferOccurrences(
  segment: string,
  uniqueNames: Map<string, AllowedPriceOffer>,
): OfferOccurrence[] {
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
  return occurrences;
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

// A shortened variant is only meaningful within one explicitly named family.
// Never infer the variant from its price, even when that price is unique.
function abbreviatedVariant(
  prefix: string, anchors: OfferOccurrence[], uniqueNames: Map<string, AllowedPriceOffer>,
): AllowedPriceOffer | undefined {
  const family = anchors[0]?.offer.itemName;
  if (!family || !anchors.every(a => a.offer.itemName === family)) return;
  const labels = prefix.trim().replace(/^(?:,\s*|y\s+)/, '')
    .replace(/^(?:el |la |en categoria |en la categoria )/, '').split(/\s+(?:o|y)\s+/);
  if (labels.length > 2 || labels.some(label=>!label || !/^[\p{L}\p{N}-]+$/u.test(label))) return;
  const variants = labels.map(label => uniqueNames.get(normalize(family).trim() + ' ' + label));
  const first = variants[0];
  if (!first || !variants.every(v =>
    v?.itemName === family && v.currency === first.currency && v.amount === first.amount)) return;
  return first;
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

  const segments = splitSegments(normalizedText);
  for (const [index, segment] of segments.entries()) {
    const mentions = extractPriceMentions(segment);
    if (mentions.length === 0) continue;
    const occurrences = findOfferOccurrences(segment, uniqueNames);
    for (const [position, mention] of mentions.entries()) {
      const lastPrice = mentions[position - 1];
      const preceding = occurrences
        .filter((occurrence) => occurrence.end <= mention.start)
        .sort((left, right) => right.end - left.end)[0];
      const following = occurrences
        .filter((occurrence) => occurrence.start >= mention.end)
        .sort((left, right) => left.start - right.start)[0];
      let offer = (preceding ?? following)?.offer;
      if (lastPrice && preceding && preceding.end <= lastPrice.start && preceding.offer.itemName &&
          preceding.offer.itemName !== preceding.offer.offerName) {
        // A second amount after a variant must have its own verifiable subject.
        offer = abbreviatedVariant(segment.slice(lastPrice.end, mention.start),
          occurrences.filter(o => o.end <= lastPrice.start), uniqueNames);
        if (!offer) return false;
      }
      if (!offer) {
        const previous = segments[index - 1] ?? '';
        const previousOccurrences = findOfferOccurrences(previous, uniqueNames);
        const previousOffers = new Set(previousOccurrences.map((occurrence) => occurrence.offer.offerName));
        const prefix = segment.slice(0, mention.start).trim();
        const continuation = /^(?:(?:su precio|el precio indicado|el precio|su costo) es|cuesta|vale)\s*(?:s\/\.?|pen|usd|\$)?\s*\d/.test(segment.trim());
        const shortName = /^el precio (?:del|de la) ([a-z]{4,}) es$/.exec(prefix)?.[1];
        const candidate = previousOccurrences[0]?.offer;
        const subject = previous.trim().replace(/^(?:he seleccionado |seleccionaste )?(?:el |la |los |las )?/, '');
        const detail = candidate ? subject.slice(normalize(candidate.offerName).trim().length) : '';
        const explicitObject = previous.trim().replace(
          /^no tengo (?:informacion|detalles)(?: confirmad[ao]s?)? sobre (?:que|lo que) incluye (?:el |la )?/, '',
        );
        const clearSubject = candidate !== undefined && ((
          explicitObject !== previous.trim() && explicitObject === normalize(candidate.offerName).trim()
        ) || (
          subject.startsWith(normalize(candidate.offerName).trim()) &&
          !/\b(?:y|e)\s+(?:el|la|los|las|otro|otra)\b/.test(detail)));
        // A duration or a description of the outcome can continue the same subject.
        // Do not carry it through arbitrary text, another offer or a second price.
        const duration = /^dura \d+ (?:minutos?|horas?) y (?:cuesta|vale|sale)\b/.test(segment.trim());
        const outcome = /^(?:al final )?(?:te explican los resultados y )?recibes un (?:informe|resumen)(?: con [a-z]+(?: de [a-z]+)?)?,? por$/.test(prefix);
        const continuedDetail = mentions.length === 1 && (duration || outcome);
        const afterIntro = /^como [^,]+,\s+(?:el |la )?(.+)$/.exec(previous.trim())?.[1];
        const introducedSubject = candidate && afterIntro &&
          afterIntro.startsWith(normalize(candidate.offerName).trim() + ' ') &&
          !/\b(?:y|e)\s+(?:el|la|los|las|otro|otra)\b/.test(afterIntro);
        if (candidate && previousOffers.size === 1 && occurrences.length === 0 &&
            ((continuation && clearSubject) || (continuedDetail && (clearSubject || introducedSubject)))) {
          // The previous sentence/clause names exactly one clear subject, so "cuesta" refers to it.
          offer = candidate;
        } else if (candidate && occurrences.length === 0 && mentions.length === 1 &&
                   extractPriceMentions(previous).length === 1 && /^(?:en (?:la )?categoria |el |la )/.test(prefix)) {
          offer = abbreviatedVariant(prefix, previousOccurrences, uniqueNames);
        } else if (shortName) {
          const named = [...uniqueNames.entries()].filter(([name]) => name === shortName || name.startsWith(shortName + ' '));
          if (named.length === 1) offer = named[0]![1];
        }
      }
      if (!offer) return false;
      if (Math.abs(offer.amount - mention.amount) >= 0.0001) return false;
      if (
        !mention.currency ||
        normalizeCurrency(offer.currency) !== mention.currency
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
