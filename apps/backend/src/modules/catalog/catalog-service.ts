import type { PostgresDatabase } from '../../infrastructure/postgres/database.js';
import { isUuid } from '../../infrastructure/postgres/database.js';
import {
  decodeCatalogOfferRef,
  parseCatalogSearchQuery,
  type CatalogOfferResult,
  type CatalogSearchResult,
} from './catalog-contracts.js';
import {
  getEligibleOfferRepository,
  lowestEligibleRepository,
  listProtectedTermsRepository,
  searchCatalogRepository,
} from './catalog-repository.js';

export interface CatalogService {
  lowestEligible(tenantId: string, offerRef: string): Promise<CatalogOfferResult>;
  searchCatalog(tenantId: string, input?: unknown): Promise<CatalogSearchResult>;
  getOffer(tenantId: string, offerRef: string): Promise<CatalogOfferResult>;
  listProtectedTerms(tenantId: string): Promise<string[]>;
}

/**
 * Contrato de lectura del catálogo para el motor. El tenant siempre lo resuelve
 * el servidor; el LLM no puede elegirlo ni acceder a otro catálogo.
 */
export function createCatalogService(db: PostgresDatabase): CatalogService {
  return {
    async lowestEligible(tenantId, offerRef) {
      const ref = decodeCatalogOfferRef(offerRef);
      if (!isUuid(tenantId) || !ref) return { status: 'not_found' };
      return db.withTenant(tenantId, async client => {
        const offer = await lowestEligibleRepository(client, tenantId, ref);
        return offer ? { status: 'found' as const, offer } : { status: 'not_found' as const };
      });
    },
    async searchCatalog(tenantId: string, input?: unknown): Promise<CatalogSearchResult> {
      if (!isUuid(tenantId)) {
        throw new Error('tenant_id inválido para consultar el catálogo');
      }
      const query = parseCatalogSearchQuery(input);
      return db.withTenant(tenantId, async (client) => ({
        status: 'found' as const,
        items: await searchCatalogRepository(client, tenantId, query),
      }));
    },

    async getOffer(tenantId: string, offerRef: string): Promise<CatalogOfferResult> {
      if (!isUuid(tenantId)) {
        throw new Error('tenant_id inválido para consultar el catálogo');
      }
      const ref = decodeCatalogOfferRef(offerRef);
      if (!ref) return { status: 'not_found' };
      return db.withTenant(tenantId, async (client) => {
        const offer = await getEligibleOfferRepository(client, tenantId, ref);
        return offer ? { status: 'found' as const, offer } : { status: 'not_found' as const };
      });
    },

    async listProtectedTerms(tenantId: string): Promise<string[]> {
      if (!isUuid(tenantId)) {
        throw new Error('tenant_id inválido para consultar el catálogo');
      }
      return db.withTenant(tenantId, async (client) =>
        listProtectedTermsRepository(client, tenantId),
      );
    },
  };
}
