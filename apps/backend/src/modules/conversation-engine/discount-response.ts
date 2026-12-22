import type { CatalogOffer } from '../catalog/catalog-contracts.js';

// A proposed amount is never an authorized price. Bare amounts inherit the quote currency.
export function negotiatedAmount(message: string): { amount: number; soles: boolean } | undefined {
  const match = /^(?:si pago hoy,? )?¿?me (?:lo dejas|la dejas|dejas (?:el|la) [a-z]+(?: [a-z]+){0,5}) en (s\/\.? ?)?([1-9]\d{0,8}(?:[.,]\d{1,2})?)( soles| pen)?(?: si (?:lo tomo|pago) hoy)?[?.!]*$/.exec(message);
  if (match?.[2]) {
    return { amount: Number(match[2].replace(',', '.')), soles: Boolean(match[1] || match[3]) };
  }
  // Contraoferta condicional explícita: «¿Y si te pago 450 hoy mismo?».
  // No convierte una mera mención de pago («si pago hoy son 450») en oferta.
  const counter = /^¿?(?:y )?si te pago (?:(s\/\.? ?)|(pen )?)?([1-9]\d{0,8}(?:[.,]\d{1,2})?)( soles| pen)? hoy(?: mismo)?[?.!]*$/i.exec(message.trim());
  if (!counter?.[3]) return undefined;
  return {
    amount: Number(counter[3].replace(',', '.')),
    soles: Boolean(counter[1] || counter[2] || counter[4]),
  };
}

export function rejectedPrefix(amount: number): string {
  return 'No podríamos ofrecerlo a S/ ' + amount + '. ';
}

export function rejectedQuote(amount: number, minimum: number, name: string): string {
  return rejectedPrefix(amount) + 'Para ' + name + ' tenemos una opción de S/ ' + minimum +
    '. Es el precio más bajo que podemos ofrecerte.';
}

/** Second check on the normalized inbound. An inferred intent alone cannot activate this policy. */
export function explicitDiscountRequest(message: string): boolean {
  if (/\b(?:no (?:quiero|pido|necesito|busco|me interesa)|sin (?:un )?descuento|without|don't want|do not want|no discount)\b/.test(message)) return false;
  if (negotiatedAmount(message)) return true;
  return /\b(?:descuentos?|rebajas?|rebajar(?:me)?|me rebajas|bajar(?:me)? (?:el )?precio|mejor(?:ar)? (?:el )?precio|podria ser menos|discounts?|lower (?:the )?price|better price)\b/.test(message);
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
