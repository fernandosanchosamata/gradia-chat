import { describe, expect, it } from 'vitest';
import { discountSubject, resolveDiscountSubject } from '../../modules/conversation-engine/discount-focus.js';
import { explicitDiscountRequest } from '../../modules/conversation-engine/discount-response.js';
import { guardCandidateResponse } from '../../modules/conversation-engine/output-guard.js';

describe('D-P3 · rebaja explícita', () => {
  it('identifica el objeto de una negociación sin depender de una categoría del negocio',()=>{
    expect(discountSubject('¿Me dejas la bicicleta en 400?')).toBe('bicicleta');
    expect(discountSubject('¿La bicicleta tiene descuento?')).toBe('bicicleta');
    expect(discountSubject('¿Qué descuento me das por el abrigo?')).toBe('abrigo');
    expect(discountSubject('¿Me puedes bajar el precio del abrigo?')).toBe('abrigo');
    expect(discountSubject('¿Me das un descuento de 25%?')).toBeNull();
    expect(discountSubject('¿Me haces un descuento para la sesión inicial?')).toBe('sesión inicial');
  });
  it('no recupera nombres parciales, menciones sin importe, precios caducados o nombres duplicados',()=>{
    const offer = {name:'Plan anual',itemName:'Plan anual',offerRef:'A',priceAmount:'600',currency:'PEN',
      kind:'service' as const,description:'',commercialConditions:'',updatedAt:''};
    const guard = ()=>({allowedPrices:[{offerName:offer.name,amount:600,currency:'PEN'}],
      priceInformationAllowed:true,discountAllowed:false,internalValues:[]});
    for (const text of ['Plan anual.', 'Plan anual cuesta S/ 550.', 'Plan anuales por S/ 600.']) {
      expect(resolveDiscountSubject('plan',[offer],[text],guard)).toBeNull();
    }
    const history = ['Plan anual cuesta S/ 600.'];
    expect(resolveDiscountSubject('plan',[offer],history,guard)).toBe(offer);
    expect(resolveDiscountSubject('plan',[offer,{...offer,offerRef:'B'}],history,guard)).toBeNull();
    expect(resolveDiscountSubject('plan',[offer,{...offer,name:'Plan',offerRef:'B'}],history,guard)).toBeNull();
    const therapy = {...offer,name:'Terapia: primer paquete',itemName:'Terapia: primer paquete'};
    const evaluation = {...offer,name:'Paquete de evaluación psicológica',itemName:'Paquete de evaluación psicológica',offerRef:'C'};
    expect(resolveDiscountSubject('paquete',[therapy,evaluation],[],guard,'paquete de terapia')).toBe(therapy);
    expect(resolveDiscountSubject('paquete',[therapy,evaluation],[],guard,'paquete de evaluación psicológica')).toBe(evaluation);
    expect(resolveDiscountSubject('paquete',[therapy,evaluation],[],guard,'paquete')).toBeNull();
  });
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
  it.each(['¿me haces una rebaja?', '¿hay descuento?', '¿y no podria ser menos?', 'can i get a discount?',
    '¿Y si te pago 450 hoy mismo?'])(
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
