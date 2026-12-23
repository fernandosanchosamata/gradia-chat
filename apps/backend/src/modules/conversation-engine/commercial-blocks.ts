import type { CatalogOffer } from '../catalog/catalog-contracts.js';
import { z } from 'zod';

export const proseBlockSchema = z.strictObject({
  type: z.literal('prose'),
  text: z.string().trim().min(1).max(1200),
});

export const quoteBlockSchema = z.strictObject({
  type: z.literal('quote'),
  offers: z.array(z.string().trim().min(1).max(64)).min(1).max(5),
});

export const commercialResponseSchema = z.strictObject({
  blocks: z.array(z.discriminatedUnion('type', [proseBlockSchema, quoteBlockSchema]))
    .min(1)
    .max(8),
});

export type CommercialResponse = z.infer<typeof commercialResponseSchema>;
export type CommercialBlock = CommercialResponse['blocks'][number];

export interface CommercialBlockValidationOptions {
  offersByAlias: ReadonlyMap<string, CatalogOffer>;
  allowedQuoteOfferRefs: ReadonlySet<string>;
  requiredQuoteOfferRefs: readonly string[];
  priceAllowed: boolean;
}

export type CommercialBlockValidation =
  | { ok: true; response: CommercialResponse; quotedOfferRefs: string[] }
  | { ok: false; reasonCode: string; feedback: string };

export function validateCommercialResponseBlocks(
  input: unknown,
  options: CommercialBlockValidationOptions,
): CommercialBlockValidation {
  const parsed = commercialResponseSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      reasonCode: 'commercial_invalid_blocks',
      feedback: 'Usa únicamente bloques prose o quote con los campos exactos del schema.',
    };
  }
  const quoted: string[] = [];
  for (const [index, block] of parsed.data.blocks.entries()) {
    if (block.type !== 'quote') continue;
    if (!options.priceAllowed) {
      return {
        ok: false,
        reasonCode: 'guard_price_not_allowed',
        feedback: `El bloque quote ${index + 1} no está permitido porque el negocio no autoriza precios.`,
      };
    }
    for (const alias of block.offers) {
      const offer = options.offersByAlias.get(alias);
      if (!offer) {
        return {
          ok: false,
          reasonCode: 'commercial_unknown_offer_alias',
          feedback: `El bloque quote ${index + 1} referencia un alias de oferta no autorizado para este turno.`,
        };
      }
      if (!options.allowedQuoteOfferRefs.has(offer.offerRef)) {
        return {
          ok: false,
          reasonCode: 'commercial_quote_offer_not_allowed',
          feedback: `El bloque quote ${index + 1} cotiza una oferta que no corresponde a esta consulta.`,
        };
      }
      if (!quoted.includes(offer.offerRef)) quoted.push(offer.offerRef);
    }
  }
  const missing = options.requiredQuoteOfferRefs.filter(ref => !quoted.includes(ref));
  if (missing.length > 0) {
    return {
      ok: false,
      reasonCode: 'guard_missing_price',
      feedback: 'La consulta directa de precio requiere un bloque quote de la oferta solicitada.',
    };
  }
  return { ok: true, response: parsed.data, quotedOfferRefs: quoted };
}
