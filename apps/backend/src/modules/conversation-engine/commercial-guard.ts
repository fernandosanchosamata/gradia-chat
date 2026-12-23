import { guardCandidateResponseWithoutPriceGrounding, type OutputGuardContext, type OutputGuardResult } from './output-guard.js';
import type { CommercialResponse } from './commercial-blocks.js';
import type { ComposedCommercialResponse } from './response-composer.js';

const ISO_CURRENCIES = Intl.supportedValuesOf('currency');
const ISO_CURRENCY_SET: ReadonlySet<string> = new Set(ISO_CURRENCIES);
const CURRENCY_TOKEN_CACHE = new Map<string, string>();

function normalizeSpaces(value: string): string {
  return value.replace(/[\u00a0\u202f]/g, ' ').replace(/\s+/g, ' ').trim();
}

function currencyPattern(locale: string): string {
  const cached = CURRENCY_TOKEN_CACHE.get(locale);
  if (cached) return cached;
  const tokens = new Set<string>();
  for (const code of ISO_CURRENCIES) {
    try {
      const parts = new Intl.NumberFormat(locale, {
        style: 'currency', currency: code, currencyDisplay: 'symbol',
      }).formatToParts(0);
      for (const part of parts) {
        if (part.type === 'currency' && part.value.trim()) tokens.add(part.value.trim());
      }
    } catch {
      // Unsupported locale/currency pair; other tokens remain available.
    }
  }
  // Símbolos de formato que pueden no derivarse para el locale base (p. ej. S/).
  // Las palabras de moneda no son vocabulario de negocio: forman parte del
  // literal monetario que la invariante debe reconocer también sin símbolo.
  const sorted = [...tokens].sort((left, right) => right.length - left.length)
    .map(token => token.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  sorted.push(
    '[A-Za-z]{1,3}\\/\\.?',
    '\\p{Sc}',
    'soles?',
    'd[oó]lar(?:es)?',
    'euros?',
    'pesos?',
    'libras?',
    'dollars?',
    'pounds?',
  );
  const pattern = `(?<![\\p{L}\\p{N}])(${sorted.join('|')})\\s*\\d+(?:[.,]\\d+)*|\\d+(?:[.,]\\d+)*\\s*(${sorted.join('|')})(?![\\p{L}\\p{N}])`;
  CURRENCY_TOKEN_CACHE.set(locale, pattern);
  return pattern;
}

export function findMonetaryLiterals(text: string, locales: readonly string[]): string[] {
  const patterns = [...new Set(locales.length ? locales : ['es'])].map(currencyPattern);
  const matches: string[] = [];
  const add = (raw: string) => {
    const literal = normalizeSpaces(raw);
    if (literal && !matches.includes(literal)) matches.push(literal);
  };
  for (const pattern of patterns) {
    for (const match of text.matchAll(new RegExp(pattern, 'giu'))) add(match[0]);
  }
  // Códigos ISO 4217 que el símbolo localizado del locale no muestra como
  // código (p. ej. USD en es se renderiza US$). Solo se aceptan códigos reales.
  for (const match of text.matchAll(
    /(?<![\p{L}\p{N}])([A-Za-z]{3})\s*\d+(?:[.,]\d+)*|\d+(?:[.,]\d+)*\s*([A-Za-z]{3})(?![\p{L}\p{N}])/gu,
  )) {
    const code = (match[1] ?? match[2] ?? '').toUpperCase();
    if (ISO_CURRENCY_SET.has(code)) add(match[0]);
  }
  return matches;
}

export function guardResponseProseBlocks(
  response: CommercialResponse,
  localeTags: readonly string[],
  priceAllowed = true,
): OutputGuardResult {
  for (const block of response.blocks) {
    if (block.type !== 'prose') continue;
    if (findMonetaryLiterals(block.text, localeTags).length > 0) {
      return {
        ok: false,
        reasonCode: priceAllowed ? 'guard_ungrounded_price' : 'guard_price_not_allowed',
      };
    }
  }
  return { ok: true };
}

export function guardComposedResponse(
  text: string,
  context: OutputGuardContext,
  composed: ComposedCommercialResponse,
): OutputGuardResult {
  const common = guardCandidateResponseWithoutPriceGrounding(text, context);
  if (!common.ok) return common;

  const allowedPrices = context.allowedPrices;
  for (const fact of composed.facts) {
    if (fact.amount === null) continue;
    if (!context.priceInformationAllowed) return { ok: false, reasonCode: 'guard_price_not_allowed' };
    const match = allowedPrices.some(price =>
      price.offerName === fact.offerName &&
      price.currency === fact.currency &&
      Math.abs(price.amount - fact.amount!) < 0.0001);
    if (!match) return { ok: false, reasonCode: 'guard_ungrounded_price' };
  }

  if (context.coverage?.priceRequested) {
    if (!context.priceInformationAllowed) return { ok: false, reasonCode: 'guard_price_not_allowed' };
    if (!composed.facts.some(fact => fact.amount !== null)) {
      return { ok: false, reasonCode: 'guard_missing_price' };
    }
  }
  return { ok: true };
}

/**
 * Un fallback de servidor no es una cotización ni responde cobertura de datos:
 * se valida con las invariantes de seguridad comunes sin exigir precio o
 * duración. Así una acción aplicada nunca queda sin respuesta por cobertura.
 */
export function guardServerFallback(
  text: string,
  context: OutputGuardContext,
): OutputGuardResult {
  const fallbackContext: OutputGuardContext = { ...context };
  delete fallbackContext.coverage;
  return guardCandidateResponseWithoutPriceGrounding(text, fallbackContext);
}
