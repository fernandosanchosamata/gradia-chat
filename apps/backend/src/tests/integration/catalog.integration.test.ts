import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { AppConfig } from '../../config/config.js';
import { PostgresDatabase } from '../../infrastructure/postgres/database.js';
import {
  encodeCatalogOfferRef,
  type CatalogOffer,
  type CatalogSearchResult,
} from '../../modules/catalog/catalog-contracts.js';
import { createCatalogService } from '../../modules/catalog/catalog-service.js';
import type { CatalogService } from '../../modules/catalog/catalog-service.js';
import {
  TENANT_ALPHA,
  TENANT_BETA,
  createAdminPool,
  createRuntimeClient,
  loadIntegrationConfig,
} from '../helpers/local-env.js';

const ITEM_NOTEBOOK = 'd1111111-1111-4111-8111-111111111101';
const ITEM_PLAN = 'd1111111-1111-4111-8111-111111111102';
const ITEM_INACTIVE = 'd1111111-1111-4111-8111-111111111103';
const ITEM_INTERNAL = 'd1111111-1111-4111-8111-111111111104';
const ITEM_ZERO_PRICE = 'd1111111-1111-4111-8111-111111111105';
const ITEM_BETA_SERVICE = 'd2222222-2222-4222-8222-222222222201';
const ITEM_BETA_TEMPLATE = 'd2222222-2222-4222-8222-222222222202';
const ITEM_BETA_INTERNAL = 'd2222222-2222-4222-8222-222222222203';

const VARIANT_BASIC = 'e1111111-1111-4111-8111-111111111201';
const VARIANT_PLUS = 'e1111111-1111-4111-8111-111111111202';
const VARIANT_INTERNAL_PROJECTED = 'e1111111-1111-4111-8111-111111111203';
const VARIANT_INACTIVE = 'e1111111-1111-4111-8111-111111111204';
const VARIANT_NULL_PRICE = 'e1111111-1111-4111-8111-111111111205';
const VARIANT_INTERNAL_NO_LABEL = 'e1111111-1111-4111-8111-111111111206';
const VARIANT_BETA_ESSENTIAL = 'e2222222-2222-4222-8222-222222222301';
const VARIANT_BETA_FULL = 'e2222222-2222-4222-8222-222222222302';
const VARIANT_BETA_INACTIVE = 'e2222222-2222-4222-8222-222222222303';

function findItem(result: CatalogSearchResult, name: string) {
  return result.items.find((item) => item.name === name);
}

function findOffer(result: CatalogSearchResult, offerName: string): CatalogOffer | undefined {
  for (const item of result.items) {
    const offer = item.offers.find((candidate) => candidate.name === offerName);
    if (offer) return offer;
  }
  return undefined;
}

describe('BL-A03 - catálogo relacional, oferta pública y aislamiento', () => {
  let config: AppConfig;
  let db: PostgresDatabase;
  let catalog: CatalogService;
  let adminPool: ReturnType<typeof createAdminPool>;

  beforeAll(() => {
    config = loadIntegrationConfig();
    db = new PostgresDatabase(config.database);
    catalog = createCatalogService(db);
    adminPool = createAdminPool();
  });

  afterAll(async () => {
    await db?.close();
    await adminPool?.end();
  });

  it('ofrece solo ítems activos y públicos con sus variantes elegibles y precios oficiales', async () => {
    const result = await catalog.searchCatalog(TENANT_ALPHA, {});
    expect(result.status).toBe('found');

    const names = result.items.map((item) => item.name);
    expect(names).toContain('Cuaderno ecológico A5');
    expect(names).toContain('Plan de suministros de oficina');
    expect(names).toContain('Muestra de papel reciclado');
    expect(names).not.toContain('Producto descontinuado de prueba');
    expect(names).not.toContain('Servicio interno de prueba');

    const notebook = findItem(result, 'Cuaderno ecológico A5');
    expect(notebook?.offers).toHaveLength(1);
    expect(notebook?.offers[0]).toMatchObject({
      name: 'Cuaderno ecológico A5',
      itemName: 'Cuaderno ecológico A5',
      currency: 'PEN',
      priceAmount: '12.5000',
    });

    const plan = findItem(result, 'Plan de suministros de oficina');
    expect(plan).toBeDefined();
    const planOffers = plan?.offers ?? [];
    expect(planOffers.map((offer) => offer.name).sort()).toEqual([
      'Plan Ampliado',
      'Plan a Medida',
      'Plan Básico',
      'Plan Especializado',
    ].sort());
    const byName = new Map(planOffers.map((offer) => [offer.name, offer]));
    expect(byName.get('Plan Básico')?.priceAmount).toBe('49.0000');
    expect(byName.get('Plan Ampliado')?.priceAmount).toBe('89.0000');
    expect(byName.get('Plan Especializado')?.priceAmount).toBe('129.0000');
    // Variante con precio nulo: no se rellena con el precio base 99.0000 del ítem.
    expect(byName.get('Plan a Medida')?.priceAmount).toBeNull();
    expect(planOffers.some((offer) => offer.priceAmount === '99.0000')).toBe(false);

    // Precio cero informado no se confunde con precio nulo.
    const zero = findItem(result, 'Muestra de papel reciclado');
    expect(zero?.offers[0]?.priceAmount).toBe('0.0000');
    expect(zero?.offers[0]?.priceAmount).not.toBeNull();

    const serialized = JSON.stringify(result);
    expect(serialized).not.toContain(ITEM_NOTEBOOK);
    expect(serialized).not.toContain(ITEM_PLAN);
    expect(serialized).not.toContain(VARIANT_BASIC);
    expect(serialized).not.toContain('Plan interno especializado');
    expect(serialized).not.toContain('Borrador interno sin proyección');
    expect(serialized).not.toContain('Plan Descontinuado');
    expect(serialized).not.toContain('Servicio interno de prueba');
    expect(serialized).not.toContain('visibility');
    expect(serialized).not.toContain('tenantId');
  });

  it('filtra por texto y tipo sin mezclar catálogos ni dominios entre tenants', async () => {
    const byQuery = await catalog.searchCatalog(TENANT_ALPHA, { query: 'ecológico' });
    expect(byQuery.items.map((item) => item.name)).toEqual(['Cuaderno ecológico A5']);
    expect(byQuery.items.flatMap((item) => item.offers).map((offer) => offer.name)).toEqual([
      'Cuaderno ecológico A5',
    ]);

    const byVariantProjection = await catalog.searchCatalog(TENANT_ALPHA, {
      query: 'especializado',
    });
    expect(byVariantProjection.items.map((item) => item.name)).toEqual([
      'Plan de suministros de oficina',
    ]);
    expect(findOffer(byVariantProjection, 'Plan Especializado')).toBeDefined();

    const products = await catalog.searchCatalog(TENANT_ALPHA, { kind: 'product' });
    expect(products.items.every((item) => item.kind === 'product')).toBe(true);
    expect(products.items.map((item) => item.name)).not.toContain('Plan de suministros de oficina');

    const services = await catalog.searchCatalog(TENANT_ALPHA, { kind: 'service' });
    expect(services.items.map((item) => item.name)).toEqual(['Plan de suministros de oficina']);

    const beta = await catalog.searchCatalog(TENANT_BETA, {});
    expect(beta.items.map((item) => item.name)).toEqual([
      'Diseño de identidad visual',
      'Plantilla de presentaciones',
    ]);
    const betaSerialized = JSON.stringify(beta);
    expect(betaSerialized).not.toContain('Cuaderno ecológico A5');
    expect(betaSerialized).not.toContain('Plan de suministros de oficina');
    expect(betaSerialized).not.toContain(ITEM_BETA_INTERNAL);

    const betaService = findItem(beta, 'Diseño de identidad visual');
    expect(betaService?.offers.map((offer) => [offer.name, offer.priceAmount, offer.currency])).toEqual([
      ['Esencial', '350.0000', 'USD'],
      ['Integral', '750.0000', 'USD'],
    ]);
    const betaOffers = beta.items.flatMap((item) => item.offers);
    expect(betaOffers.some((offer) => offer.name === 'Integral legado')).toBe(false);

    const limited = await catalog.searchCatalog(TENANT_ALPHA, { limit: 1 });
    expect(limited.items).toHaveLength(1);
  });

  it('getOffer devuelve solo ofertas vigentes y rechaza referencias ajenas o no elegibles', async () => {
    const alpha = await catalog.searchCatalog(TENANT_ALPHA, {});
    const notebookOffer = findOffer(alpha, 'Cuaderno ecológico A5');
    const basicOffer = findOffer(alpha, 'Plan Básico');
    const projectedOffer = findOffer(alpha, 'Plan Especializado');
    const nullPriceOffer = findOffer(alpha, 'Plan a Medida');
    expect(notebookOffer).toBeDefined();
    expect(basicOffer).toBeDefined();
    expect(projectedOffer).toBeDefined();
    expect(nullPriceOffer).toBeDefined();

    const notebook = await catalog.getOffer(TENANT_ALPHA, notebookOffer!.offerRef);
    expect(notebook).toEqual({ status: 'found', offer: notebookOffer });

    const basic = await catalog.getOffer(TENANT_ALPHA, basicOffer!.offerRef);
    expect(basic).toEqual({ status: 'found', offer: basicOffer });
    expect(basic.status === 'found' && basic.offer.priceAmount).toBe('49.0000');

    const projected = await catalog.getOffer(TENANT_ALPHA, projectedOffer!.offerRef);
    expect(projected).toEqual({ status: 'found', offer: projectedOffer });
    expect(projected.status === 'found' && projected.offer.name).toBe('Plan Especializado');
    expect(JSON.stringify(projected)).not.toContain('Plan interno especializado');

    const nullPrice = await catalog.getOffer(TENANT_ALPHA, nullPriceOffer!.offerRef);
    expect(nullPrice.status).toBe('found');
    expect(nullPrice.status === 'found' && nullPrice.offer.priceAmount).toBeNull();

    // La referencia base del ítem con variantes no es una oferta elegible.
    const baseRefOfPlan = encodeCatalogOfferRef({ type: 'item', id: ITEM_PLAN });
    expect(await catalog.getOffer(TENANT_ALPHA, baseRefOfPlan)).toEqual({ status: 'not_found' });

    for (const ref of [
      encodeCatalogOfferRef({ type: 'item', id: ITEM_INACTIVE }),
      encodeCatalogOfferRef({ type: 'item', id: ITEM_INTERNAL }),
      encodeCatalogOfferRef({ type: 'variant', id: VARIANT_INACTIVE }),
      encodeCatalogOfferRef({ type: 'variant', id: VARIANT_INTERNAL_NO_LABEL }),
      encodeCatalogOfferRef({ type: 'variant', id: VARIANT_BETA_INACTIVE }),
    ]) {
      expect(await catalog.getOffer(TENANT_ALPHA, ref)).toEqual({ status: 'not_found' });
    }

    // Referencias de Alpha no resuelven con Beta y viceversa.
    const beta = await catalog.searchCatalog(TENANT_BETA, {});
    const betaOffer = findOffer(beta, 'Esencial');
    expect(betaOffer).toBeDefined();
    expect(await catalog.getOffer(TENANT_ALPHA, betaOffer!.offerRef)).toEqual({
      status: 'not_found',
    });
    expect(await catalog.getOffer(TENANT_BETA, basicOffer!.offerRef)).toEqual({
      status: 'not_found',
    });
    expect(
      await catalog.getOffer(TENANT_BETA, encodeCatalogOfferRef({ type: 'item', id: ITEM_BETA_SERVICE })),
    ).toEqual({ status: 'not_found' });
    expect(
      await catalog.getOffer(TENANT_BETA, encodeCatalogOfferRef({ type: 'variant', id: VARIANT_BETA_FULL })),
    ).toMatchObject({ status: 'found' });

    expect(await catalog.getOffer(TENANT_ALPHA, 'referencia-invalida')).toEqual({
      status: 'not_found',
    });
    expect(
      await catalog.getOffer(TENANT_ALPHA, encodeCatalogOfferRef({ type: 'item', id: ITEM_ZERO_PRICE })),
    ).toMatchObject({ status: 'found', offer: { priceAmount: '0.0000' } });
    expect(await catalog.getOffer(TENANT_ALPHA, encodeCatalogOfferRef({ type: 'item', id: ITEM_BETA_TEMPLATE }))).toEqual({
      status: 'not_found',
    });
    expect(await catalog.getOffer(TENANT_BETA, encodeCatalogOfferRef({ type: 'variant', id: VARIANT_BETA_ESSENTIAL }))).toMatchObject({
      status: 'found',
      offer: { priceAmount: '350.0000', currency: 'USD' },
    });
  });

  it('los cambios de precio o desactivación se reflejan en consultas posteriores', async () => {
    try {
      await adminPool.query(
        "update app.catalog_items set price_amount = 13.7500 where id = $1",
        [ITEM_NOTEBOOK],
      );
      const updated = await catalog.searchCatalog(TENANT_ALPHA, { query: 'cuaderno' });
      expect(findOffer(updated, 'Cuaderno ecológico A5')?.priceAmount).toBe('13.7500');

      await adminPool.query('update app.catalog_items set active = false where id = $1', [ITEM_NOTEBOOK]);
      const hidden = await catalog.searchCatalog(TENANT_ALPHA, { query: 'cuaderno' });
      expect(findItem(hidden, 'Cuaderno ecológico A5')).toBeUndefined();
      const ref = encodeCatalogOfferRef({ type: 'item', id: ITEM_NOTEBOOK });
      expect(await catalog.getOffer(TENANT_ALPHA, ref)).toEqual({ status: 'not_found' });

      // Padre inactivo invalida sus variantes aunque sigan activas.
      await adminPool.query('update app.catalog_items set active = false where id = $1', [ITEM_PLAN]);
      const planHidden = await catalog.searchCatalog(TENANT_ALPHA, { query: 'plan' });
      expect(findItem(planHidden, 'Plan de suministros de oficina')).toBeUndefined();
      expect(
        await catalog.getOffer(TENANT_ALPHA, encodeCatalogOfferRef({ type: 'variant', id: VARIANT_BASIC })),
      ).toEqual({ status: 'not_found' });
    } finally {
      await adminPool.query(
        "update app.catalog_items set price_amount = 12.5000, active = true where id = $1",
        [ITEM_NOTEBOOK],
      );
      await adminPool.query('update app.catalog_items set active = true where id = $1', [ITEM_PLAN]);
    }
  });

  it('Fase 1 · variante interna no expone ni busca su descripción y los términos se derivan por tenant', async () => {
    const alpha = await catalog.searchCatalog(TENANT_ALPHA, { query: 'especializado' });
    const projected = findOffer(alpha, 'Plan Especializado');
    expect(projected).toBeDefined();
    expect(projected?.description).toBe(findItem(alpha, 'Plan de suministros de oficina')?.description);
    expect(await catalog.getOffer(TENANT_ALPHA,projected!.offerRef)).toMatchObject({
      status:'found', offer:{description:projected!.description},
    });
    expect(JSON.stringify(projected)).not.toContain('Proyección pública');
    expect(await catalog.searchCatalog(TENANT_ALPHA, { query: 'Proyección pública' })).toMatchObject({
      items: [],
    });

    const termsAlpha = await catalog.listProtectedTerms(TENANT_ALPHA);
    expect(termsAlpha).toContain('Plan interno especializado');
    expect(termsAlpha).toContain('Servicio interno de prueba');
    expect(termsAlpha).not.toContain('Plan Especializado');
    expect(termsAlpha).not.toContain('Plan Básico');

    const termsBeta = await catalog.listProtectedTerms(TENANT_BETA);
    expect(termsBeta).toContain('Servicio interno de estudio');
    expect(termsBeta).not.toContain('Esencial');
  });

  it('RLS y grants impiden leer o modificar catálogo ajeno o fuera del tenant', async () => {
    const client = createRuntimeClient();
    await client.connect();
    try {
      const withoutContext = await client.query<{ count: string }>(
        'select count(*) from app.catalog_items',
      );
      expect(withoutContext.rows[0]?.count).toBe('0');

      await client.query('begin');
      await client.query("select set_config('app.tenant_id', $1, true)", [TENANT_ALPHA]);
      const alphaItems = await client.query<{ tenant_id: string }>(
        'select distinct tenant_id from app.catalog_items',
      );
      expect(alphaItems.rows).toEqual([{ tenant_id: TENANT_ALPHA }]);
      const alphaVariants = await client.query<{ tenant_id: string }>(
        'select distinct tenant_id from app.catalog_variants',
      );
      expect(alphaVariants.rows).toEqual([{ tenant_id: TENANT_ALPHA }]);
      await client.query('rollback');

      await client.query('begin');
      await client.query("select set_config('app.tenant_id', $1, true)", [TENANT_ALPHA]);
      let writeBlocked = false;
      try {
        await client.query(
          "update app.catalog_items set name = 'No permitido' where id = $1",
          [ITEM_NOTEBOOK],
        );
      } catch (error) {
        writeBlocked = (error as { code?: string }).code === '42501';
        await client.query('rollback');
      }
      expect(writeBlocked).toBe(true);
      if (!writeBlocked) await client.query('rollback');
    } finally {
      await client.end();
    }
  });
});
