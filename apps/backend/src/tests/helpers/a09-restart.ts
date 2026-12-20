// Run in a fresh Node process so neither the pool nor Mastra's in-memory state can be reused.
import assert from 'node:assert/strict';
import { PostgresDatabase } from '../../infrastructure/postgres/database.js';
import { createCommercialControlService } from '../../modules/commercial-control/commercial-service.js';
import { createConversationMemory } from '../../modules/conversation-engine/native-memory.js';
import { parseWorkingMemory } from '../../modules/conversation-engine/working-memory.js';
import { loadIntegrationConfig, TENANT_ALPHA } from './local-env.js';

const config = loadIntegrationConfig();
assert.ok(['localhost','127.0.0.1','[::1]'].includes(new URL(process.env.DATABASE_URL!).hostname));
const [conversationId,threadId,resourceId,itemId] = process.argv.slice(2);
assert.ok(conversationId && threadId && resourceId && itemId);
const db = new PostgresDatabase(config.database);
try {
  const state = await createCommercialControlService(db).getState(TENANT_ALPHA,conversationId);
  assert.ok(state);
  assert.equal(state.selectedItemId,itemId);
  assert.equal(state.selectedVariantId,null);
  assert.equal(state.preferenceText,'entrega en tienda');
  const memory = parseWorkingMemory(await createConversationMemory(db.pool).getWorkingMemory({threadId,resourceId}));
  assert.ok(memory.preferences.includes('entrega en tienda'));
  assert.ok(!memory.preferences.includes('entrega en domicilio'));
} finally {
  await db.close();
}
