import type { CatalogOffer } from '../catalog/catalog-contracts.js';
import { normalizeForMatch } from './fact-validation.js';
import { guardCandidateResponse, type OutputGuardContext } from './output-guard.js';
import { publicNameTokensMatch } from './public-catalog-match.js';

// A customer-supplied subject constrains the discount, even when the interpreter
// returned only a contextual alias. Preserve accents for catalog lookup.
export function discountSubject(message: string): string | null {
  const text = message.normalize('NFC').trim().replace(/\s+/g,' ');
  const bid = /\bme dejas (?:el|la) (.+?) en (?:s\/\.? ?)?\d/i.exec(text);
  const request = /\b(?:(?:descuento|rebaja|precio) (?:para|en|sobre|por|de|del) |me rebajas )(?:(?:el|la) )?([^?!.]+)/i.exec(text);
  const topic = /\b(?:el|la) ([^?!.]+?) (?:tiene|tendría|incluye|admite) (?:algún |una? )?(?:descuento|rebaja)\b/i.exec(text);
  const object = /\b(?:para|por|sobre|en) (?:el|la) ([^?!.]+)/i.exec(text);
  const subject = (bid?.[1] ?? topic?.[1] ?? request?.[1] ?? object?.[1])?.trim();
  if (!subject || /^\d/.test(subject)) return null;
  return subject;
}

function contains(text:string, phrase:string): boolean {
  const words = (value:string)=>normalizeForMatch(value).replace(/[^\p{L}\p{N}]+/gu,' ').trim();
  const key = words(phrase);
  return !!key && (' '+words(text)+' ').includes(' '+key+' ');
}

// Catalog matches in descriptions alone cannot authorize a family. Only a
// literal public name or an accepted, uniquely identifiable quote can do so.
export function resolveDiscountSubject(
  subject:string, candidates:readonly CatalogOffer[], replies:readonly string[],
  guardFor:(offer:CatalogOffer)=>OutputGuardContext, requestedQuery = '',
): CatalogOffer | null {
  const compatible = candidates.filter(o=>contains(o.name,subject));
  const exact = compatible.filter(o=>normalizeForMatch(o.name)===normalizeForMatch(subject));
  if (exact.length>1) return null;
  // Count distinct possible offers before checking prices. A price or an
  // expired quote must never break a tie between two compatible packages.
  const mentioned = compatible.filter(o=>replies.some(reply=>contains(reply,o.name)));
  if (exact.length===1) return mentioned.some(o=>o!==exact[0]) ? null : exact[0]!;
  if (mentioned.length===0 && requestedQuery) {
    const requested = compatible.filter(o => publicNameTokensMatch(requestedQuery, o.name));
    if (requested.length===1) {
      // La consulta estructurada del turno y el objeto de la negociación
      // apuntan a una única oferta pública compatible; no se usa el precio.
      return requested[0]!;
    }
  }
  if (mentioned.length!==1) return null;
  const offer = mentioned[0]!;
  const quote = replies.findLast(reply=>contains(reply,offer.name));
  if (!quote || offer.priceAmount===null) return null;
  const check = guardCandidateResponse(quote,{
    ...guardFor(offer),coverage:{priceRequested:true,durationRequested:false,durationSources:[]},
  });
  return check.ok ? offer : null;
}
