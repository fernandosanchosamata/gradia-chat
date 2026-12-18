import { AppError } from '../../infrastructure/errors.js';
import type { PostgresDatabase } from '../../infrastructure/postgres/database.js';
import { isUuid } from '../../infrastructure/postgres/database.js';
import { getAssistantForTenant } from '../assistant-config/assistant-repository.js';
import {
  encodeConversationCursor,
  parseConversationHistoryQuery,
  parseConversationListQuery,
  parseIngestInboundInput,
  type ConversationHistoryResponse,
  type ConversationListResponse,
  type ConversationMessageSummary,
  type ConversationSummary,
  type IngestInboundResult,
} from './conversation-contracts.js';
import {
  allocateConversationMessageSeqRepository,
  findInboundByProviderMessageRepository,
  getConnectionForTenantRepository,
  getConversationSummaryRepository,
  getOrCreateContactRepository,
  getOrCreateConversationRepository,
  insertInboundMessageRepository,
  insertPendingTurnRepository,
  listConversationMessagesRepository,
  listConversationSummariesRepository,
  type ConversationMessageRecord,
  type ConversationSummaryRecord,
} from './conversation-repository.js';

export interface ConversationService {
  ingestInbound(tenantId: string, input: unknown): Promise<IngestInboundResult>;
  listConversations(tenantId: string, query: unknown): Promise<ConversationListResponse>;
  getConversationHistory(
    tenantId: string,
    conversationId: string,
    query: unknown,
  ): Promise<ConversationHistoryResponse | null>;
}

function toConversationSummary(record: ConversationSummaryRecord): ConversationSummary {
  return {
    id: record.id,
    contact: {
      displayName: record.contactDisplayName,
      externalContactKey: record.externalContactKey,
      phoneE164: record.phoneE164,
    },
    lastActivityAt: record.lastActivityAt,
    createdAt: record.createdAt,
  };
}

function toConversationMessage(record: ConversationMessageRecord): ConversationMessageSummary {
  return {
    id: record.id,
    seq: record.seq,
    direction: record.direction,
    origin: record.origin,
    kind: record.kind,
    body: record.body,
    deliveryStatus: record.deliveryStatus,
    createdAt: record.createdAt,
    acceptedAt: record.acceptedAt,
  };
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

    async listConversations(tenantId, query): Promise<ConversationListResponse> {
      if (!isUuid(tenantId)) throw new Error('tenant_id inválido');
      const parsed = parseConversationListQuery(query);
      const rows = await db.withTenant(tenantId, (client) =>
        listConversationSummariesRepository(client, tenantId, {
          limit: parsed.limit + 1,
          cursor: parsed.cursor,
        }),
      );
      const hasMore = rows.length > parsed.limit;
      const page = hasMore ? rows.slice(0, parsed.limit) : rows;
      const last = page[page.length - 1];
      return {
        conversations: page.map(toConversationSummary),
        nextCursor:
          hasMore && last
            ? encodeConversationCursor({
                lastActivityAt: last.cursorLastActivityAt,
                id: last.id,
              })
            : null,
      };
    },

    async getConversationHistory(
      tenantId,
      conversationId,
      query,
    ): Promise<ConversationHistoryResponse | null> {
      if (!isUuid(tenantId)) throw new Error('tenant_id inválido');
      if (!isUuid(conversationId)) {
        throw new AppError('invalid_request', 400, 'Conversación inválida');
      }
      const parsed = parseConversationHistoryQuery(query);
      const result = await db.withTenant(tenantId, async (client) => {
        const summary = await getConversationSummaryRepository(client, tenantId, conversationId);
        if (!summary) return null;
        const rows = await listConversationMessagesRepository(client, tenantId, conversationId, {
          limit: parsed.limit + 1,
          beforeSeq: parsed.beforeSeq,
        });
        return { summary, rows };
      });
      if (!result) return null;

      const hasMore = result.rows.length > parsed.limit;
      const pageDescending = hasMore ? result.rows.slice(0, parsed.limit) : result.rows;
      const messages = [...pageDescending].reverse().map(toConversationMessage);
      const oldest = messages[0];
      return {
        conversation: toConversationSummary(result.summary),
        messages,
        hasMore,
        nextBeforeSeq: hasMore && oldest ? oldest.seq : null,
      };
    },
  };
}
