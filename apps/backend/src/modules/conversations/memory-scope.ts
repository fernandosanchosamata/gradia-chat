import { isUuid } from '../../infrastructure/postgres/database.js';

export function conversationMemoryScope(tenantId: string, conversationId: string, contactId: string) {
  if (![tenantId, conversationId, contactId].every(isUuid)) throw new Error('memory_scope_invalid');
  return {
    threadId: `tenant:${tenantId}:conversation:${conversationId}`,
    resourceId: `tenant:${tenantId}:contact:${contactId}`,
  };
}
