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
