import { describe, expect, it } from 'vitest';
import type { CatalogOffer } from '../../modules/catalog/catalog-contracts.js';
import { aliasOfferFrom, publicNameTokensMatch } from '../../modules/conversation-engine/public-catalog-match.js';

function offer(name: string, offerRef = 'A'): CatalogOffer {
  return {
    offerRef, name, itemName: name, kind: 'service', description: '', currency: 'PEN',
    priceAmount: '100', commercialConditions: '', updatedAt: '',
  };
}

describe('coincidencia parcial de nombres públicos', () => {
  it.each([
    ['consulta regular', 'Consulta o sesión regular'],
    ['Consulta Junior', 'Consulta o sesión regular Junior'],
    ['consulta regular Junior', 'Consulta o sesión regular Junior'],
    ['paquete de terapia', 'Terapia: primer paquete'],
    ['curso básico de fotografía', 'Fotografía: curso básico'],
  ])('admite %s para %s sin perder el calificador final', (query, name) => {
    expect(publicNameTokensMatch(query, name)).toBe(true);
  });

  it.each([
    ['curso de fotografía', 'Fotografía: curso básico'],
    ['consulta', 'Consulta o sesión regular'],
    ['consulta regular', 'Consulta o sesión regular Senior'],
    ['consulta regular avanzada', 'Consulta o sesión regular'],
    ['consulta Junior', 'Consulta o sesión regular Senior'],
    ['paquete', 'Terapia: primer paquete'],
  ])('rechaza la forma parcial %s para %s', (query, name) => {
    expect(publicNameTokensMatch(query, name)).toBe(false);
  });

  it('solo devuelve una oferta cuando la coincidencia pública es única', () => {
    const planA = offer('Plan A básico', 'A');
    expect(aliasOfferFrom([planA], 'plan básico')).toBe(planA);
    expect(aliasOfferFrom([planA, offer('Plan B básico', 'B')], 'plan básico')).toBeNull();
    expect(aliasOfferFrom([offer('Plan A básico', 'A'), offer('Plan A básico', 'A2')], 'plan básico')).toBeNull();
    expect(aliasOfferFrom([], 'plan básico')).toBeNull();
  });
});
