import type { RunFence } from '@mastra/core/storage';
import type { AuthorizedTurnContext } from '../conversations/conversation-contracts.js';
import { conversationMemoryScope } from '../conversations/memory-scope.js';
import { Memory } from '@mastra/memory';
import { PostgresStore } from '@mastra/pg';
import type pg from 'pg';
import { workingMemorySchema } from './working-memory.js';

export const CONVERSATION_MEMORY_OPTIONS = {
  lastMessages: false as const,
  readOnly: true as const,
  generateTitle: false as const,
  semanticRecall: false as const,
  workingMemory: {
    enabled: true as const,
    scope: 'thread' as const,
    schema: workingMemorySchema,
    agentManaged: false as const,
  },
};

// El agente recibe la Working Memory saneada dentro del bloque de datos del
// turno; no debe inyectar el JSON nativo con referencias persistentes como
// mensaje de sistema. La persistencia y el fencing siguen usando el store nativo.
export const AGENT_MEMORY_OPTIONS = {
  ...CONVERSATION_MEMORY_OPTIONS,
  workingMemory: {
    ...CONVERSATION_MEMORY_OPTIONS.workingMemory,
    enabled: false,
  },
};

export function createConversationMemory(pool: pg.Pool, schemaName = 'app_mastra'): Memory {
  const storage = new PostgresStore({
    id: 'gradia-conversation-memory',
    pool,
    schemaName,
    disableInit: true,
  });
  return new Memory({
    storage,
    options: {
      lastMessages: false,
      readOnly: true,
      generateTitle: false,
      semanticRecall: false,
      workingMemory: {
        enabled: true,
        scope: 'thread',
        schema: workingMemorySchema,
        agentManaged: false,
      },
    },
  });
}

// Check the native result as well as the server-derived key, including on cache hits.
export async function scopedThread(memory: Memory, threadId: string, resourceId: string) {
  const thread = await memory.getThreadById({ threadId });
  if (thread && (thread.id !== threadId || thread.resourceId !== resourceId)) {
    throw new Error('memory_scope_invalid');
  }
  return thread;
}

// One native claim per thread, not per inbound: later turns also supersede
// delayed writes. A rolled-back domain claim can repeat its generation.
type WriteScope = { threadId: string; resourceId: string; processingFence: string };

function nativeFence(scope: WriteScope): RunFence {
  const generation = Number(scope.processingFence);
  if (!Number.isSafeInteger(generation) || generation < 1) throw new Error('invalid_memory_generation');
  return { runId: scope.threadId, generation, ownerId: `${scope.threadId}:${generation}` };
}

async function nativeStore(memory: Memory) {
  const store = await memory.storage.getStore('memory');
  if (!store || !await store.supportsRunFencing()) throw new Error('memory_fencing_unavailable');
  return store;
}

// This must run inside claim, before the conversation lock is released.
// Never raise from a writer: an obsolete writer can only present its original token.
export function memoryClaim(memory: Memory) {
  return async (turn: AuthorizedTurnContext): Promise<void> => {
    const expected = conversationMemoryScope(turn.tenantId, turn.conversationId, turn.contactId);
    if (turn.threadId !== expected.threadId || turn.resourceId !== expected.resourceId) {
      throw new Error('memory_scope_invalid');
    }
    const store = await nativeStore(memory);
    if (!await store.raiseRunFence(nativeFence(turn))) throw new Error('memory_claim_conflict');
  };
}

export async function ensureFencedThread(memory: Memory, turn: AuthorizedTurnContext) {
  const { threadId, resourceId } = turn;
  if (await scopedThread(memory, threadId, resourceId)) return;
  const store = await nativeStore(memory);
  const now = new Date();
  const created = await store.saveThread({
    thread: { id: threadId, resourceId, title: 'Conversación', createdAt: now, updatedAt: now },
    fence: nativeFence(turn),
  });
  if (created.id !== threadId || created.resourceId !== resourceId) throw new Error('memory_scope_invalid');
}

// Memory.updateWorkingMemory does not accept an explicit fence. Use Mastra's
// native atomic metadata callback on the same thread and preserve unrelated fields.
export async function updateFencedThread(
  memory: Memory, scope: WriteScope,
  patch: (metadata: Record<string, unknown>) => Record<string, unknown> | undefined,
) {
  const store = await nativeStore(memory);
  const updated = await store.updateThreadMetadata({
    id: scope.threadId, resourceId: scope.resourceId, fence: nativeFence(scope),
    update(thread) {
      if (thread.id !== scope.threadId || thread.resourceId !== scope.resourceId) {
        throw new Error('memory_scope_invalid');
      }
      return patch(thread.metadata ?? {});
    },
  });
  if (!updated) throw new Error('memory_scope_invalid');
}
