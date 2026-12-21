import type { CatalogOffer } from '../catalog/catalog-contracts.js';

/** Second check on the normalized inbound. An inferred intent alone cannot activate this policy. */
export function explicitDiscountRequest(message: string): boolean {
  if (/\b(?:no (?:quiero|pido|necesito|busco|me interesa)|sin (?:un )?descuento|without|don't want|do not want|no discount)\b/.test(message)) return false;
  return /\b(?:descuentos?|rebajas?|rebajar(?:me)?|bajar(?:me)? (?:el )?precio|mejor(?:ar)? (?:el )?precio|podria ser menos|discounts?|lower (?:the )?price|better price)\b/.test(message);
}

export function minimumQuote(offer: CatalogOffer, english: boolean, repeated: boolean): string {
  const amount = Number(offer.priceAmount).toString();
  const price = offer.currency === 'PEN' ? 'S/ ' + amount : amount + ' ' + offer.currency;
  const quote = offer.name + ': ' + price + '.';
  if (english) return quote + (repeated
    ? ' That is already the lowest price we can offer.'
    : ' This is the lowest price we can offer.');
  return quote + (repeated
    ? ' Ese ya es el precio mínimo que podemos ofrecerte.'
    : ' Es el precio más bajo que podemos ofrecerte.');
}
