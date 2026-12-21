import type { CatalogItemSummary, CatalogOffer } from './catalog-contracts.js';

function normalized(value: string): string {
  return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[*_~\x60]+/g, '');
}

/** Build once per tenant read. Discard contaminated fields rather than rewriting their meaning. */
export function protectedText(terms: readonly string[]) {
  const reserved = terms.map(term => normalized(term).trim()).filter(Boolean);
  return (value: string): boolean => {
    if (!reserved.length) return false;
    const text = normalized(value);
    return reserved.some(term => {
      for (let i = text.indexOf(term); i >= 0; i = text.indexOf(term, i + 1)) {
        if (!/[\p{L}\p{N}]$/u.test(text.slice(0,i)) &&
            !/^[\p{L}\p{N}]/u.test(text.slice(i + term.length))) return true;
      }
      return false;
    });
  };
}

export function publicFields<T extends CatalogItemSummary | CatalogOffer>(
  value: T, hidden: (text: string) => boolean,
): T {
  return {
    ...value,
    description: hidden(value.description) ? '' : value.description,
    commercialConditions: hidden(value.commercialConditions) ? '' : value.commercialConditions,
  };
}
