import { AppError } from '../../infrastructure/errors.js';
import type { PostgresDatabase } from '../../infrastructure/postgres/database.js';
import { isUuid } from '../../infrastructure/postgres/database.js';
import { getAssistantForTenant } from '../assistant-config/assistant-repository.js';
import {
  parseIngestInboundInput,
  type IngestInboundResult,
} from './conversation-contracts.js';
import {
  allocateConversationMessageSeqRepository,
  findInboundByProviderMessageRepository,
  getConnectionForTenantRepository,
  getOrCreateContactRepository,
  getOrCreateConversationRepository,
  insertInboundMessageRepository,
  insertPendingTurnRepository,
} from './conversation-repository.js';

export interface ConversationService {
  ingestInbound(tenantId: string, input: unknown): Promise<IngestInboundResult>;
}

export function createConversationService(db: PostgresDatabase): ConversationService {
  return {
    async ingestInbound(tenantId, input): Promise<IngestInboundResult> {
      if (!isUuid(tenantId)) throw new Error('tenant_id inválido');
      const parsed = parseIngestInboundInput(input);
      return db.withTenant(tenantId, async (client) => {
        const connection = await getConnectionForTenantRepository(client, tenantId);
        if (!connection) throw new AppError('not_found', 404, 'Conexión no configurada');
        const assistant = await getAssistantForTenant(client, tenantId);
        if (!assistant) throw new AppError('not_found', 404, 'Asistente no encontrado');

        const contact = await getOrCreateContactRepository(
          client,
          tenantId,
          connection.id,
          parsed.externalContactKey,
        );
        const conversation = await getOrCreateConversationRepository(
          client,
          tenantId,
          connection.id,
          contact.id,
          assistant.id,
        );

        if (parsed.providerMessageId) {
          const existing = await findInboundByProviderMessageRepository(
            client,
            tenantId,
            connection.id,
            parsed.providerMessageId,
          );
          if (existing) {
            return {
              contactId: contact.id,
              conversationId: conversation.id,
              messageId: existing.messageId,
              turnId: existing.turnId,
            };
          }
        }

        const seq = await allocateConversationMessageSeqRepository(
          client,
          tenantId,
          conversation.id,
          true,
        );
        const messageId = await insertInboundMessageRepository(client, {
          tenantId,
          conversationId: conversation.id,
          connectionId: connection.id,
          seq,
          body: parsed.text,
          ...(parsed.providerMessageId !== undefined
            ? { providerMessageId: parsed.providerMessageId }
            : {}),
        });
        const turnId = await insertPendingTurnRepository(client, {
          tenantId,
          conversationId: conversation.id,
          inboundMessageId: messageId,
          configRevision: assistant.configRevision,
          attentionEpoch: conversation.attentionEpoch,
          activationEpoch: assistant.activationEpoch,
        });
        return {
          contactId: contact.id,
          conversationId: conversation.id,
          messageId,
          turnId,
        };
      });
    },
  };
}
