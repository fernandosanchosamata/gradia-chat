import { z } from 'zod';
import { createTool } from '@mastra/core/tools';
import {
  commercialPreferenceInputSchema,
  type CommercialActionAuthorization,
} from '../commercial-control/commercial-contracts.js';
import type { CommercialControlService } from '../commercial-control/commercial-service.js';
import type { CatalogItemSummary } from '../catalog/catalog-contracts.js';
import type { CatalogService } from '../catalog/catalog-service.js';
import type { CommercialOfferContext } from './agent-context.js';

export interface CommercialControlToolDependencies {
  authorization: CommercialActionAuthorization;
  commercialControl: CommercialControlService;
}

/**
 * Adaptadores finos de tools de Mastra al Control Plane. El contexto autorizado
 * (tenant, turno, fence, políticas, ofertas y hechos aceptados) se fija por
 * cierre desde el servidor; el modelo no transcribe IDs de ofertas.
 */
export function createCommercialControlTools(deps: CommercialControlToolDependencies) {
  const { authorization, commercialControl } = deps;

  const setCommercialSelection = createTool({
    id: 'setCommercialSelection',
    description:
      'Registra la selección comercial vigente de una oferta autorizada del catálogo de este turno. No confirma compra, pago, reserva ni disponibilidad.',
    inputSchema: z.strictObject({}),
    execute: async () => {
      const refs = authorization.authorizedOfferRefs;
      if (refs.length !== 1) return { status: 'blocked' as const, reasonCode: 'offer_not_authorized_for_turn' };
      return commercialControl.applySelection(authorization, { offerRef: refs[0]! });
    },
  });

  const recordPreference = createTool({
    id: 'recordPreference',
    description:
      'Registra o limpia una preferencia comercial explícita ya aceptada del cliente en este turno. No promete disponibilidad ni confirmación de cumplimiento.',
    inputSchema: commercialPreferenceInputSchema,
    execute: async (inputData) => {
      return commercialControl.applyPreference(authorization, inputData);
    },
  });

  return { setCommercialSelection, recordPreference };
}

export interface SearchCatalogToolDependencies {
  catalogService: CatalogService;
  tenantId: string;
  enabled: boolean;
  registerItems: (items: CatalogItemSummary[]) => CommercialOfferContext[];
}

/**
 * Tool de lectura del catálogo del tenant para el agente comercial. Devuelve
 * alias locales del turno; el motor registra las ofertas para validar `quote`,
 * componer precios con el composer y revalidar el aislamiento del tenant.
 */
export function createSearchCatalogTool(deps: SearchCatalogToolDependencies) {
  const cache = new Map<string, unknown>();
  return createTool({
    id: 'searchCatalog',
    description:
      'Busca servicios o productos públicos vigentes del catálogo del negocio. Úsala cuando necesites una oferta que no esté ya en el contexto del turno. Devuelve alias locales utilizables en bloques quote.',
    inputSchema: z.strictObject({
      query: z.string().trim().min(2).max(200),
    }),
    execute: async ({ query }) => {
      if (!deps.enabled) return { status: 'blocked' as const, reasonCode: 'capability_disabled' };
      const key = query.toLowerCase().replace(/\s+/g, ' ').trim();
      if (cache.has(key)) return cache.get(key);
      try {
        const result = await deps.catalogService.searchCatalog(deps.tenantId, { query, limit: 5 });
        const offers = deps.registerItems(result.items);
        const response = offers.length > 0
          ? { status: 'found' as const, offers }
          : { status: 'not_found' as const };
        cache.set(key, response);
        return response;
      } catch {
        return { status: 'unavailable' as const };
      }
    },
  });
}
