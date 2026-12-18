import { createTool } from '@mastra/core/tools';
import {
  commercialPreferenceInputSchema,
  commercialSelectionInputSchema,
  type CommercialActionAuthorization,
} from '../commercial-control/commercial-contracts.js';
import type { CommercialControlService } from '../commercial-control/commercial-service.js';

export interface CommercialControlToolDependencies {
  authorization: CommercialActionAuthorization;
  commercialControl: CommercialControlService;
}

/**
 * Adaptadores finos de tools de Mastra al Control Plane. El contexto autorizado
 * (tenant, turno, fence, políticas, ofertas y hechos aceptados) se fija por
 * cierre desde el servidor; el modelo solo aporta la referencia o el valor.
 */
export function createCommercialControlTools(deps: CommercialControlToolDependencies) {
  const { authorization, commercialControl } = deps;

  const setCommercialSelection = createTool({
    id: 'setCommercialSelection',
    description:
      'Registra la selección comercial vigente de una oferta autorizada del catálogo de este turno. No confirma compra, pago, reserva ni disponibilidad.',
    inputSchema: commercialSelectionInputSchema,
    execute: async (inputData) => {
      return commercialControl.applySelection(authorization, inputData);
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
