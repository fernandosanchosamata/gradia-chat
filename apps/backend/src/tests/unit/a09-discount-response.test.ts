import { describe, expect, it } from 'vitest';
import { explicitDiscountRequest } from '../../modules/conversation-engine/discount-response.js';
import { guardCandidateResponse } from '../../modules/conversation-engine/output-guard.js';

describe('D-P3 · rebaja explícita', () => {
  it.each(['¿me haces una rebaja?', '¿hay descuento?', '¿y no podria ser menos?', 'can i get a discount?'])(
    'reconoce %s', text => expect(explicitDiscountRequest(text)).toBe(true));
  it.each(['es caro', 'sin descuento', 'no quiero descuento', 'what does it cost?', '¿hay otra opcion?'])(
    'no infiere una rebaja de %s', text => expect(explicitDiscountRequest(text)).toBe(false));
  it.each(['Es el precio más bajo.', 'Es el precio mínimo.', 'This is the lowest price.'])(
    'el importe correcto no demuestra un mínimo: %s', claim => {
      const result = guardCandidateResponse('Plan: 90 EUR. ' + claim, {
        allowedPrices: [{ offerName:'Plan', amount:90, currency:'EUR' }],
        priceInformationAllowed:true, discountAllowed:false, internalValues:[],
      });
      expect(result).toEqual({ok:false, reasonCode:'guard_unverified_minimum'});
    });
});
