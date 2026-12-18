import { describe, expect, it } from 'vitest';
import { isAppError } from '../../infrastructure/errors.js';
import {
  decodeCatalogOfferRef,
  encodeCatalogOfferRef,
  parseCatalogSearchQuery,
} from '../../modules/catalog/catalog-contracts.js';

const ITEM_ID = 'd1111111-1111-4111-8111-111111111101';
const VARIANT_ID = 'e1111111-1111-4111-8111-111111111201';

describe('BL-A03 - contrato de consulta de catálogo', () => {
  it('normaliza la consulta y aplica límites y default seguro', () => {
    expect(parseCatalogSearchQuery(undefined)).toEqual({ query: '', limit: 10 });
    expect(parseCatalogSearchQuery({ query: '  cuaderno  ' })).toEqual({
      query: 'cuaderno',
      limit: 10,
    });
    expect(parseCatalogSearchQuery({ kind: 'service', limit: 3 })).toEqual({
      query: '',
      limit: 3,
      kind: 'service',
    });
  });

  it('rechaza parámetros desconocidos, tipo inválido o límites fuera de rango', () => {
    for (const input of [
      { query: 'x', tenantId: 'otro' },
      { query: 'x'.repeat(201) },
      { kind: 'subscription' },
      { limit: 0 },
      { limit: 21 },
      { limit: 1.5 },
      { limit: '5' },
      null,
    ]) {
      try {
        parseCatalogSearchQuery(input);
        throw new Error('Se esperaba rechazo de consulta');
      } catch (error) {
        expect(isAppError(error)).toBe(true);
        if (isAppError(error)) {
          expect(error.status).toBe(400);
          expect(error.code).toBe('invalid_request');
        }
      }
    }
  });

  it('codifica referencias internas opacas sin exponer UUIDs crudos y las decodifica', () => {
    const itemRef = encodeCatalogOfferRef({ type: 'item', id: ITEM_ID });
    const variantRef = encodeCatalogOfferRef({ type: 'variant', id: VARIANT_ID });
    expect(itemRef).not.toContain(ITEM_ID);
    expect(variantRef).not.toContain(VARIANT_ID);
    expect(itemRef).not.toBe(variantRef);
    expect(decodeCatalogOfferRef(itemRef)).toEqual({ type: 'item', id: ITEM_ID });
    expect(decodeCatalogOfferRef(variantRef)).toEqual({ type: 'variant', id: VARIANT_ID });
  });

  it('devuelve null para referencias inválidas', () => {
    for (const raw of [
      '',
      'no-es-una-referencia!',
      ITEM_ID,
      Buffer.from(`x:${ITEM_ID}`).toString('base64url'),
      Buffer.from('i:no-uuid').toString('base64url'),
      Buffer.from(`i:${ITEM_ID}extra`).toString('base64url'),
      'a'.repeat(101),
      undefined,
      null,
      123,
    ]) {
      expect(decodeCatalogOfferRef(raw)).toBeNull();
    }
  });
});
