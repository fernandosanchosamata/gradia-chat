import type { PostgresDatabase } from '../../infrastructure/postgres/database.js';
import { sanitizeError } from '../../infrastructure/observability/logger.js';
import type { Logger } from '../../infrastructure/observability/logger.js';
import { getAssistantForTenant } from '../assistant-config/assistant-repository.js';
import {
  allocateConversationMessageSeqRepository,
  getOrCreateContactRepository,
  getOrCreateConversationRepository,
  insertInboundMessageRepository,
  insertPendingTurnRepository,
} from '../conversations/conversation-repository.js';
import { enqueueProcessTurnJobRepository } from '../jobs/job-repository.js';
import {
  parseZernioWebhookRawBody,
  verifyZernioSignature,
} from './zernio-adapter.js';

export type ZernioWebhookOutcome =
  | { status: 'applied'; conversationId: string; messageId: string; turnId: string }
  | { status: 'duplicate'; eventKey: string }
  | { status: 'ignored'; reasonCode: string }
  | { status: 'invalid'; reasonCode: string }
  | { status: 'not_configured' }
  | { status: 'failed'; retryable: true };

export interface ZernioWebhookService {
  handle(input: { rawBody: string; signature: string | null }): Promise<ZernioWebhookOutcome>;
}

class DuplicateChannelEventError extends Error {
  constructor() {
    super('duplicate_channel_event');
    this.name = 'DuplicateChannelEventError';
  }
}

interface ResolvedConnectionRow {
  tenant_id: string;
  connection_id: string;
  assistant_id: string;
  external_connection_key: string;
  status: string;
  config_revision: string;
}

export function createZernioWebhookService(deps: {
  db: PostgresDatabase;
  webhookSecret: string | null;
  logger?: Logger;
  afterCommit?: (tenantId: string, accountId: string, contact: string, jobId: string) => Promise<void>;
  isContactAllowed?: (tenantId: string, accountId: string, contactKey: string, phone?: string | null) => boolean;
}): ZernioWebhookService {
  const { db, webhookSecret, logger, isContactAllowed } = deps;

  return {
    async handle(input: { rawBody: string; signature: string | null }): Promise<ZernioWebhookOutcome> {
      if (!webhookSecret) return { status: 'not_configured' };
      if (!verifyZernioSignature(input.rawBody, input.signature, webhookSecret)) {
        return { status: 'invalid', reasonCode: 'invalid_signature' };
      }
      const parsed = parseZernioWebhookRawBody(input.rawBody);
      if (parsed.status === 'ignored') {
        if (parsed.reason === 'invalid_json') {
          return { status: 'invalid', reasonCode: 'invalid_json' };
        }
        return { status: 'ignored', reasonCode: parsed.reason };
      }
      const event = parsed.event;

      try {
        let notify: (() => Promise<void>) | undefined;
        const outcome = await db.transaction<ZernioWebhookOutcome>(async (client) => {
          const resolved = await client.query<ResolvedConnectionRow>(
            `select tenant_id, connection_id, assistant_id, external_connection_key,
                    status, config_revision::text as config_revision
               from app.resolve_zernio_connection($1)`,
            [event.accountId],
          );
          const connection = resolved.rows[0];
          if (!connection) return { status: 'ignored', reasonCode: 'unknown_account' };
          if (connection.status !== 'active') {
            return { status: 'ignored', reasonCode: 'connection_inactive' };
          }

          const tenantId = connection.tenant_id;
          if (isContactAllowed && !isContactAllowed(
            tenantId, event.accountId, event.conversationId, event.senderPhone,
          )) {
            return { status: 'ignored', reasonCode: 'contact_not_allowlisted' };
          }
          await client.query("select set_config('app.tenant_id', $1, true)", [tenantId]);

          const existing = await client.query<{ id: string }>(
            `select id
               from app.channel_events
              where tenant_id = $1::uuid
                and connection_id = $2::uuid
                and event_key = $3`,
            [tenantId, connection.connection_id, event.eventKey],
          );
          if (existing.rows[0]) {
            return { status: 'duplicate', eventKey: event.eventKey };
          }

          const assistant = await getAssistantForTenant(client, tenantId);
          if (!assistant) throw new Error('assistant_missing');

          const contact = await getOrCreateContactRepository(
            client,
            tenantId,
            connection.connection_id,
            event.conversationId,
            {
              displayName: event.senderName,
              phoneE164: event.senderPhone,
            },
          );
          const conversation = await getOrCreateConversationRepository(
            client,
            tenantId,
            connection.connection_id,
            contact.id,
            assistant.id,
          );
          const seq = await allocateConversationMessageSeqRepository(
            client,
            tenantId,
            conversation.id,
            true,
          );
          const messageId = await insertInboundMessageRepository(client, {
            tenantId,
            conversationId: conversation.id,
            connectionId: connection.connection_id,
            seq,
            body: event.text,
            ...(event.providerMessageId && { providerMessageId: event.providerMessageId }),
          });
          const turnId = await insertPendingTurnRepository(client, {
            tenantId,
            conversationId: conversation.id,
            inboundMessageId: messageId,
            configRevision: assistant.configRevision,
            attentionEpoch: conversation.attentionEpoch,
            activationEpoch: assistant.activationEpoch,
          });
          const jobId = await enqueueProcessTurnJobRepository(client, tenantId, conversation.id, turnId);

          const eventInsert = await client.query<{ id: string }>(
            `insert into app.channel_events (
               tenant_id, connection_id, event_key, event_type, provider_occurred_at,
               message_id, status
             ) values (
               $1::uuid, $2::uuid, $3, $4, $5::timestamptz, $6::uuid, 'applied'
             )
             on conflict (tenant_id, connection_id, event_key) do nothing
             returning id`,
            [
              tenantId,
              connection.connection_id,
              event.eventKey,
              event.eventType,
              event.providerOccurredAt,
              messageId,
            ],
          );
          if (!eventInsert.rows[0]) throw new DuplicateChannelEventError();

          const publish = deps.afterCommit;
          if (publish) notify = () => publish(tenantId, event.accountId, event.conversationId, jobId);
          logger?.info('zernio.webhook_received', {
            tenantId,
            conversationId: conversation.id,
            messageId,
            turnId,
          });
          return {
            status: 'applied',
            conversationId: conversation.id,
            messageId,
            turnId,
          };
        });
        // No transaction or pooled client is held across publication.
        if (notify) {
          try { await notify(); }
          catch { logger?.warn('zernio.wakeup_pending'); }
        }
        return outcome;
      } catch (error) {
        // The unique index is scoped to tenant + connection. Roll back the
        // whole transaction (including seq allocation) before acknowledging.
        if (error instanceof DuplicateChannelEventError ||
            (error instanceof Error && 'code' in error && error.code === '23505' &&
              'constraint' in error && error.constraint === 'messages_provider_message_unique')) {
          return { status: 'duplicate', eventKey: event.eventKey };
        }
        const safe = sanitizeError(error);
        logger?.error('zernio.webhook_failed', {
          errorName: safe.name,
          errorCode: safe.code,
        });
        return { status: 'failed', retryable: true };
      }
    },
  };
}
