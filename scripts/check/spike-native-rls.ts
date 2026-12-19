// Exploratory only. Requires the local Supabase stack with native tables provisioned.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { parseEnv } from 'node:util';
import pg from 'pg';
import { PgVector } from '@mastra/pg';
import { createConversationMemory } from '../../apps/backend/src/modules/conversation-engine/native-memory.js';
import { EMPTY_WORKING_MEMORY, parseWorkingMemory } from '../../apps/backend/src/modules/conversation-engine/working-memory.js';
import { KNOWLEDGE_EMBEDDING_DIMENSIONS, KNOWLEDGE_VECTOR_NAMESPACE } from '../../apps/backend/src/modules/knowledge/knowledge-contracts.js';

const env = parseEnv(readFileSync('.env.local', 'utf8'));
function local(key: string) {
  const url = new URL(env[key]!);
  assert.equal(url.host, '127.0.0.1:54322');
  assert.equal(url.pathname, '/postgres');
  assert.equal(url.search, '');
  return url.href;
}

const schema = 'rls_probe_' + randomUUID().replaceAll('-', '');
const runtime = local('DATABASE_URL');
const admin = new pg.Pool({ connectionString: local('MIGRATION_DATABASE_URL'), max: 1 });
const a = randomUUID();
const b = randomUUID();
const tenant = 'app.current_tenant_id()::text';
const threadPolicy = `split_part(id, ':', 2)=${tenant} and split_part("resourceId", ':', 2)=${tenant}`;
const vectorPolicy = `metadata->>'tenantId'=${tenant} and split_part(vector_id, ':', 1)=${tenant}`;
const native = (id: string) => ({
  threadId: `tenant:${id}:conversation:${randomUUID()}`,
  resourceId: `tenant:${id}:contact:${randomUUID()}`,
});
const index = { indexName: 'knowledge_chunks', namespace: KNOWLEDGE_VECTOR_NAMESPACE };
const embedding = Array<number>(KNOWLEDGE_EMBEDDING_DIMENSIONS).fill(0);
embedding[0] = 1;

async function setup() {
  await admin.query(`
    create schema ${schema};
    revoke all on schema ${schema} from public;
    grant usage on schema ${schema} to gradia_runtime;
    create table ${schema}.mastra_threads (like app_mastra.mastra_threads including all);
    create table ${schema}.knowledge_chunks (like app_vectors.knowledge_chunks including all);
    create sequence ${schema}.local_seq;
    alter table ${schema}.knowledge_chunks alter column id set default nextval('${schema}.local_seq');
    grant usage on sequence ${schema}.local_seq to gradia_runtime;
    grant select, insert, update, delete on all tables in schema ${schema} to gradia_runtime;
    alter table ${schema}.mastra_threads enable row level security;
    alter table ${schema}.knowledge_chunks enable row level security;
    create policy threads on ${schema}.mastra_threads to gradia_runtime
      using (${threadPolicy}) with check (${threadPolicy});
    create policy vectors on ${schema}.knowledge_chunks to gradia_runtime
      using (${vectorPolicy}) with check (${vectorPolicy});
  `);
}

function client(id?: string) {
  const opts = { max: 1, options: id ? '-c app.tenant_id=' + id : '' };
  const pool = new pg.Pool({ connectionString: runtime, ...opts });
  const memory = createConversationMemory(pool, schema);
  const vector = new PgVector({ id: randomUUID(), connectionString: runtime, schemaName: schema,
    disableInit: true, pgPoolOptions: opts });
  return {
    pool, memory, vector,
    close: () => Promise.all([pool.end(), vector.disconnect()]),
    put: (owner: string, label: string, key = owner) => vector.upsert({
      ...index, ids: [key + ':fixture:1:0'], metadata: [{tenantId: owner, label}], vectors: [embedding],
    }),
    // Deliberately omit tenantId filter. Only PostgreSQL should be enforcing scope.
    list: async () => (await vector.query({ ...index, queryVector: embedding, topK: 5 }))
      .map(hit => hit.metadata?.label),
    read: async (scope: ReturnType<typeof native>) =>
      parseWorkingMemory(await memory.getWorkingMemory(scope)).needSummary,
    write: (scope: ReturnType<typeof native>, label: string) => memory.updateWorkingMemory({
      ...scope, workingMemory: JSON.stringify({ ...EMPTY_WORKING_MEMORY, needSummary: label }),
    }),
  };
}

async function main() {
  await setup();
  const alpha = client(a), beta = client(b), none = client();
  const domain = new pg.Pool({connectionString: runtime, max: 1});
  const x = native(a), y = native(b);
  try {
    for (const [c, expected] of [[alpha, a], [beta, b], [none, null]] as const) {
      for (const pool of [c.pool, c.vector.pool]) {
        const row = (await pool.query('select current_user,app.current_tenant_id() as tenant')).rows[0];
        assert.equal(row.current_user, 'gradia_runtime');
        assert.ok(row.tenant === expected, 'unexpected native tenant');
      }
    }
    console.log('PASS startup context on both native pools');
    await Promise.all([alpha.memory.createThread({...x,title:'A'}),beta.memory.createThread({...y,title:'B'})]);
    await Promise.all([alpha.write(x,'A'),beta.write(y,'B'),alpha.put(a,'A'),beta.put(b,'B')]);
    async function verify() {
      assert.equal(await alpha.read(x), 'A');
      assert.equal(await beta.read(y), 'B');
      assert.deepEqual(await alpha.list(), ['A']);
      assert.deepEqual(await beta.list(), ['B']);
      assert.equal(await alpha.memory.getThreadById({threadId:y.threadId}), null);
      assert.equal(await beta.memory.getThreadById({threadId:x.threadId}), null);
    }
    await verify();
    console.log('PASS native writes and isolated reads without vector filter');
    for (const pool of [none.pool, none.vector.pool]) {
      const pid = (await pool.query('select pg_backend_pid() as pid')).rows[0].pid;
      for (const id of [a,b,a]) {
        const session = await pool.connect();
        try {
          await session.query('begin');
          await session.query("select set_config('app.tenant_id',$1,true)", [id]);
          const result = await session.query(`
            select pg_backend_pid() as pid, (select title from ${schema}.mastra_threads) as title,
              (select metadata->>'label' from ${schema}.knowledge_chunks) as label`);
          const label = id === a ? 'A' : 'B';
          assert.deepEqual(result.rows[0], {pid, title:label, label});
          await session.query(id === b ? 'rollback' : 'commit');
        } finally {
          session.release();
        }
        const cleared = await pool.query('select pg_backend_pid() as pid,app.current_tenant_id() as tenant');
        assert.deepEqual(cleared.rows[0], {pid, tenant:null});
      }
    }
    console.log('PASS same physical connection A/B/A via SQL on both pools, COMMIT and ROLLBACK');
    for (const id of [a,b,a]) {
      const session = await domain.connect();
      try {
        await session.query('begin');
        await session.query("select set_config('app.tenant_id',$1,true)", [id]);
        const sql = `select count(*)::int as n from ${schema}.mastra_threads`;
        assert.equal((await session.query(sql)).rows[0].n, 1);
        assert.equal(await none.memory.getThreadById({threadId: x.threadId}), null);
        assert.deepEqual(await none.list(), []);
        await session.query('commit');
        assert.equal((await session.query(sql)).rows[0].n, 0);
      } finally {
        session.release();
      }
    }
    console.log('PASS transaction context not inherited by independent native pools');
    for (const pool of [none.pool, alpha.pool]) {
      await assert.rejects(pool.query(
        `insert into ${schema}.mastra_threads (id,"resourceId",title,"createdAt","updatedAt") values ($1,$2,$3,now(),now())`,
        [native(b).threadId,y.resourceId,'restricted']), {code:'42501'});
      await assert.rejects(pool.query(
        `insert into ${schema}.knowledge_chunks (vector_id,metadata,embedding)
          values ($1,$2,$3)`, [b+':blocked',{tenantId:b},JSON.stringify(embedding)]), {code:'42501'});
    }
    console.log('PASS PostgreSQL SQLSTATE 42501 on both tables without scope and with foreign scope');
    await assert.rejects(none.memory.createThread({...native(a),title:'none'}));
    await assert.rejects(none.put(a,'none'));
    await assert.rejects(alpha.memory.createThread({...native(b),title:'cross'}));
    await assert.rejects(alpha.put(b,'cross'));
    await assert.rejects(alpha.put(a,'forged',b));
    await assert.rejects(alpha.write(y,'cross'));
    await assert.rejects(beta.write(x,'cross'));
    await assert.rejects(beta.put(a,'cross'));
    await assert.rejects(alpha.memory.createThread({...native(a),resourceId:y.resourceId,title:'mixed'}));
    await alpha.vector.deleteVectors({...index,filter:{tenantId:b}});
    await verify();
    console.log('PASS blocked foreign and unscoped writes, foreign delete had no effect');
    for (let step=0; step<8; step++) {
      await Promise.all([verify(), verify()]);
    }
    console.log('PASS concurrent reuse of tenant-specific pools');
    for (const pool of [alpha.pool,alpha.vector.pool]) {
      const session = await pool.connect();
      session.release(true);
    }
    await verify();
    console.log('PASS native reads after replacing connections');
  } finally {
    await Promise.all([alpha.close(),beta.close(),none.close(),domain.end()]);
    await admin.query('drop schema ' + schema + ' cascade');
    assert.equal((await admin.query('select to_regnamespace($1) as name',[schema])).rows[0].name, null);
    console.log('PASS disposable schema removed');
  }
}

main().catch(error => {
  console.error('FAIL', error.name, error.code, error.message?.slice(0,150),
    error.stack?.split('\n').find((s:string)=>s.includes('spike-native-rls.ts')));
  process.exitCode = 1;
}).finally(() => admin.end());
