import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { PgVector } from '@mastra/pg';
import { expect, it } from 'vitest';
import { PostgresDatabase } from '../../infrastructure/postgres/database.js';
import { D05_VECTOR_INDEX, KNOWLEDGE_EMBEDDING_DIMENSIONS, KNOWLEDGE_VECTOR_SCHEMA } from '../../modules/knowledge/knowledge-contracts.js';
import { openD05Batch } from '../helpers/d05-provider.js';
import { createPgVectorKnowledgeStore } from '../../modules/knowledge/knowledge-vector-store.js';
import { createKnowledgeService } from '../../modules/knowledge/knowledge-service.js';
import { createAdminPool, loadIntegrationConfig, requireIntegrationEnv, TENANT_BETA } from '../helpers/local-env.js';

const paid = process.env.D05_PAID === 'LOCAL-TE3S-010' && process.env.npm_command === 'exec';
it.runIf(paid)('D05-paid · recupera evidencia sintética con embeddings reales y PgVector', async () => {
  const config = loadIntegrationConfig();
  const migration = requireIntegrationEnv('MIGRATION_DATABASE_URL');
  for (const url of [config.database.connectionString,migration]) {
    expect(['127.0.0.1','localhost','[::1]']).toContain(new URL(url).hostname);
  }
  const fixture: {
    documents: {title:string; content:string}[];
    calibration: [string,number|null][];
    validation: [string,number|null][];
  } = JSON.parse(readFileSync(new URL('../../../../../evaluations/datasets/d05-horizonte.json', import.meta.url),'utf8'));
  const {provider,log,count} = openD05Batch('calibration');
  const provision = new PgVector({id:'d05-local', connectionString:migration, schemaName:KNOWLEDGE_VECTOR_SCHEMA, ssl:false});
  try {
    await provision.createIndex({indexName:D05_VECTOR_INDEX, dimension:KNOWLEDGE_EMBEDDING_DIMENSIONS,metric:'cosine',
      indexConfig:{type:'hnsw',hnsw:{m:16,efConstruction:64}},metadataIndexes:['tenantId','documentId','revision']});
  } finally { await provision.disconnect(); }

  const tenant = randomUUID();
  const admin = createAdminPool();
  const db = new PostgresDatabase(config.database);
  const vectorStore = createPgVectorKnowledgeStore(config.database,D05_VECTOR_INDEX);
  const service = createKnowledgeService({db, vectorStore, embeddingProvider:provider});
  const ids: string[] = [];
  try {
    await admin.query(`revoke all on app_vectors.knowledge_te3small_v1 from public, anon, authenticated, service_role;
      grant select,insert,update,delete on app_vectors.knowledge_te3small_v1 to gradia_runtime;
      grant usage,select on sequence app_vectors.knowledge_te3small_v1_id_seq to gradia_runtime`);
    await admin.query('insert into app.tenants(id,name) values ($1,$2)',[tenant,'Horizonte D05 sintético']);
    for (const doc of fixture.documents) {
      ids.push((await service.createDocument(tenant,{...doc,active:true})).id);
    }
    const jobs = await service.processPendingIndexJobs(tenant,'d05-local',ids.length);
    expect(jobs.map(j=>j.status)).toEqual(ids.map(()=>'indexed'));
    for (const split of ['calibration','validation'] as const) {
      for (const [index,[query,expected]] of fixture[split].entries()) {
        const found = await service.searchKnowledge(tenant,{query,topK:3,minScore:-1});
        if (found.status !== 'found') throw Error('retrieval_'+found.status);
        const hits = found.hits.map(h=>({doc:ids.indexOf(h.documentId),score:h.score}));
        expect(hits.every(h=>h.doc>=0)).toBe(true);
        log({split,index,expected,hits});
      }
    }
    const query = fixture.calibration[0]![0];
    expect((await service.searchKnowledge(TENANT_BETA,{query, minScore:-1})).status).toBe('not_found');
    await service.setDocumentActive(tenant,ids[0]!,false);
    const remaining = await service.searchKnowledge(tenant,{query, minScore:-1});
    expect(remaining.status).toBe('found');
    if (remaining.status === 'found') expect(remaining.hits.some(hit=>hit.documentId===ids[0])).toBe(false);
    log({complete:true,calls:count()});
  } finally {
    try {
      for (const documentId of ids) await vectorStore.deleteDocument({tenantId:tenant,documentId});
      await admin.query('delete from app.jobs where tenant_id=$1',[tenant]);
      await admin.query('delete from app.knowledge_documents where tenant_id=$1',[tenant]);
      await admin.query('delete from app.tenants where id=$1',[tenant]);
    } finally {
      await Promise.all([vectorStore.disconnect(),db.close(),admin.end()]);
    }
  }
}, 240_000);
