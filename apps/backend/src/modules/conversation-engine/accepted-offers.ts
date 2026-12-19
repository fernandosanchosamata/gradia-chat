import type { Memory } from '@mastra/memory';
import { z } from 'zod';
import type { PostgresDatabase } from '../../infrastructure/postgres/database.js';
import type { AuthorizedTurnContext } from '../conversations/conversation-contracts.js';
import { parseWorkingMemory, workingMemorySchema } from './working-memory.js';

// Only native thread metadata holds candidates. They never enter the model context.
// A rolled-back response has no matching message and cannot become effective.
const candidates = z.record(z.uuid(), workingMemorySchema.shape.recentOfferRefs);

export async function stageOfferRefs(
  memory: Memory, turn: AuthorizedTurnContext, messageId: string, refs: string[],
): Promise<void> {
  const thread = await memory.getThreadById({ threadId: turn.threadId });
  if (!thread || thread.resourceId !== turn.resourceId) throw new Error('memory_scope_invalid');
  const pending = candidates.parse(thread.metadata?.offerCandidates ?? {});
  pending[messageId] = refs;
  await memory.updateThread({
    id: thread.id, metadata: { ...thread.metadata, offerCandidates: pending },
  });
}

// Serialize with claim and WM updates. Replay is safe after a crash between native
// writes. Keep unresolved sends, but never let a late older listing replace a newer one.
export async function projectAcceptedOffers(
  db: PostgresDatabase, memory: Memory, tenantId: string, conversationId: string,
): Promise<void> {
  await db.withTenant(tenantId, async (client) => {
    const conversation = await client.query(
      'select contact_id from app.conversations where tenant_id=$1 and id=$2 for update',
      [tenantId, conversationId],
    );
    if (!conversation.rowCount) throw new Error('conversation_missing');
    const threadId = `tenant:${tenantId}:conversation:${conversationId}`;
    const resourceId = `tenant:${tenantId}:contact:${conversation.rows[0].contact_id}`;
    const thread = await memory.getThreadById({ threadId });
    if (!thread) return;
    if (thread.resourceId !== resourceId) throw new Error('memory_scope_invalid');
    const pending = candidates.parse(thread.metadata?.offerCandidates ?? {});
    const ids = Object.keys(pending);
    if (!ids.length) return;
    const rows = await client.query<{id: string; seq: string; delivery_status: string}>(
      `select id, seq, delivery_status from app.messages
        where tenant_id=$1 and conversation_id=$2 and id=any($3::uuid[])
          and origin='assistant' order by seq desc`, [tenantId, conversationId, ids],
    );
    let seq = BigInt(String(thread.metadata?.acceptedOfferSeq ?? 0));
    const accepted = rows.rows.find(row => row.delivery_status === 'accepted');
    let metadata = thread.metadata;
    if (accepted && BigInt(accepted.seq) > seq) {
      const current = parseWorkingMemory(await memory.getWorkingMemory({ threadId, resourceId }));
      const next = workingMemorySchema.parse({ ...current, recentOfferRefs: pending[accepted.id] });
      await memory.updateWorkingMemory({ threadId, resourceId, workingMemory: JSON.stringify(next) });
      metadata = (await memory.getThreadById({ threadId }))?.metadata;
      if (!metadata) throw new Error('memory_metadata_missing');
      seq = BigInt(accepted.seq);
    }
    const remaining = rows.rows.filter(row => BigInt(row.seq) > seq &&
      ['pending','sending','uncertain'].includes(row.delivery_status));
    if (remaining.length !== ids.length) {
      await memory.updateThread({ id: threadId, metadata: {
        ...metadata, acceptedOfferSeq: String(seq),
        offerCandidates: Object.fromEntries(remaining.map(row => [row.id, pending[row.id]])),
      } });
    }
  });
}
