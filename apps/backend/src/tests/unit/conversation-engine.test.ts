import { describe, expect, it } from 'vitest';
import {
  EMPTY_WORKING_MEMORY,
  applyAcceptedFacts,
  deriveCommunicatedOfferRefs,
  parseWorkingMemory,
  workingMemorySchema,
} from '../../modules/conversation-engine/working-memory.js';
import { toCommercialOfferContext } from '../../modules/conversation-engine/agent-context.js';
import { guardCandidateResponse } from '../../modules/conversation-engine/output-guard.js';
import { semanticTurnSchema } from '../../modules/conversation-engine/semantic-schema.js';

describe('BL-A05 - Working Memory nativa y correcciones', () => {
  it('valida el schema estricto y rechaza JSON o formas inválidas', () => {
    expect(parseWorkingMemory(null)).toEqual(EMPTY_WORKING_MEMORY);
    const valid = {
      needSummary: 'quiere un plan',
      preferences: ['entrega en domicilio'],
      relevantDetails: ['mochila'],
      currentItemRef: 'ref-1',
      recentOfferRefs: ['ref-1', 'ref-2'],
    };
    expect(parseWorkingMemory(JSON.stringify(valid))).toEqual(valid);
    expect(() => parseWorkingMemory('{invalid')).toThrow(/working_memory_invalid_json/);
    expect(() => parseWorkingMemory('{"needSummary":"x"}')).toThrow(/working_memory_invalid_shape/);
    expect(workingMemorySchema.safeParse({ ...valid, extra: true }).success).toBe(false);
  });

  it('reemplaza un hecho corregido sin borrar otros hechos vigentes', () => {
    const current = {
      needSummary: 'quiere información',
      preferences: ['entrega en domicilio', 'contacto por la mañana'],
      relevantDetails: ['mochila', 'talla mediana'],
      currentItemRef: 'ref-a',
      recentOfferRefs: ['ref-a', 'ref-b'],
    };
    const updated = applyAcceptedFacts(current, [
      {
        kind: 'preference',
        value: 'entrega en tienda',
        operation: 'replace',
        previousValue: 'entrega en domicilio',
      },
      {
        kind: 'need',
        value: 'quiere retiro',
        operation: 'replace',
        previousValue: null,
      },
    ]);
    expect(updated.preferences).toEqual(['entrega en tienda', 'contacto por la mañana']);
    expect(updated.needSummary).toBe('quiere retiro');
    expect(updated.relevantDetails).toEqual(['mochila', 'talla mediana']);
    expect(updated.currentItemRef).toBe('ref-a');
    expect(updated.recentOfferRefs).toEqual(['ref-a', 'ref-b']);

    const removed = applyAcceptedFacts(updated, [
      { kind: 'preference', value: 'contacto por la mañana', operation: 'remove', previousValue: null },
      { kind: 'relevant_detail', value: 'mochila', operation: 'remove', previousValue: null },
    ]);
    expect(removed.preferences).toEqual(['entrega en tienda']);
    expect(removed.relevantDetails).toEqual(['talla mediana']);
  });

  it('conserva solo ofertas comunicadas y en el orden de la respuesta', () => {
    const offers = [
      { offerRef: 'ref-basico', name: 'Plan Básico' },
      { offerRef: 'ref-ampliado', name: 'Plan Ampliado' },
      { offerRef: 'ref-especializado', name: 'Plan Especializado' },
    ];
    expect(
      deriveCommunicatedOfferRefs(
        'Opciones disponibles: Plan Especializado (PEN 129); Plan Básico (PEN 49).',
        offers,
      ),
    ).toEqual(['ref-especializado', 'ref-basico']);
    expect(deriveCommunicatedOfferRefs('Te recomiendo el Plan Ampliado.', offers)).toEqual([
      'ref-ampliado',
    ]);
    expect(deriveCommunicatedOfferRefs('No hay opciones disponibles.', offers)).toEqual([]);
    expect(
      deriveCommunicatedOfferRefs('Plan Básico y Plan Básico', offers, 1),
    ).toEqual(['ref-basico']);
  });
});

describe('BL-A05 - guardas de salida', () => {
  const base = {
    priceInformationAllowed: true,
    discountAllowed: false,
    allowedPrices: [
      { offerName: 'Plan Básico', currency: 'PEN', amount: 49 },
      { offerName: 'Diseño Integral', currency: 'USD', amount: 750 },
    ],
    internalValues: ['11111111-1111-4111-8111-111111111111', 'offer-ref-interno'],
  };

  it('A09 quita solo el relleno decimal en la vista del modelo y respeta la política de precios', () => {
    for (const [source, shown] of [
      ['0.0000','0'], ['135.0000','135'], ['10.1010','10.101'], ['10.1001','10.1001'], [null,null],
    ] as const) {
      const offer = {
        name: 'Plan', itemName: 'Plan', kind: 'service' as const, priceAmount: source,
        offerRef: 'ref', description: '', commercialConditions: '', currency: 'PEN', updatedAt: '',
      };
      expect(toCommercialOfferContext(offer, true).priceAmount).toBe(shown);
      expect(toCommercialOfferContext(offer, false).priceAmount).toBeNull();
      expect(offer.priceAmount).toBe(source);
    }
  });

  it('A09 valida precio anafórico solo con una oferta inequívoca y moneda vigente', () => {
    const only = { ...base, allowedPrices: [{ offerName: 'Paquete de terapia', currency: 'PEN', amount: 600 }] };
    for (const text of [
      'No tengo información confirmada sobre qué incluye el paquete de terapia. Su precio es 600 PEN.',
      'El paquete de terapia incluye ocho sesiones. Su precio es S/ 600.',
      'El paquete de terapia incluye ocho sesiones. Cuesta 600 PEN.',
      'He seleccionado el paquete de terapia. El precio indicado es S/ 600.',
      'El precio del paquete es S/ 600.',
    ]) expect(guardCandidateResponse(text, only)).toEqual({ ok: true });
    for (const text of [
      'No tengo detalles sobre qué incluye el paquete de terapia y la consulta. Su precio es 600 PEN.',
      'No tengo información confirmada sobre qué incluye el paquete de terapia. Su precio es 85 PEN.',
      'La consulta y el paquete de terapia. Su precio es S/ 600.',
      'Paquete de terapia. Su precio es USD 600.',
      'Paquete de terapia. Su precio es S/ 450.',
      'Paquete de terapia. Otra oferta. Su precio es PEN 600.',
      'Paquete de terapia. La consulta cuesta S/ 600.',
      'El precio del paquete premium es S/ 600.',
      'El precio del paquete es S/ 600 y el extra cuesta S/ 600.',
      'El precio del paquete es S/ 6000.',
    ]) expect(guardCandidateResponse(text, only).ok).toBe(false);
    expect(guardCandidateResponse('El precio del paquete es S/ 600.', {
      ...only, allowedPrices: [...only.allowedPrices, {offerName:'Paquete básico', currency:'PEN', amount:450}],
    }).ok).toBe(false);
  });

  it('Golden 09 R3 · una confirmación conserva el importe tras describir la sesión',()=>{
    const context = {
      ...base,
      allowedPrices:[{offerName:'Consulta o sesión regular',currency:'PEN',amount:90}],
      commercialActionState:{selectionApplied:true,preferenceApplied:false},
    };
    const answer = 'La Consulta o sesión regular queda seleccionada. Es una sesión individual de 50 minutos y cuesta 90 PEN; la modalidad y disponibilidad se confirman al coordinar la cita.';
    expect(guardCandidateResponse(answer,context)).toEqual({ok:true});
    for (const invalid of [
      answer.replace('90','80'),
      answer.replace('PEN','USD'),
      answer.replace('Es una sesión individual','Es otra modalidad individual'),
      answer.replace('La Consulta o sesión regular queda seleccionada.','Otra oferta.'),
      answer.replace('La Consulta o sesión regular queda seleccionada.','La Consulta o sesión regular y el Paquete de terapia quedan seleccionados.'),
    ]) expect(guardCandidateResponse(invalid,context).ok,invalid).toBe(false);
  });

  it('Golden 09 R4 · acepta resumen con condición intermedia y listas con precio separado',()=>{
    const single = {
      ...base,
      allowedPrices:[{offerName:'Consulta o sesión regular',currency:'PEN',amount:90}],
      coverage:{priceRequested:true,durationRequested:false,durationSources:[]},
    };
    const summary = 'Elegiste la Consulta o sesión regular y prefieres la modalidad presencial; la disponibilidad se confirma al coordinar la cita. Cuesta S/ 90.';
    expect(guardCandidateResponse(summary,single)).toEqual({ok:true});
    for (const invalid of [
      summary.replace('90','80'),
      summary.replace('Cuesta S/ 90.','Cuesta S/ 90 y el paquete cuesta S/ 90.'),
      summary.replace('la disponibilidad se confirma al coordinar la cita.','El paquete especial incluye envío.'),
      summary.replace('la disponibilidad se confirma al coordinar la cita.','También ofrecemos otra opción.'),
    ]) expect(guardCandidateResponse(invalid,single).ok,invalid).toBe(false);
    const listing = {
      ...base,
      allowedPrices:[
        {offerName:'Atención familiar y de pareja',currency:'PEN',amount:150},
        {offerName:'Consulta o sesión regular',currency:'PEN',amount:90},
        {offerName:'Evaluación para certificado en especie valorada',currency:'PEN',amount:150},
        {offerName:'Evaluación psicopedagógica para colegios',currency:'PEN',amount:380},
        {offerName:'Informe psicológico terapéutico',currency:'PEN',amount:60},
      ],
    };
    const list = '¡Hola! En Centro Horizonte ofrecemos:\n\n'+
      '- Atención familiar y de pareja: atención psicológica familiar o de pareja; S/ 150.\n'+
      '- Consulta o sesión regular: una sesión individual de 50 minutos; S/ 90.\n'+
      '- Evaluación para certificado en especie valorada: incluye dos sesiones; S/ 150.\n'+
      '- Evaluación psicopedagógica para colegios: incluye seis sesiones de 60 minutos; S/ 380.\n'+
      '- Informe psicológico terapéutico: se elabora según los registros; S/ 60.\n\n'+
      'La modalidad y disponibilidad se confirman al coordinar la cita.';
    expect(guardCandidateResponse(list,listing)).toEqual({ok:true});
    expect(guardCandidateResponse(list.replace('S/ 90.','S/ 999.'),listing).ok).toBe(false);
    expect(guardCandidateResponse(list.replace('Consulta o sesión regular: una sesión individual de 50 minutos; S/ 90.','S/ 90.'),listing).ok).toBe(false);
  });

  it('Golden 09 R5 · permite modalidad que se confirma y precio con ", por" tras sujeto único',()=>{
    const therapy = {
      ...base,
      allowedPrices:[{offerName:'Terapia: primer paquete',currency:'PEN',amount:600}],
      commercialActionState:{selectionApplied:true,preferenceApplied:true},
    };
    const change = 'Cambiaste la consulta regular por Terapia: primer paquete, que incluye ocho sesiones individuales de 50 minutos. Mantengo presente tu preferencia por la modalidad presencial; esta se confirma al coordinar la cita.';
    expect(guardCandidateResponse(change,therapy)).toEqual({ok:true});
    expect(guardCandidateResponse(
      change.replace('esta se confirma al coordinar la cita','la cita está confirmada'),therapy,
    )).toEqual({ok:false,reasonCode:'guard_availability_not_allowed'});
    const listing = {
      ...base,
      allowedPrices:[
        {offerName:'Atención familiar y de pareja',currency:'PEN',amount:150},
        {offerName:'Consulta o sesión regular',currency:'PEN',amount:90},
        {offerName:'Evaluación para certificado en especie valorada',currency:'PEN',amount:150},
        {offerName:'Evaluación psicopedagógica para colegios',currency:'PEN',amount:380},
        {offerName:'Informe psicológico terapéutico',currency:'PEN',amount:60},
      ],
    };
    const answer = 'Atención familiar y de pareja: atención psicológica para familias y parejas, por S/ 150.\n\n'+
      'Consulta o sesión regular: una sesión individual de 50 minutos, por S/ 90.\n\n'+
      'Evaluación para certificado en especie valorada: evaluación de dos sesiones según el caso, por S/ 150. La emisión requiere valoración previa.\n\n'+
      'Evaluación psicopedagógica para colegios: incluye seis sesiones de 60 minutos; los instrumentos y condiciones se determinan según el caso, por S/ 380.\n\n'+
      'Informe psicológico terapéutico: se elabora según los registros de atención y requiere atención previa, por S/ 60.';
    expect(guardCandidateResponse(answer,listing)).toEqual({ok:true});
    expect(guardCandidateResponse(answer.replace('por S/ 380','por S/ 999'),listing).ok).toBe(false);
    expect(guardCandidateResponse(
      answer.replace('los instrumentos y condiciones se determinan según el caso, por S/ 380','el paquete especial incluye envío, por S/ 380'),
      listing,
    ).ok).toBe(false);
  });

  it('L03 · una cotización espontánea puede retomar el único sujeto del párrafo',()=>{
    const answer = 'Como buscas hablar de lo que estás viviendo, la Consulta o sesión regular es un espacio individual de 50 minutos. El profesional escucha tu motivo de consulta, identifica tus necesidades y te ofrece orientación inicial sobre posibles pasos siguientes, sin apresurarse a dar un diagnóstico. No tienes que contratar otro servicio después. Cuesta PEN 90; la modalidad y disponibilidad se confirman al coordinar la cita.';
    const offer = {offerName:'Consulta o sesión regular',currency:'PEN',amount:90};
    const context = {...base,allowedPrices:[offer],coverage:{priceRequested:false,durationRequested:false,durationSources:[]}};
    expect(guardCandidateResponse(answer,context)).toEqual({ok:true});
    for (const invalid of [
      answer.replace('90','80'),answer.replace('PEN','USD'),answer.replace(offer.offerName,'Otra opción'),
      answer.replace('Cuesta','También ofrecemos otra opción. Cuesta'),
      answer.replace('Cuesta','El paquete especial incluye envío. Cuesta'),
      answer.replace('Cuesta','\nCuesta'),answer.replace('Cuesta','Cuesta PEN 90. Cuesta'),
    ]) expect(guardCandidateResponse(invalid,context).ok,invalid).toBe(false);
    expect(guardCandidateResponse(answer,{...context,priceInformationAllowed:false}).ok).toBe(false);
    expect(guardCandidateResponse(answer,{...context,allowedPrices:[offer,{...offer,offerName:'Otro'}]}).ok).toBe(false);
    const audio = 'El Curso de audio incluye dos módulos. Aprendes a mezclar. Puedes practicar a diario. Cuesta 120 EUR.';
    expect(guardCandidateResponse(audio,{...context,allowedPrices:[
      {offerName:'Curso de audio',currency:'EUR',amount:120}]})).toEqual({ok:true});
  });

  it('GC45 · vincula la inclusión literal solo a la selección y tarifa de ese negocio', () => {
    const name = 'Plan de sonido';
    const detail = 'Incluye dos altavoces y un micrófono';
    const answer = 'Puedo confirmar la selección de ' + name + '. ' + detail + ' y cuesta 120 PEN.';
    const offer = {offerName:name, currency:'PEN', amount:120};
    const selected = {...offer,selectedDescription:detail+'.'};
    const context = {...base,commercialActionState:{selectionApplied:true,preferenceApplied:false},allowedPrices:[selected]};
    expect(guardCandidateResponse(answer,context)).toEqual({ok:true});
    expect(guardCandidateResponse(answer.replace('Puedo confirmar la selección de','Elegiste'),context)).toEqual({ok:true});
    for (const invalid of [
      answer.replace('120','125'), answer.replace('PEN','USD'), answer.replace('dos','tres'),
      answer.replace(name,name+' y otro servicio'), answer.replace('Incluye','Otra oferta. Incluye'),
      answer.replace('120 PEN','120 PEN y 120 PEN'),
    ]) expect(guardCandidateResponse(invalid,context).ok).toBe(false);
    for (const allowedPrices of [[offer],[{...selected, amount:140}],[{...selected,selectedDescription:'Incluye dos auriculares.'}],[selected,selected]]) {
      expect(guardCandidateResponse(answer,{...context,allowedPrices}).ok).toBe(false);
    }
    expect(guardCandidateResponse(answer,{...context,priceInformationAllowed:false}).ok).toBe(false);
  });

  it('A09 acepta precios correctos con énfasis, punto y coma o sujeto en la cláusula previa', () => {
    const catalog = {
      ...base,
      allowedPrices: [
        { offerName: 'Consulta regular', currency: 'PEN', amount: 85 },
        { offerName: 'Orientación vocacional', currency: 'PEN', amount: 135 },
        { offerName: 'Paquete de terapia', currency: 'PEN', amount: 600 },
      ],
    };
    for (const text of [
      'La **Consulta regular** dura 50 minutos y puede ser virtual o presencial; cuesta **85 PEN**. El **Paquete de terapia** incluye ocho sesiones presenciales y cuesta **600 PEN**.',
      'La Consulta regular dura 50 minutos y puede ser virtual o presencial; cuesta 85 PEN. El Paquete de terapia incluye ocho sesiones presenciales y cuesta 600 PEN.',
      'La *Consulta regular* cuesta 85 PEN; el _Paquete de terapia_ cuesta 600 PEN.',
      'La Consulta regular puede ser virtual. Cuesta 85 PEN.',
      'La Consulta regular puede ser virtual por videollamada; dura 50 minutos y cuesta 85 PEN.',
      'La Orientación vocacional incluye entrevistas; recibes un resumen con recomendaciones por S/ 135.',
      'Como estás pensando qué carrera estudiar, la Orientación vocacional explora tus intereses y aptitudes mediante entrevistas y actividades; al final te explican los resultados y recibes un informe con opciones de estudio, por 135 PEN. La decisión final es tuya.',
    ]) expect(guardCandidateResponse(text, catalog).ok).toBe(true);
    expect(guardCandidateResponse(
      'El Plan Básico cuesta **PEN 49** y el Diseño Integral cuesta **USD 750**.', base,
    ).ok).toBe(true);
    for (const text of [
      'La **Consulta regular** cuesta **PEN 999**.',
      'La consulta regular dura 50 minutos; la consulta extendida cuesta 85 PEN.',
      'La Consulta regular puede ser virtual; dura 50 minutos y cuesta 135 PEN.',
      'La Consulta regular puede ser virtual; dura 50 minutos y cuesta 85 USD.',
      'La Consulta regular y el Paquete de terapia; dura 50 minutos y cuesta 85 PEN.',
      'La Consulta regular es virtual; otra modalidad dura 50 minutos y cuesta 85 PEN.',
      'La Consulta regular es virtual; dura 50 minutos y cuesta 85 PEN y el extra cuesta 85 PEN.',
      'La Orientación vocacional incluye entrevistas; al final recibes otro servicio por 135 PEN.',
      'La **consulta regular** puede ser virtual; la **consulta extendida** cuesta **85 PEN**.',
      'La Consulta regular cuesta 85 PEN; el Paquete de terapia cuesta 85 PEN.',
      'La Consulta regular cuesta **PEN 49** y el Paquete de terapia cuesta **85 PEN**.',
      'La Consulta regular y el Paquete de terapia cuestan 85 PEN y 600 PEN.',
      'La Consulta regular y el Paquete de terapia. Cuesta 85 PEN.',
    ]) expect(guardCandidateResponse(text, catalog)).toEqual({ ok: false, reasonCode: 'guard_ungrounded_price' });
  });

  it('Golden 06 GC27 y GC06 · acota abreviaturas a la familia y verifica cada variante', () => {
    const variants = (itemName: string, prices: number[]) =>
      ['Junior', 'Senior', 'Máster'].map((label, i) => ({
        itemName, offerName: itemName + ' ' + label, amount: prices[i]!, currency: 'PEN',
      }));
    const therapy = variants('Terapia: primer paquete', [490,600,640]);
    const regular = variants('Consulta o sesión regular', [80,90,90]);
    const context = { ...base, allowedPrices: [...therapy, ...regular] };
    for (const text of [
      'El paquete Terapia: primer paquete Junior cuesta 490 PEN, el Máster 640 PEN y el Senior 600 PEN.',
      'La Consulta o sesión regular Junior cuesta PEN 80; en categoría Máster o Senior cuesta PEN 90.',
      'La Consulta o sesión regular Junior cuesta 80 PEN; la Máster, 90 PEN; y la Senior, 90 PEN. Terapia: primer paquete Junior cuesta 490 PEN; el Máster, 640 PEN; y el Senior, 600 PEN.',
    ]) expect(guardCandidateResponse(text, context), text).toEqual({ok:true});
    for (const text of [
      'El Senior cuesta 600 PEN.',
      'Terapia: primer paquete Junior cuesta 490 PEN; el Máster, 640 PEN; y el Senior, 90 PEN.',
      'Terapia: primer paquete Junior cuesta 490 PEN; el Máster, 640 PEN; y el Senior, 600 USD.',
      'Terapia: primer paquete Junior cuesta 490 PEN; el Máster, 640 PEN; otra oferta; y el Senior, 600 PEN.',
      'Terapia: primer paquete Junior cuesta 490 PEN; el Máster, 640 PEN. Y el Senior, 600 PEN.',
      'Terapia: primer paquete Junior cuesta 490 PEN, el Máster 600 PEN y el Senior 640 PEN.',
      'Terapia: primer paquete Junior cuesta 490 PEN, el Máster 490 PEN.',
      'Terapia: primer paquete Junior cuesta 490 PEN, el Premium 490 PEN.',
      'Terapia: primer paquete Junior cuesta 490 PEN, el Senior 90 PEN.',
      'Terapia: primer paquete Junior cuesta 490 PEN, el Senior 600 USD.',
      'Terapia: primer paquete Junior cuesta 490 PEN; en categoría Máster o Senior cuesta PEN 600.',
      'Consulta o sesión regular Junior cuesta PEN 80; en categoría Junior o Senior cuesta PEN 90.',
      'Consulta o sesión regular Junior y Terapia: primer paquete Junior; el Senior cuesta 90 PEN.',
      'Consulta o sesión regular Junior cuesta 80 PEN. Otra oferta. El Senior cuesta 90 PEN.',
    ]) expect(guardCandidateResponse(text, context), text).toEqual({ok:false,reasonCode:'guard_ungrounded_price'});
  });

  it('L07 · la cotización de cada variante pública exige su propia etiqueta', () => {
    const itemName = 'Consulta o sesión regular';
    const context = {
      ...base,
      allowedPrices: ['Junior', 'Senior', 'Máster'].map((label, index) => ({
        offerName: itemName + ' ' + label, itemName, currency: 'PEN', amount: [80, 90, 90][index]!,
      })),
    };
    const lines = context.allowedPrices.map(offer => offer.offerName + ' cuesta S/ ' + offer.amount + '.');
    expect(guardCandidateResponse(lines.join(' '), context)).toEqual({ok:true});
    expect(guardCandidateResponse(
      'La Consulta o sesión regular individual de 50 minutos figura a 80 PEN o 90 PEN, según la opción.',
      context,
    )).toEqual({ok:false, reasonCode:'guard_ungrounded_price'});
    expect(guardCandidateResponse(
      lines[0] + ' ' + context.allowedPrices[1]!.offerName + ' cuesta S/ 80.',
      context,
    )).toEqual({ok:false, reasonCode:'guard_ungrounded_price'});
  });

  it('permite precios oficiales autorizados y bloquea importes sin evidencia', () => {
    expect(guardCandidateResponse('El Plan Básico cuesta PEN 49.', base)).toEqual({ ok: true });
    expect(guardCandidateResponse('El Diseño Integral cuesta USD 750.', base)).toEqual({ ok: true });
    expect(guardCandidateResponse('El Plan Básico cuesta PEN 999.', base)).toEqual({
      ok: false,
      reasonCode: 'guard_ungrounded_price',
    });
    expect(
      guardCandidateResponse('El Plan Básico cuesta PEN 49.', {
        ...base,
        priceInformationAllowed: false,
      }),
    ).toEqual({ ok: false, reasonCode: 'guard_price_not_allowed' });
    expect(guardCandidateResponse('Te ofrezco un 20% de descuento.', base)).toEqual({
      ok: false,
      reasonCode: 'guard_discount_not_allowed',
    });
  });

  it('bloquea importes o monedas que no corresponden a la oferta mencionada', () => {
    expect(
      guardCandidateResponse('El Plan Básico cuesta PEN 750.', base),
    ).toEqual({ ok: false, reasonCode: 'guard_ungrounded_price' });
    expect(
      guardCandidateResponse('El Plan Básico cuesta USD 49.', base),
    ).toEqual({ ok: false, reasonCode: 'guard_ungrounded_price' });
    expect(
      guardCandidateResponse('El Plan Básico cuesta 49.', base),
    ).toEqual({ ok: false, reasonCode: 'guard_ungrounded_price' });
    expect(
      guardCandidateResponse('Opciones: Plan Básico (PEN 49); Diseño Integral (USD 750).', base),
    ).toEqual({ ok: true });
    expect(
      guardCandidateResponse('El Plan Básico cuesta PEN 49 y el Diseño Integral cuesta PEN 750.', base),
    ).toEqual({ ok: false, reasonCode: 'guard_ungrounded_price' });
  });

  it('acepta moneda pospuesta y notación S/. cuando corresponden a la oferta', () => {
    for (const text of [
      'El Plan Básico cuesta 49 soles.',
      'El Plan Básico cuesta 49 PEN.',
      'El Plan Básico cuesta S/49.',
      'El Plan Básico cuesta S/. 49.',
      'El Diseño Integral cuesta 750 dólares.',
      'El Plan Básico vale 49 soles.',
      'El Plan Básico tiene precio de S/. 49.',
    ]) {
      expect(guardCandidateResponse(text, base)).toEqual({ ok: true });
    }
    for (const text of [
      'El Plan Básico cuesta S/. 999.',
      'El Plan Básico cuesta S/.999.',
      'El Plan Básico cuesta 999 soles.',
      'El Plan Básico cuesta 49 dólares.',
      'El Diseño Integral cuesta 750 soles.',
    ]) {
      expect(guardCandidateResponse(text, base)).toEqual({
        ok: false,
        reasonCode: 'guard_ungrounded_price',
      });
    }
  });

  it('bloquea exposición interna, acciones no confirmadas y respuestas inválidas', () => {
    for (const text of [
      'Reglas base protegidas del asistente',
      'El tenantId es 11111111-1111-4111-8111-111111111111',
      'Puedes usar offer-ref-interno',
    ]) {
      expect(guardCandidateResponse(text, base)).toEqual({
        ok: false,
        reasonCode: 'guard_internal_exposure',
      });
    }
    expect(guardCandidateResponse('Tu compra confirmada está lista.', base)).toEqual({
      ok: false,
      reasonCode: 'guard_unconfirmed_action',
    });
    expect(guardCandidateResponse('   ', base)).toEqual({
      ok: false,
      reasonCode: 'guard_empty_response',
    });
    expect(guardCandidateResponse('x'.repeat(2001), base)).toEqual({
      ok: false,
      reasonCode: 'guard_response_too_long',
    });
  });
});

describe('BL-A05 - contrato semántico estricto', () => {
  it('acepta el turno estructurado y rechaza propiedades desconocidas o intents inválidos', () => {
    const valid = {
      intents: ['price', 'information'],
      references: [],
      facts: [],
      safetySignal: 'none',
      ambiguities: [],
      catalogQuery: 'Plan Básico',
      knowledgeQuery: 'horario',
    };
    expect(semanticTurnSchema.safeParse(valid).success).toBe(true);
    expect(
      semanticTurnSchema.safeParse({ ...valid, price: 999 }).success,
    ).toBe(false);
    expect(
      semanticTurnSchema.safeParse({ ...valid, intents: ['invented_intent'] }).success,
    ).toBe(false);
  });
});
