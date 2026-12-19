import { conversationMemoryScope } from '../conversations/memory-scope.js';
import { scopedThread, updateFencedThread } from './native-memory.js';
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
  const scope = conversationMemoryScope(turn.tenantId, turn.conversationId, turn.contactId);
  await updateFencedThread(memory, { ...scope, processingFence: turn.processingFence }, metadata => {
    const pending = candidates.parse(metadata.offerCandidates ?? {});
    pending[messageId] = refs;
    return { offerCandidates: pending };
  });
}

// Only the current owner may project a listing. Update the references and their
// sequence together, preserving the latest native state on replay.
export async function projectAcceptedOffers(
  db: PostgresDatabase, memory: Memory, tenantId: string, conversationId: string,
  expectedFence?: string,
): Promise<void> {
  await db.withTenant(tenantId, async (client) => {
    const conversation = await client.query(
      'select contact_id, processing_fence from app.conversations where tenant_id=$1 and id=$2 for update',
      [tenantId, conversationId],
    );
    if (!conversation.rowCount) throw new Error('conversation_missing');
    const processingFence = String(conversation.rows[0].processing_fence);
    if (expectedFence !== undefined && expectedFence !== processingFence) throw new Error('turn_fence_stale');
    const { threadId, resourceId } = conversationMemoryScope(
      tenantId, conversationId, conversation.rows[0].contact_id,
    );
    const thread = await scopedThread(memory, threadId, resourceId);
    if (!thread) return;
    const pending = candidates.parse(thread.metadata?.offerCandidates ?? {});
    const ids = Object.keys(pending);
    if (!ids.length) return;
    const rows = await client.query<{id: string; seq: string; delivery_status: string}>(
      `select id, seq, delivery_status from app.messages
        where tenant_id=$1 and conversation_id=$2 and id=any($3::uuid[])
          and origin='assistant' order by seq desc`, [tenantId, conversationId, ids],
    );
    const accepted = rows.rows.find(row => row.delivery_status === 'accepted');
    await updateFencedThread(memory, { threadId, resourceId, processingFence }, metadata => {
      let seq = BigInt(String(metadata.acceptedOfferSeq ?? 0));
      const latest = candidates.parse(metadata.offerCandidates ?? {});
      const patch: Record<string, unknown> = {};
      if (accepted && latest[accepted.id] && BigInt(accepted.seq) > seq) {
        const raw = metadata.workingMemory;
        if (raw != null && typeof raw !== 'string') throw new Error('working_memory_invalid');
        const current = parseWorkingMemory(raw);
        const next = workingMemorySchema.parse({ ...current, recentOfferRefs: latest[accepted.id] });
        patch.workingMemory = JSON.stringify(next);
        patch.acceptedOfferSeq = accepted.seq;
        seq = BigInt(accepted.seq);
      }
      const remaining = new Set(rows.rows.filter(row => BigInt(row.seq) > seq &&
        ['pending','sending','uncertain'].includes(row.delivery_status)).map(row => row.id));
      if (remaining.size === ids.length) return undefined;
      for (const id of ids) if (!remaining.has(id)) delete latest[id];
      return { ...patch, offerCandidates: latest };
    });
  });
}
