import type { PostgresDatabase } from '../../infrastructure/postgres/database.js';
import { isUuid } from '../../infrastructure/postgres/database.js';
import { protectedText, publicFields } from './catalog-visibility.js';
import type { CatalogItemSummary, CatalogOffer } from './catalog-contracts.js';
import type pg from 'pg';
import {
  decodeCatalogOfferRef,
  parseCatalogSearchQuery,
  type CatalogOfferResult,
  type CatalogSearchResult,
} from './catalog-contracts.js';
import {
  getEligibleOfferRepository,
  lowestEligibleRepository,
  matchesInternalDefaultRepository,
  listProtectedTermsRepository,
  searchCatalogRepository,
} from './catalog-repository.js';

async function publicOffer(client: pg.PoolClient, tenantId: string, offer: CatalogOffer | null): Promise<CatalogOfferResult> {
  if (!offer) return {status:'not_found'};
  const hidden = protectedText(await listProtectedTermsRepository(client,tenantId));
  if (hidden(offer.name) || hidden(offer.itemName)) return {status:'not_found'};
  return {status:'found', offer:publicFields(offer,hidden)};
}

function normalizedPublicName(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

/** Variantes con la misma denominación pública se presentan como el default. */
export function projectPublicOffers(item: CatalogItemSummary): CatalogItemSummary {
  const preferred = item.offers.find((offer) => offer.isDefault);
  if (
    preferred &&
    item.offers.length > 1 &&
    item.offers.every(
      (offer) => normalizedPublicName(offer.name) === normalizedPublicName(preferred.name),
    )
  ) {
    return { ...item, offers: [preferred] };
  }
  return item;
}

export interface CatalogService {
  getTurnVisibility(tenantId:string, refs:readonly string[]): Promise<{terms:string[]; names:Map<string,string>}>;
  matchesInternalDefault(tenantId:string, offerRef:string, qualifier:string): Promise<boolean>;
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
    // Reuse the tenant scope and term filter for the bounded working-memory list.
    // These are labels for interpretation only. Revalidate when resolving an offer.
    async getTurnVisibility(tenantId, refs) {
      if (!isUuid(tenantId)) throw new Error('tenant_id inválido para consultar el catálogo');
      return db.withTenant(tenantId, async client=>{
        const terms = await listProtectedTermsRepository(client,tenantId);
        const hidden = protectedText(terms);
        const names = new Map<string,string>();
        for (const key of new Set(refs)) {
          const ref = decodeCatalogOfferRef(key);
          if (!ref) continue;
          const offer = await getEligibleOfferRepository(client,tenantId,ref);
          if (offer && !hidden(offer.name) && !hidden(offer.itemName)) names.set(key,offer.name);
        }
        return {terms,names};
      });
    },
    async matchesInternalDefault(tenantId,offerRef,qualifier) {
      const ref = decodeCatalogOfferRef(offerRef);
      if (!isUuid(tenantId) || !ref || !qualifier.trim()) return false;
      return db.withTenant(tenantId,client=>matchesInternalDefaultRepository(client,tenantId,ref,qualifier));
    },
    async lowestEligible(tenantId, offerRef) {
      const ref = decodeCatalogOfferRef(offerRef);
      if (!isUuid(tenantId) || !ref) return { status: 'not_found' };
      return db.withTenant(tenantId, async client => {
        const offer = await lowestEligibleRepository(client, tenantId, ref);
        return publicOffer(client,tenantId,offer);
      });
    },
    async searchCatalog(tenantId: string, input?: unknown): Promise<CatalogSearchResult> {
      if (!isUuid(tenantId)) {
        throw new Error('tenant_id inválido para consultar el catálogo');
      }
      const query = parseCatalogSearchQuery(input);
      return db.withTenant(tenantId, async client => {
        const hidden = protectedText(await listProtectedTermsRepository(client,tenantId));
        const languageResult = await client.query<{ language: string }>(
          `select language from app.assistants where tenant_id = $1::uuid`,
          [tenantId],
        );
        const language = languageResult.rows[0]?.language === 'en' ? 'english' : 'spanish';
        const rows = await searchCatalogRepository(client,tenantId,query,language);
        const items = rows.filter(item => !hidden(item.name)).flatMap(item => {
          const offers = item.offers.filter(o => !hidden(o.name)).map(o => publicFields(o,hidden));
          if (!offers.length) return [];
          return [projectPublicOffers({ ...publicFields(item, hidden), offers })];
        });
        return {status:'found' as const, items};
      });
    },

    async getOffer(tenantId: string, offerRef: string): Promise<CatalogOfferResult> {
      if (!isUuid(tenantId)) {
        throw new Error('tenant_id inválido para consultar el catálogo');
      }
      const ref = decodeCatalogOfferRef(offerRef);
      if (!ref) return { status: 'not_found' };
      return db.withTenant(tenantId, async (client) => {
        const offer = await getEligibleOfferRepository(client, tenantId, ref);
        return publicOffer(client,tenantId,offer);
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
