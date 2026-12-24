import { describe, expect, it, vi } from 'vitest';
import { parseAssistantConfigUpdate } from '../../modules/assistant-config/assistant-schema.js';
import { createSearchCatalogTool } from '../../modules/conversation-engine/commercial-tools.js';
import { projectPublicOffers, type CatalogService } from '../../modules/catalog/catalog-service.js';

const baseConfig = {
  identity: { name: 'Asistente', language: 'es' },
  business: {
    name: 'Negocio',
    description: 'Descripción',
    activity: 'Actividad',
    goal: 'Recomendar y facilitar la contratación de una consulta inicial.',
  },
  communication: { tone: 'cercano', formality: 'neutral', responseLength: 'breve', useEmojis: false },
  customInstructions: 'Instrucciones.',
  capabilities: {
    queryCatalog: true,
    queryKnowledge: true,
    recordPreferences: true,
    recommendAlternatives: true,
  },
  policies: {
    priceInformation: true,
    authorizedDiscount: false,
    knownAvailability: false,
    handoffOnPurchaseIntent: false,
    handoffOnUnauthorizedDiscount: false,
    handoffOnUnknownInformation: false,
  },
};

describe('BL-VS · orientación comercial configurable y herramienta de catálogo', () => {
  it('acepta defaultOfferRef opcional en la configuración del asistente', () => {
    const withoutRef = parseAssistantConfigUpdate(baseConfig);
    expect(withoutRef.business.defaultOfferRef).toBeUndefined();
    const withRef = parseAssistantConfigUpdate({
      ...baseConfig,
      business: { ...baseConfig.business, defaultOfferRef: 'v-abc' },
    });
    expect(withRef.business.defaultOfferRef).toBe('v-abc');
    const cleared = parseAssistantConfigUpdate({
      ...baseConfig,
      business: { ...baseConfig.business, defaultOfferRef: null },
    });
    expect(cleared.business.defaultOfferRef).toBeNull();
  });

  it('colapsa variantes con la misma denominación pública en la oferta predeterminada', () => {
    const base = {
      kind: 'service' as const,
      name: 'Consulta',
      description: '',
      currency: 'PEN',
      commercialConditions: '',
      updatedAt: new Date().toISOString(),
    };
    const offer = (ref: string, name: string, price: string, isDefault = false) => ({
      ...base,
      offerRef: ref,
      name,
      itemName: 'Consulta',
      priceAmount: price,
      ...(isDefault ? { isDefault: true } : {}),
    });
    const projected = projectPublicOffers({
      ...base,
      offers: [
        offer('v1', 'Consulta', '80.0000'),
        offer('v2', 'Consulta', '90.0000', true),
        offer('v3', 'Consulta', '90.0000'),
      ],
    });
    expect(projected.offers.map((item) => item.offerRef)).toEqual(['v2']);
    const distinct = projectPublicOffers({
      ...base,
      offers: [offer('v1', 'Básico', '50.0000'), offer('v2', 'Premium', '80.0000', true)],
    });
    expect(distinct.offers).toHaveLength(2);
  });

  it('searchCatalog registra ofertas del tenant y evita consultas duplicadas en el mismo turno', async () => {
    const searchCatalog = vi.fn(async () => ({
      status: 'found' as const,
      items: [{
        kind: 'service' as const,
        name: 'Consulta inicial',
        description: 'Consulta de orientación',
        currency: 'PEN',
        commercialConditions: 'Adelanto 50.00',
        updatedAt: new Date().toISOString(),
        offers: [],
      }],
    }));
    const registerItems = vi.fn(() => [{
      alias: 'offer-1',
      kind: 'service',
      name: 'Consulta inicial',
      itemName: 'Consulta inicial',
      description: 'Consulta de orientación',
      currency: 'PEN',
      priceAmount: '90.0000',
      commercialConditions: 'Adelanto 50.00',
    }]);
    const tool = createSearchCatalogTool({
      catalogService: { searchCatalog } as unknown as CatalogService,
      tenantId: '33333333-3333-4333-8333-333333333333',
      enabled: true,
      registerItems,
    });
    const first = await tool.execute!({ query: 'consulta inicial' }, {} as never);
    const second = await tool.execute!({ query: '  Consulta   Inicial ' }, {} as never);
    expect(searchCatalog).toHaveBeenCalledTimes(1);
    expect(registerItems).toHaveBeenCalledTimes(1);
    expect(first).toMatchObject({ status: 'found' });
    expect(second).toEqual(first);
  });

  it('searchCatalog respeta la capacidad deshabilitada y no busca en catálogo', async () => {
    const searchCatalog = vi.fn();
    const tool = createSearchCatalogTool({
      catalogService: { searchCatalog } as unknown as CatalogService,
      tenantId: '33333333-3333-4333-8333-333333333333',
      enabled: false,
      registerItems: vi.fn(() => []),
    });
    expect(await tool.execute!({ query: 'consulta' }, {} as never)).toEqual({
      status: 'blocked',
      reasonCode: 'capability_disabled',
    });
    expect(searchCatalog).not.toHaveBeenCalled();
  });
});
