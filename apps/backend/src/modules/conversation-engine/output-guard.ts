import { rejectedPrefix, rejectedQuote } from './discount-response.js';
import { protectedText } from '../catalog/catalog-visibility.js';

export interface AllowedPriceOffer {
  offerName: string;
  /** Public evidence bound to the selection actually applied on this turn. */
  selectedDescription?: string;
  itemName?: string;
  currency: string;
  amount: number;
}

export interface OutputGuardContext {
  priceInformationAllowed: boolean;
  discountAllowed: boolean;
  allowedPrices: readonly AllowedPriceOffer[];
  internalValues: readonly string[];
  protectedTerms?: readonly string[];
  availabilityEvidence?: boolean;
  minimumVerified?: boolean;
  rejectedAmount?: number;
  coverage?: {
    priceRequested: boolean;
    durationRequested: boolean;
    durationSources: readonly string[];
  };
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
  if (/^[a-z]{3}$/.test(value)) return value.toUpperCase();
  return null;
}

function splitSegments(text: string) {
  const segments: Array<{ text: string; continuesList: boolean }> = [];
  const add = (end: number) => {
    if (end > start) segments.push({ text: text.slice(start, end), continuesList: text[start - 1] === ';' });
  };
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
      add(index);
      start = index + 1;
    }
  }
  add(text.length);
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

function extractPriceMentions(
  text: string,
  allowedCurrencies: readonly string[] = [],
): PriceMention[] {
  const mentions: PriceMention[] = [];
  const add = (rawAmount: string, rawCurrency: string | null, start: number, length: number) => {
    const amount = Number(rawAmount.replace(',', '.'));
    if (!Number.isFinite(amount)) return;
    mentions.push({
      amount,
      currency: rawCurrency ? normalizeCurrency(rawCurrency) : null,
      start,
      end: start + length,
    });
  };
  for (const match of text.matchAll(PRICE_PATTERN)) {
    const rawAmount = match[2] ?? match[3] ?? match[6];
    if (!rawAmount) continue;
    const rawCurrency = match[1] ?? match[4] ?? match[5] ?? match[7] ?? null;
    add(rawAmount, rawCurrency, match.index ?? 0, match[0].length);
  }
  // Monedas ISO distintas de las formas localizadas PEN/USD: se reconocen
  // solo las monedas oficiales del catálogo recibidas en el contexto.
  const extraCodes = [...new Set([...allowedCurrencies, 'EUR'].map((code) => code.trim().toLowerCase()))]
    .filter((code) => /^[a-z]{3}$/.test(code) && code !== 'pen' && code !== 'usd');
  for (const code of extraCodes) {
    const escaped = code.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const before = new RegExp(`(?<![a-z0-9])(${escaped})\\s*(\\d+(?:[.,]\\d+)?)`, 'gi');
    const after = new RegExp(`(?<![a-z0-9])(\\d+(?:[.,]\\d+)?)\\s*(${escaped})(?![a-z0-9])`, 'gi');
    for (const match of text.matchAll(before)) {
      add(match[2]!, match[1]!, match.index ?? 0, match[0].length);
    }
    for (const match of text.matchAll(after)) {
      add(match[1]!, match[2]!, match.index ?? 0, match[0].length);
    }
  }
  const sorted = mentions.sort(
    (left, right) => left.start - right.start || right.end - left.end,
  );
  const selected: PriceMention[] = [];
  for (const mention of sorted) {
    const overlapIndex = selected.findIndex((previous) =>
      mention.start < previous.end && mention.end > previous.start,
    );
    if (overlapIndex < 0) {
      selected.push(mention);
      continue;
    }
    const previous = selected[overlapIndex]!;
    // Un match del verbo sin moneda no debe ocultar el match con moneda que lo solapa.
    if (!previous.currency && mention.currency) selected[overlapIndex] = mention;
  }
  return selected;
}

// A shortened variant is only meaningful within one explicitly named family.
// Never infer the variant from its price, even when that price is unique.
function abbreviatedVariant(
  prefix: string, anchors: OfferOccurrence[], uniqueNames: Map<string, AllowedPriceOffer>,
): AllowedPriceOffer | undefined {
  const family = anchors[0]?.offer.itemName;
  if (!family || !anchors.every(a => a.offer.itemName === family)) return;
  const labels = prefix.trim().replace(/,$/, '').replace(/^(?:,\s*|y\s+)/, '')
    .replace(/^(?:el |la |en categoria |en la categoria )/, '').split(/\s+(?:o|y)\s+/);
  if (labels.length > 2 || labels.some(label=>!label || !/^[\p{L}\p{N}-]+$/u.test(label))) return;
  const variants = labels.map(label => uniqueNames.get(normalize(family).trim() + ' ' + label));
  const first = variants[0];
  if (!first || !variants.every(v =>
    v?.itemName === family && v.currency === first.currency && v.amount === first.amount)) return;
  return first;
}

// Build only adjacent lists. Never use the amount to guess which variant a
// shortened name denotes. A price or a sentence boundary ends the list.
function sharedPricesAgree(
  segment: string, occurrences: OfferOccurrence[], names: Map<string, AllowedPriceOffer>,
): boolean {
  const list = [...occurrences].sort((a,b) => a.start - b.start || b.end - a.end);
  for (const first of list) {
    let end = first.end;
    const family = first.offer.itemName;
    while (end < segment.length) {
      const join = /^\s*(?:(?:,\s*)?(?:y|o|and|or|&)\s+|,\s*)/.exec(segment.slice(end));
      if (!join) break;
      const start = end + join[0].length;
      const full = list.find(o => o.start === start);
      const label = /^[\p{L}\p{N}-]+/u.exec(segment.slice(start))?.[0];
      const next = full?.offer ?? (family && label ? names.get(normalize(family).trim() + ' ' + label) : undefined);
      if (!next) break;
      if (next.amount !== first.offer.amount || next.currency !== first.offer.currency) return false;
      end = full?.end ?? start + label!.length;
    }
  }
  return true;
}

function priceMentionsAreGrounded(
  normalizedText: string,
  allowedPrices: readonly AllowedPriceOffer[],
  allowedCurrencies: readonly string[],
  singleSubject: boolean,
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
  // An explanatory paragraph may introduce its one authorized subject before
  // giving the price. The amount itself must never decide which offer it is.
  const paragraph = singleSubject && allowedPrices.length===1 && !/[\r\n?!]/.test(normalizedText) &&
    extractPriceMentions(normalizedText,allowedCurrencies).length===1;
  let listAnchors: OfferOccurrence[] = [];
  for (const [index, { text: segment, continuesList }] of segments.entries()) {
    const priorAnchors = continuesList ? listAnchors : [];
    listAnchors = [];
    const mentions = extractPriceMentions(segment, allowedCurrencies);
    if (mentions.length === 0) continue;
    const occurrences = findOfferOccurrences(segment, uniqueNames);
    if (!sharedPricesAgree(segment, occurrences, uniqueNames)) return false;
    if (mentions.length === 1) listAnchors = occurrences;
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
        const previous = segments[index - 1]?.text ?? '';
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
        const duration = /^(?!.*\b(?:otra|otro|tambien|ademas|alternativa|distinto|diferente|extra)\b)(?:dura \d+ (?:minutos?|horas?) y (?:cuesta|vale|sale)|(?:es|son|se trata de) [a-z ]{1,80}\bde \d+ (?:minutos?|horas?) y (?:cuesta|vale|sale))\b/.test(segment.trim());
        const outcome = /^(?:al final )?(?:te explican los resultados y )?recibes un (?:informe|resumen)(?: con [a-z]+(?: de [a-z]+)?)?,? por$/.test(prefix);
        const continuedDetail = mentions.length === 1 && (duration || outcome);
        // A confirmation can introduce a second sentence quoting the selected
        // offer's public description. Require the complete clause, not a substring.
        const inclusion = /^(incluye .+) y(?: cuesta| vale| sale)?$/.exec(prefix)?.[1];
        const confirmation = /^(?:(?:puedo confirmar|confirmo) la seleccion de|elegiste|seleccionaste|he seleccionado) (.+)$/.exec(previous.trim());
        const confirmedDetail = mentions.length === 1 && inclusion && candidate?.selectedDescription &&
          confirmation?.[1] === normalize(candidate.offerName).trim() &&
          normalize(candidate.selectedDescription).split(/[.;!?\n]/).some(part=>part.trim()===inclusion);
        const afterIntro = /^como [^,]+,\s+(?:el |la )?(.+)$/.exec(previous.trim())?.[1];
        const introducedSubject = candidate && afterIntro &&
          afterIntro.startsWith(normalize(candidate.offerName).trim() + ' ') &&
          !/\b(?:y|e)\s+(?:el|la|los|las|otro|otra)\b/.test(afterIntro);
        const barePrice = /^(?:(?:s\/\.?|pen|usd|\$)\s*\d+(?:[.,]\d+)?|\d+(?:[.,]\d+)?\s*(?:pen|usd|soles|dolares))$/i
          .test(segment.trim());
        const pricedBy = /,\s*por$/.test(prefix) &&
          !/\b(?:otro|otra|otros|otras|especial|diferente|distinto|adicional|extra|tambien|ademas|alternativa|en cambio)\b/
            .test(segment);
        if (candidate && previousOffers.size === 1 && occurrences.length === 0 &&
            (barePrice || confirmedDetail || (pricedBy && clearSubject) || (continuation && clearSubject) ||
              (continuedDetail && (clearSubject || introducedSubject)))) {
          // The previous sentence/clause names exactly one clear subject, so "cuesta" refers to it.
          offer = candidate;
        } else if (paragraph && continuation && !occurrences.length && index>=2 && index<=3) {
          const intro = segments[0]!.text.trim().replace(/^(?:como [^,]+,\s*)?(?:el |la |los |las )?/, '');
          const subjectOffer = allowedPrices[0]!;
          const label = normalize(subjectOffer.offerName).trim();
          const details = segments.slice(1,index).map(part=>part.text.trim());
          const confirmationRoot = intro.replace(
            /^(?:(?:puedo confirmar|confirmo) la seleccion de|elegiste|seleccionaste|he seleccionado)\s+(?:el |la |los |las )?/,
            '',
          );
          const confirmedIntro = confirmationRoot !== intro &&
            (confirmationRoot === label || confirmationRoot.startsWith(label + ' '));
          const normalIntro = intro.startsWith(label + ' ') &&
            /^(?:es|son|incluye|dura|ofrece|permite|consiste)\b/.test(intro.slice(label.length).trim());
          const conditionDetail = (line: string) =>
            /^(?:(?:la|el)\s+)?(?:modalidad|disponibilidad|condiciones?|cita|horarios?|forma de atencion|atencion)\b/.test(line) &&
            !/\b(?:otro|otra|tambien|ademas|alternativa|en cambio)\b/.test(line);
          if (label && (normalIntro || confirmedIntro) &&
              !/\b(?:tambien ofrecemos|otra opcion|en cambio|alternativa|ademas ofrecemos)\b/.test(intro) &&
              details.every(line=>/^(?:no )?(?:[a-z]+[ae]s|te|tu|tus)\b/.test(line) ||
                (/^(?:el|la) \w+ \w+ (?:tu|tus|te)\b/.test(line) && !/\b(?:otro|otra)\b/.test(line)) ||
                conditionDetail(line)) &&
              !details.some(line=>/\b(?:ademas|tambien|en cambio|alternativa|otra opcion)\b/.test(line))) {
            offer = subjectOffer;
          }
        } else if (priorAnchors.length && occurrences.length === 0 && mentions.length === 1 &&
                   /^(?:y )?(?:en (?:la )?categoria |el |la )/.test(prefix)) {
          offer = abbreviatedVariant(prefix, priorAnchors, uniqueNames);
          // Only a verified continuation can extend the same semicolon list.
          if (offer) listAnchors = priorAnchors;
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

// Only compare explicit, unambiguous durations. A retrieval score is not a duration.
function durations(text: string): number[] {
  return Array.from(normalize(text).matchAll(/\b(\d+(?:[.,]\d+)?)\s*(min(?:utos?|utes?)?|horas?|hours?)\b/g),
    match => Number(match[1]!.replace(',', '.')) * (match[2]!.startsWith('h') ? 60 : 1));
}

function affirmativeClauses(text: string): string[] {
  return normalize(text).split(/[.!;\n]+|(?<=\?)/)
    .flatMap(sentence => sentence.split(/,|¿|\b(?:pero|but|however|sin embargo)\b/))
    .filter(part => !part.trim().endsWith('?'))
    .filter(part => !/\b(?:no|cannot|can't|never|not|don't|without)\b|\bsin\s+(?:cupo|descuento|disponibilidad)/.test(part));
}

function hasAffirmativeDiscountPromise(text: string): boolean {
  const clauses = affirmativeClauses(text);
  const promise =
    /\b(?:puedo|podemos|te\s+puedo|voy\s+a|te\s+voy\s+a|quiero)\s+(?:ofrecerte|ofrecer|darte|dar|hacerte|hacer|aplicarte|aplicar|concederte|conceder)\b[^,;]*\b(?:descuento|rebaja|promoci[oó]n)\b|\b(?:te\s+)?(?:ofrezco|doy|hago|aplico|concedo)\s+(?:un|una)?\s*(?:descuento|rebaja|promoci[oó]n)\b|\b(?:hay|tienes|tiene)\s+(?:un|una)?\s*(?:descuento|rebaja|promoci[oó]n)\s+(?:disponible|autorizad[oa]|aplicable)\b|\bi\s+(?:can|will)\s+(?:offer|give)\b[^,;]*\b(?:discount|rebate|promotion)\b/i;
  const direct = /\b(?:damos|ofrecemos|hacemos|aplicamos|concedemos)\s+(?:(?:un|una|el|la)\s+)?(?:descuentos?|rebajas?|promocion)\b|\bwe\s+(?:(?:can|will)\s+)?(?:offer|give|apply)\s+(?:a\s+)?(?:discounts?|rebates?)\b/;
  return clauses.some(clause => promise.test(clause) || direct.test(clause));
}

function hasAffirmativeAvailabilityClaim(text: string): boolean {
  const clauses = affirmativeClauses(text);
  const claim =
    /\b(?:hay|tenemos|tengo|quedan?|cuenta(?:mos)?\s+con)\b[^.!?;]*\b(?:disponib\w*|cupo\w*|reserva\w*|cita\w*|agend\w*)\b|\best[aá]n?\s+(?:disponib\w*|libres?|confirmad[oa]s?|reservad[oa]s?|agendad[oa]s?)\b|\b(?:disponib\w*|cupo\w*)\s+(?:confirmad[oa]s?|libres?|para\s+(?:hoy|mañana))\b|\bpuedes?\s+(?:reservar|agendar)\b|\b(?:reserva|cita)\s+confirmada\b/i;
  const slots = /\b(?:hay|tenemos|tengo|quedan?)\s+(?:\d+\s+)?horarios?\s+libres?\b|\b(?:we have|there are|there is)\s+(?:\w+\s+){0,2}(?:slots?|appointments?|availability)\b/;
  return clauses.some(clause => claim.test(clause) || slots.test(clause));
}

const currencies = new Set<string>(Intl.supportedValuesOf('currency'));

function hasUnlistedCurrencyCode(text: string, allowedCurrencies: readonly string[]): boolean {
  if (/(?:[^\P{Sc}$]\s*\d|\d\s*[^\P{Sc}$])/u.test(text)) return true;
  const allowed = new Set(allowedCurrencies.map((code) => code.trim().toUpperCase()));
  const pattern = /(?<![a-z0-9])([a-z]{3})\s*(?=\d)|(?<=\d)\s*([a-z]{3})(?![a-z0-9])/gi;
  for (const match of text.matchAll(pattern)) {
    const raw = match[1] ?? match[2]!;
    const code = raw.toUpperCase();
    if ((currencies.has(code) || raw === code) && !allowed.has(code)) return true;
  }
  return false;
}

export function guardCandidateResponse(
  text: string,
  context: OutputGuardContext,
): OutputGuardResult {
  return evaluateCandidateResponse(text, context, false);
}

// Fase 1: las rutas de precio ya migradas usan el compositor y una invariante
// de literales monetarios. El resto de guardas heredadas siguen bloqueando
// hasta que exista un sustituto equivalente.
export function guardCandidateResponseWithoutPriceGrounding(
  text: string,
  context: OutputGuardContext,
): OutputGuardResult {
  return evaluateCandidateResponse(text, context, true);
}

function evaluateCandidateResponse(
  text: string,
  context: OutputGuardContext,
  skipPriceGrounding: boolean,
): OutputGuardResult {
  const trimmed = text.trim();
  if (trimmed.length === 0) return { ok: false, reasonCode: 'guard_empty_response' };
  if (trimmed.length > MAX_RESPONSE_LENGTH) {
    return { ok: false, reasonCode: 'guard_response_too_long' };
  }

  const normalizedText = normalize(trimmed);
  // A grounded amount alone cannot establish that no cheaper offer exists.
  if (!context.minimumVerified &&
      /\b(?:precio (?:minimo|mas bajo)|lo menos que (?:puedo|podemos) ofrecer|(?:lowest|minimum) price)\b/.test(normalizedText)) {
    return { ok: false, reasonCode: 'guard_unverified_minimum' };
  }
  const monetaryText = trimmed.replace(/[*_~\x60]+/g, '').replace(/€/g, ' EUR ');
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
  if (protectedText(context.protectedTerms ?? [])(trimmed)) {
    return { ok: false, reasonCode: 'guard_internal_exposure' };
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

  if (!context.discountAllowed &&
      (/\b\d+(?:[.,]\d+)?\s*%/.test(trimmed) || hasAffirmativeDiscountPromise(trimmed))) {
    return { ok: false, reasonCode: 'guard_discount_not_allowed' };
  }
  if (!context.availabilityEvidence && hasAffirmativeAvailabilityClaim(trimmed)) {
    return { ok: false, reasonCode: 'guard_availability_not_allowed' };
  }

  const allowedCurrencies = [...new Set(context.allowedPrices.map((offer) => offer.currency.toUpperCase()))];
  // Only the complete server template may mention a rejected bid. Check the minimum as usual.
  const bid = context.rejectedAmount;
  const only = context.allowedPrices[0];
  if (!skipPriceGrounding && bid !== undefined && !(context.minimumVerified && context.allowedPrices.length === 1 &&
      only?.currency === 'PEN' && bid > 0 && bid < only.amount &&
      trimmed === rejectedQuote(bid, only.amount, only.offerName))) {
    return { ok: false, reasonCode: 'guard_ungrounded_price' };
  }
  const priceText = normalize(bid === undefined ? monetaryText : monetaryText.slice(rejectedPrefix(bid).length));
  const priceMentions = skipPriceGrounding ? [] : extractPriceMentions(priceText, allowedCurrencies);
  const unlistedCurrency = skipPriceGrounding ? false : hasUnlistedCurrencyCode(monetaryText, allowedCurrencies);
  if (!skipPriceGrounding && (priceMentions.length > 0 || unlistedCurrency)) {
    if (!context.priceInformationAllowed) {
      return { ok: false, reasonCode: 'guard_price_not_allowed' };
    }
    if (unlistedCurrency || !priceMentionsAreGrounded(priceText, context.allowedPrices, allowedCurrencies,
      context.coverage!==undefined)) {
      return { ok: false, reasonCode: 'guard_ungrounded_price' };
    }
  }

  const coverage = context.coverage;
  if (coverage) {
    const stated = durations(normalizedText);
    const evidence = new Set(coverage.durationSources.flatMap(durations));
    if (stated.length && evidence.size && (evidence.size !== 1 || stated.some(n => !evidence.has(n)))) {
      return { ok: false, reasonCode: 'guard_ungrounded_duration' };
    }
    if (coverage.durationRequested && stated.length && !evidence.size) {
      return { ok: false, reasonCode: 'guard_ungrounded_duration' };
    }
    if (coverage.durationRequested && !stated.length &&
        !/\b(?:no (?:tengo|puedo confirmar|conozco|dispongo)|cannot confirm|do not know|don't know)\b[^.!?;]*\b(?:duracion|cuanto dura|duration|how long)\b/.test(normalizedText)) {
      return { ok: false, reasonCode: 'guard_missing_duration' };
    }
    if (!skipPriceGrounding && coverage.priceRequested && !priceMentions.length) {
      return { ok: false, reasonCode: 'guard_missing_price' };
    }
  }
  return { ok: true };
}
