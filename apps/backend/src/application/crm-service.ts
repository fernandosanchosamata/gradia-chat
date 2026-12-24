import type { PostgresDatabase } from '../infrastructure/postgres/database.js';
import { AppError } from '../infrastructure/errors.js';
import type { AssistantProfile } from '../modules/assistant-config/assistant-repository.js';
import {
  getAssistantForTenant,
  updateAssistantActivationRecord,
  updateAssistantConfigRecord,
} from '../modules/assistant-config/assistant-repository.js';
import type { AssistantConfigUpdate } from '../modules/assistant-config/assistant-schema.js';
import type { ConnectionProfile } from '../modules/channels/connection-repository.js';
import { getConnectionForTenant } from '../modules/channels/connection-repository.js';
import { createCatalogService } from '../modules/catalog/catalog-service.js';
import {
  authorize,
  requireMemberActor,
  requirePlatformAdminActor,
} from '../modules/identity/authorization.js';
import type { Actor } from '../modules/identity/permissions.js';
import type {
  PlatformTenantSummary,
  TenantMemberSummary,
  TenantProfile,
} from '../modules/identity/tenant-repository.js';
import {
  getTenantProfile,
  listPlatformTenants,
  listTenantMembers,
} from '../modules/identity/tenant-repository.js';
import {
  createConversationService,
  type ConversationService,
} from '../modules/conversations/conversation-service.js';
import type {
  ConversationHistoryResponse,
  ConversationListResponse,
} from '../modules/conversations/conversation-contracts.js';
import {
  createTurnTraceStore,
  type TurnTraceRecord,
} from '../modules/tracing/turn-trace-repository.js';

export interface CrmService {
  getTenantProfile(actor: Actor): Promise<TenantProfile>;
  getAssistantProfile(actor: Actor): Promise<AssistantProfile>;
  updateAssistantConfig(actor: Actor, input: AssistantConfigUpdate): Promise<AssistantProfile>;
  updateAssistantActivation(actor: Actor, enabled: boolean): Promise<AssistantProfile>;
  getConnectionProfile(actor: Actor): Promise<ConnectionProfile>;
  listTenantMembers(actor: Actor): Promise<TenantMemberSummary[]>;
  listPlatformTenants(actor: Actor): Promise<PlatformTenantSummary[]>;
  listConversations(actor: Actor, query: unknown): Promise<ConversationListResponse>;
  getConversationHistory(
    actor: Actor,
    conversationId: string,
    query: unknown,
  ): Promise<ConversationHistoryResponse>;
  listConversationTraces(
    actor: Actor,
    conversationId: string,
    query: unknown,
  ): Promise<{ traces: TurnTraceRecord[] }>;
  archiveConversation(actor: Actor, conversationId: string): Promise<{ conversation: unknown }>;
}

export function createCrmService(db: PostgresDatabase): CrmService {
  const conversations: ConversationService = createConversationService(db);
  const traces = createTurnTraceStore(db);
  const catalog = createCatalogService(db);

  return {
    async getTenantProfile(actor: Actor): Promise<TenantProfile> {
      authorize(actor, 'tenant.read');
      const member = requireMemberActor(actor);
      return db.withTenant(member.tenantId, async (client) => {
        const tenant = await getTenantProfile(client, member.tenantId);
        if (!tenant) throw new AppError('not_found', 404, 'Negocio no encontrado');
        return tenant;
      });
    },

    async getAssistantProfile(actor: Actor): Promise<AssistantProfile> {
      authorize(actor, 'assistant.read');
      const member = requireMemberActor(actor);
      return db.withTenant(member.tenantId, async (client) => {
        const assistant = await getAssistantForTenant(client, member.tenantId);
        if (!assistant) throw new AppError('not_found', 404, 'Asistente no encontrado');
        return assistant;
      });
    },

    async updateAssistantConfig(
      actor: Actor,
      input: AssistantConfigUpdate,
    ): Promise<AssistantProfile> {
      authorize(actor, 'assistant.manage');
      const member = requireMemberActor(actor);
      if (input.business.defaultOfferRef) {
        const offer = await catalog.getOffer(member.tenantId, input.business.defaultOfferRef);
        if (offer.status !== 'found') {
          throw new AppError('invalid_request', 400, 'Servicio recomendado no disponible en el catálogo');
        }
      }
      return db.withTenant(member.tenantId, async (client) => {
        const assistant = await updateAssistantConfigRecord(client, member.tenantId, input);
        if (!assistant) throw new AppError('not_found', 404, 'Asistente no encontrado');
        return assistant;
      });
    },

    async updateAssistantActivation(actor: Actor, enabled: boolean): Promise<AssistantProfile> {
      authorize(actor, 'assistant.manage');
      const member = requireMemberActor(actor);
      return db.withTenant(member.tenantId, async (client) => {
        const assistant = await updateAssistantActivationRecord(
          client,
          member.tenantId,
          enabled,
        );
        if (!assistant) throw new AppError('not_found', 404, 'Asistente no encontrado');
        return assistant;
      });
    },

    async getConnectionProfile(actor: Actor): Promise<ConnectionProfile> {
      authorize(actor, 'connection.read');
      const member = requireMemberActor(actor);
      return db.withTenant(member.tenantId, async (client) => {
        const connection = await getConnectionForTenant(client, member.tenantId);
        if (!connection) throw new AppError('not_found', 404, 'Conexión no encontrada');
        return connection;
      });
    },

    async listTenantMembers(actor: Actor): Promise<TenantMemberSummary[]> {
      authorize(actor, 'members.read');
      const member = requireMemberActor(actor);
      return db.withTenant(member.tenantId, async (client) =>
        listTenantMembers(client, member.tenantId),
      );
    },

    async listPlatformTenants(actor: Actor): Promise<PlatformTenantSummary[]> {
      authorize(actor, 'platform.tenants.read');
      const platformAdmin = requirePlatformAdminActor(actor);
      return listPlatformTenants(db.pool, platformAdmin.userId);
    },

    async listConversations(actor: Actor, query: unknown): Promise<ConversationListResponse> {
      authorize(actor, 'conversations.read');
      const member = requireMemberActor(actor);
      return conversations.listConversations(member.tenantId, query);
    },

    async getConversationHistory(
      actor: Actor,
      conversationId: string,
      query: unknown,
    ): Promise<ConversationHistoryResponse> {
      authorize(actor, 'conversations.read');
      const member = requireMemberActor(actor);
      const history = await conversations.getConversationHistory(
        member.tenantId,
        conversationId,
        query,
      );
      if (!history) throw new AppError('not_found', 404, 'Conversación no encontrada');
      return history;
    },

    async listConversationTraces(
      actor: Actor,
      conversationId: string,
      query: unknown,
    ): Promise<{ traces: TurnTraceRecord[] }> {
      authorize(actor, 'conversations.read');
      const member = requireMemberActor(actor);
      const rawLimit = (query as { limit?: unknown } | null)?.limit;
      const parsed = typeof rawLimit === 'string' && /^\d{1,3}$/.test(rawLimit.trim())
        ? Number(rawLimit.trim())
        : 20;
      const history = await conversations.getConversationHistory(member.tenantId, conversationId, {});
      if (!history) throw new AppError('not_found', 404, 'Conversación no encontrada');
      return { traces: await traces.list(member.tenantId, conversationId, parsed) };
    },

    async archiveConversation(actor: Actor, conversationId: string): Promise<{ conversation: unknown }> {
      authorize(actor, 'conversations.manage');
      const member = requireMemberActor(actor);
      const conversation = await conversations.archiveConversation(
        member.tenantId,
        conversationId,
        member.userId,
      );
      return { conversation };
    },
  };
}
