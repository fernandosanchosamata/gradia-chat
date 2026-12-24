import type { PostgresDatabase } from '../../infrastructure/postgres/database.js';
import { isUuid } from '../../infrastructure/postgres/database.js';

export interface TurnTraceData {
  inbound: {
    text: string;
    messageId: string;
    seq: string;
    messages?: ReadonlyArray<{ messageId: string; seq: string; text: string }>;
  };
  models: { semanticModel: string; commercialModel: string } | null;
  semantic: {
    status: 'ok' | 'error' | 'not_reached';
    result?: {
      intents: string[];
      references: Array<{ mention: string; resolution: string }>;
      facts: Array<{ kind: string; operation: string }>;
      catalogQuery: string | null;
      knowledgeQuery: string | null;
      safetySignal: string;
      ambiguities: string[];
    };
    durationMs?: number;
    inputTokens?: number | null;
    outputTokens?: number | null;
  };
  catalog: { status: string; query: string | null; offers: Array<{ name: string; price: string | null; currency: string }> } | null;
  knowledge: { status: string; hits: Array<{ title: string; score: number }> } | null;
  actions: Array<{ actionType: string; status: string }>;
  tools: string[];
  commercial: {
    mode?: string;
    outcome?: string;
    modelSteps?: number;
    inputTokens?: number | null;
    outputTokens?: number | null;
    durationMs?: number;
  } | null;
  response: string | null;
  error: string | null;
}

export interface TurnTraceSaveInput {
  tenantId: string;
  conversationId: string;
  turnId: string;
  inboundMessageId: string;
  data: TurnTraceData;
}

export interface TurnTraceRecord {
  id: string;
  turnId: string;
  inboundMessageId: string;
  createdAt: string;
  updatedAt: string;
  data: TurnTraceData;
  deliveryStatus: string | null;
}

export interface TurnTraceStore {
  save(input: TurnTraceSaveInput): Promise<void>;
  list(tenantId: string, conversationId: string, limit?: number): Promise<TurnTraceRecord[]>;
}

interface TraceRow {
  id: string;
  turn_id: string;
  inbound_message_id: string;
  created_at: Date | string;
  updated_at: Date | string;
  data: TurnTraceData;
  delivery_status: string | null;
}

function iso(value: Date | string): string {
  return value instanceof Date ? value.toISOString() : new Date(value).toISOString();
}

export function createTurnTraceStore(db: PostgresDatabase): TurnTraceStore {
  return {
    async save(input) {
      if (!isUuid(input.tenantId) || !isUuid(input.conversationId) || !isUuid(input.turnId)) return;
      await db.withTenant(input.tenantId, async (client) => {
        await client.query(
          `insert into app.turn_traces
             (tenant_id, conversation_id, turn_id, inbound_message_id, data)
           values ($1::uuid, $2::uuid, $3::uuid, $4::uuid, $5::jsonb)
           on conflict (tenant_id, turn_id) do update set data = excluded.data`,
          [
            input.tenantId,
            input.conversationId,
            input.turnId,
            input.inboundMessageId,
            JSON.stringify(input.data),
          ],
        );
      });
    },

    async list(tenantId, conversationId, limit = 20) {
      if (!isUuid(tenantId) || !isUuid(conversationId)) return [];
      const bounded = Math.max(1, Math.min(limit, 50));
      return db.withTenant(tenantId, async (client) => {
        const result = await client.query<TraceRow>(
          `select t.id, t.turn_id, t.inbound_message_id, t.created_at, t.updated_at, t.data,
                  m.delivery_status
             from app.turn_traces t
             left join lateral (
               select msg.delivery_status
                 from app.messages msg
                where msg.tenant_id = t.tenant_id
                  and msg.conversation_id = t.conversation_id
                  and msg.source_turn_id = t.turn_id
                  and msg.direction = 'outbound'
                order by msg.seq desc
                limit 1
             ) m on true
            where t.tenant_id = $1::uuid and t.conversation_id = $2::uuid
            order by t.created_at desc, t.id desc
            limit $3`,
          [tenantId, conversationId, bounded],
        );
        return result.rows.map((row) => ({
          id: row.id,
          turnId: row.turn_id,
          inboundMessageId: row.inbound_message_id,
          createdAt: iso(row.created_at),
          updatedAt: iso(row.updated_at),
          data: row.data,
          deliveryStatus: row.delivery_status,
        }));
      });
    },
  };
}
