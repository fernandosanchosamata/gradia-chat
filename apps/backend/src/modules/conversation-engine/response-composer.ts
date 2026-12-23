import type { CatalogOffer } from '../catalog/catalog-contracts.js';
import type { CommercialResponse } from './commercial-blocks.js';
import { resolveCommercialLocale } from './commercial-locale.js';

export interface ComposedPriceFact {
  offerRef: string;
  offerAlias: string;
  offerName: string;
  amount: number | null;
  currency: string;
  formattedPrice: string | null;
}

export interface ComposedCommercialResponse {
  text: string;
  facts: ComposedPriceFact[];
  monetaryValues: string[];
  communicatedOfferRefs: string[];
}

export function composeCommercialResponse(
  response: CommercialResponse,
  offersByAlias: ReadonlyMap<string, CatalogOffer>,
  language: string,
): ComposedCommercialResponse {
  const locale = resolveCommercialLocale(language);
  const parts: string[] = [];
  const facts: ComposedPriceFact[] = [];
  const communicated: string[] = [];
  for (const block of response.blocks) {
    if (block.type === 'prose') {
      parts.push(block.text);
      continue;
    }
    const sentences: string[] = [];
    const seenInBlock = new Set<string>();
    for (const alias of block.offers) {
      if (seenInBlock.has(alias)) continue;
      seenInBlock.add(alias);
      const offer = offersByAlias.get(alias);
      if (!offer) throw new Error('commercial_unknown_offer_alias');
      const amount = offer.priceAmount === null ? null : Number(offer.priceAmount);
      if (amount !== null && !Number.isFinite(amount)) throw new Error('commercial_invalid_price');
      const formattedPrice = amount === null ? null : locale.formatMoney(amount, offer.currency);
      sentences.push(formattedPrice === null
        ? locale.noInformedPrice(offer.name)
        : locale.quoteSentence(offer.name, formattedPrice));
      facts.push({
        offerRef: offer.offerRef,
        offerAlias: alias,
        offerName: offer.name,
        amount,
        currency: offer.currency,
        formattedPrice,
      });
      if (!communicated.includes(offer.offerRef)) communicated.push(offer.offerRef);
    }
    parts.push(sentences.join(' '));
  }
  return {
    text: parts.join(' ').replace(/\s+/g, ' ').trim(),
    facts,
    monetaryValues: facts.flatMap(fact => fact.formattedPrice ? [fact.formattedPrice] : []),
    communicatedOfferRefs: communicated,
  };
}

export function composeActionFallback(input: {
  language: string;
  selectionOfferName: string | null;
  selectionApplied: boolean;
  preference: string | null;
  preferenceApplied: boolean;
}): ComposedCommercialResponse {
  const locale = resolveCommercialLocale(input.language);
  const parts: string[] = [];
  if (input.selectionApplied) parts.push(locale.selectionFallback(input.selectionOfferName));
  if (input.preferenceApplied) parts.push(locale.preferenceFallback(input.preference));
  if (parts.length === 0) parts.push(locale.safeFallback());
  return { text: parts.join(' '), facts: [], monetaryValues: [], communicatedOfferRefs: [] };
}
