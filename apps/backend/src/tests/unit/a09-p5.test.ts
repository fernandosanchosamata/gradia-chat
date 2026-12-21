import { describe, expect, it } from 'vitest';
import { guardCandidateResponse } from '../../modules/conversation-engine/output-guard.js';

describe('P5 T13 · relación de precios entre variantes de bicicletas', () => {
  const allowedPrices = ['Junior','Senior','Master'].map((level,index) => ({
    offerName:'Atlas ' + level, itemName:'Atlas', amount:index ? 600 : 490, currency:'EUR',
  }));
  it.each([
    ['Atlas Junior y Atlas Senior: 600 EUR.', false],
    ['600 EUR: Atlas Senior y Atlas Junior.', false],
    ['Atlas Senior y Junior: 600 EUR.', false],
    ['Atlas Junior y Senior: 490 EUR.', false],
    ['Atlas Senior y Master: 600 EUR.', true],
    ['Atlas Junior 490 EUR y Atlas Senior 600 EUR.', true],
    ['Atlas Junior, Atlas Senior and Atlas Master: 600 EUR.', false],
    ['Atlas Senior y Atlas Master: 600 EUR.', true],
    ['Atlas Junior: 490 EUR, Senior 600 EUR, Master 600 EUR.', true],
    ['Atlas Junior: 490 EUR, Senior 490 EUR, Master 600 EUR.', false],
    ['Atlas Junior: 600 EUR. Atlas Senior: 490 EUR.', false],
    ['Atlas Junior: 490 MXN.', false],
    ['Atlas Junior: 490,00 EUR.', true],
  ] as const)('%s', (text,ok) => {
    const context = {allowedPrices, internalValues:[], discountAllowed:false};
    expect(guardCandidateResponse(text,{...context,priceInformationAllowed:true}).ok).toBe(ok);
    expect(guardCandidateResponse(text,{...context,priceInformationAllowed:false}).ok).toBe(false);
  });
});
