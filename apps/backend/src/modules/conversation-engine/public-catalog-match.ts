import type { CatalogOffer } from '../catalog/catalog-contracts.js';
import { normalizeForMatch } from './fact-validation.js';

// Palabras de enlace que no distinguen una opción pública de otra.
// La lista es lingüística y no contiene términos de un negocio concreto.
const CONNECTORS = new Set([
  'de', 'del', 'la', 'el', 'los', 'las', 'un', 'una', 'unos', 'unas',
  'y', 'o', 'e', 'en', 'para', 'por', 'con', 'al', 'a',
  'the', 'of', 'a', 'an', 'and', 'or', 'for', 'with', 'to', 'in', 'on',
]);

export function significantNameTokens(value: string): string[] {
  return normalizeForMatch(value)
    .split(/[^\p{L}\p{N}]+/u)
    .filter((token) => token.length > 0 && !CONNECTORS.has(token));
}

/**
 * Una consulta parcial solo puede identificar una oferta pública si conserva
 * todos sus términos significativos y el último término del nombre público.
 * Así se rechazan alias que omiten un calificador final (p. ej. «básico»).
 */
export function publicNameTokensMatch(query: string, name: string): boolean {
  const queryTokens = significantNameTokens(query);
  const nameTokens = significantNameTokens(name);
  if (queryTokens.length < 2 || nameTokens.length === 0) return false;
  const nameSet = new Set(nameTokens);
  const last = nameTokens[nameTokens.length - 1]!;
  return queryTokens.includes(last) && queryTokens.every((token) => nameSet.has(token));
}

export function aliasOfferFrom(
  offers: readonly CatalogOffer[],
  query: string,
): CatalogOffer | null {
  const matches = offers.filter((offer) => publicNameTokensMatch(query, offer.name));
  const unique = new Map(matches.map((offer) => [offer.offerRef, offer]));
  return unique.size === 1 ? [...unique.values()][0]! : null;
}
