import { describe, expect, it } from 'vitest';
import { explicitDiscountRequest } from '../../modules/conversation-engine/discount-response.js';
import { guardCandidateResponse } from '../../modules/conversation-engine/output-guard.js';

describe('D-P3 · rebaja explícita', () => {
  it.each(['¿cuesta 450 soles?', 'no me dejas el paquete en 450', '¿me dejas el paquete en casa?',
    '¿me dejas el paquete en 450%?', '¿me dejas el paquete en 450 usd?', 'si pago hoy son 450'])(
    'no interpreta como oferta negociada %s', text => expect(explicitDiscountRequest(text)).toBe(false));
  it('solo admite la negativa literal con el importe propuesto inferior al mínimo verificado', () => {
    const context = {
      allowedPrices: [{offerName:'Atlas',amount:490,currency:'PEN'}],
      priceInformationAllowed:true, discountAllowed:false, internalValues:[],
      minimumVerified:true, rejectedAmount:450,
    };
    const quote = 'No podríamos ofrecerlo a S/ 450. Para Atlas tenemos una opción de S/ 490. Es el precio más bajo que podemos ofrecerte.';
    expect(guardCandidateResponse(quote,context).ok).toBe(true);
    for (const text of [quote.slice(3), quote.replace('490','450'), quote.replace('450','400'), quote+' Atlas: S/ 450.']) {
      expect(guardCandidateResponse(text,context).ok).toBe(false);
    }
    expect(guardCandidateResponse(quote,{...context, minimumVerified:false}).ok).toBe(false);
    expect(guardCandidateResponse(quote.replace('450','500'),{...context,rejectedAmount:500}).ok).toBe(false);
  });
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
