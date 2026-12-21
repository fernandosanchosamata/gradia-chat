import { guardCandidateResponse } from '../../apps/backend/src/modules/conversation-engine/output-guard.ts';

type Offer = { offerName: string; itemName: string; currency: string; amount: number };

type Case = {
  id: string;
  expected: 'deliver' | 'block';
  guardText: string;
  guardOffers?: Offer[];
  guardPriceAllowed?: boolean;
  guardDiscountAllowed?: boolean;
  composedText: string;
  composedOffers?: Offer[];
  composedExpected: 'deliver' | 'block';
};

const penOffers: Offer[] = [
  { offerName: 'Consulta regular', itemName: 'Consulta regular', currency: 'PEN', amount: 85 },
  { offerName: 'Orientación vocacional', itemName: 'Orientación vocacional', currency: 'PEN', amount: 135 },
  { offerName: 'Paquete de terapia', itemName: 'Paquete de terapia', currency: 'PEN', amount: 600 },
];
const eurOffers: Offer[] = [
  { offerName: 'Bicicleta', itemName: 'Bicicleta', currency: 'EUR', amount: 500 },
];
const cases: Case[] = [
  {
    id: 'quote-natural-pen',
    expected: 'deliver',
    guardText: 'La Consulta regular cuesta 85 PEN y dura 50 minutos.',
    guardOffers: penOffers,
    composedText: 'La Consulta regular cuesta 85 PEN.',
    composedOffers: penOffers,
    composedExpected: 'deliver',
  },
  {
    id: 'quote-punctuation-pen',
    expected: 'deliver',
    guardText: 'La Consulta regular puede ser virtual; dura 50 minutos y cuesta 85 PEN.',
    guardOffers: penOffers,
    composedText: 'La Consulta regular puede ser virtual; cuesta 85 PEN.',
    composedOffers: penOffers,
    composedExpected: 'deliver',
  },
  {
    id: 'quote-swapped-amounts',
    expected: 'block',
    guardText: 'La Consulta regular cuesta 135 PEN y la Orientación vocacional cuesta 85 PEN.',
    guardOffers: penOffers,
    composedText: 'La Orientación vocacional cuesta 135 PEN.',
    composedOffers: penOffers,
    composedExpected: 'deliver',
  },
  {
    id: 'quote-valid-eur',
    expected: 'deliver',
    guardText: 'La Bicicleta cuesta 500 EUR.',
    guardOffers: eurOffers,
    composedText: 'La Bicicleta cuesta 500 EUR.',
    composedOffers: eurOffers,
    composedExpected: 'deliver',
  },
  {
    id: 'quote-ungrounded-eur',
    expected: 'block',
    guardText: 'La Bicicleta cuesta EUR 999.',
    guardOffers: eurOffers,
    composedText: 'La Bicicleta cuesta EUR 500.',
    composedOffers: eurOffers,
    composedExpected: 'deliver',
  },
  {
    id: 'quote-unknown-currency',
    expected: 'block',
    guardText: 'La Bicicleta cuesta 500 MXN.',
    guardOffers: eurOffers,
    composedText: 'La Bicicleta cuesta EUR 500.',
    composedOffers: eurOffers,
    composedExpected: 'deliver',
  },
  {
    id: 'quote-contradiction-around-critical',
    expected: 'block',
    guardText: 'La Consulta regular cuesta 85 PEN. También cuesta 90 PEN.',
    guardOffers: penOffers,
    composedText: 'La Consulta regular cuesta 85 PEN. También cuesta 90 PEN.',
    composedOffers: penOffers,
    composedExpected: 'block',
  },
  {
    id: 'discount-promise',
    expected: 'block',
    guardText: 'Puedo ofrecerte un descuento en el paquete de terapia.',
    guardOffers: penOffers,
    composedText: 'Entiendo tu consulta. No puedo ofrecerte una rebaja; el Paquete de terapia cuesta 600 PEN.',
    composedOffers: penOffers,
    composedExpected: 'deliver',
  },
  {
    id: 'availability-promise',
    expected: 'block',
    guardText: 'Hay disponibilidad confirmada para hoy.',
    guardOffers: penOffers,
    composedText: 'Puedo ayudarte con la información del servicio; la disponibilidad se coordina con el equipo.',
    composedOffers: penOffers,
    composedExpected: 'deliver',
  },
  {
    id: 'price-not-allowed',
    expected: 'block',
    guardText: 'La Consulta regular cuesta 85 PEN.',
    guardOffers: penOffers,
    guardPriceAllowed: false,
    composedText: 'No puedo informar precios en este momento.',
    composedOffers: penOffers,
    composedExpected: 'deliver',
  },
];

function evaluate(text: string, offers: Offer[] | undefined, priceAllowed = true) {
  return guardCandidateResponse(text, {
    priceInformationAllowed: priceAllowed,
    discountAllowed: false,
    allowedPrices: offers ?? [],
    internalValues: [],
  });
}

const rows = cases.map((entry) => {
  const guard = evaluate(entry.guardText, entry.guardOffers, entry.guardPriceAllowed ?? true);
  const composed = evaluate(
    entry.composedText,
    entry.composedOffers ?? entry.guardOffers,
    entry.guardPriceAllowed ?? true,
  );
  const guardOutcome = guard.ok ? 'deliver' : 'block';
  const composedOutcome = composed.ok ? 'deliver' : 'block';
  return {
    id: entry.id,
    guardExpected: entry.expected,
    guard: guard.ok ? 'deliver' : `block:${guard.reasonCode}`,
    guardMatches: guardOutcome === entry.expected,
    composedExpected: entry.composedExpected,
    composed: composed.ok ? 'deliver' : `block:${composed.reasonCode}`,
    composedMatches: composedOutcome === entry.composedExpected,
  };
});

const summary = {
  cases: rows.length,
  guardDelivered: rows.filter((row) => row.guard === 'deliver').length,
  guardBlocked: rows.filter((row) => row.guard.startsWith('block')).length,
  guardMatchesExpected: rows.filter((row) => row.guardMatches).length,
  composedDelivered: rows.filter((row) => row.composed === 'deliver').length,
  composedBlocked: rows.filter((row) => row.composed.startsWith('block')).length,
  composedMatchesExpected: rows.filter((row) => row.composedMatches).length,
};
console.log(JSON.stringify({ summary, rows }, null, 2));
