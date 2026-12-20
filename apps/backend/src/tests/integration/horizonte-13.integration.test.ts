import { randomUUID } from 'node:crypto';
import { PgVector } from '@mastra/pg';
import { expect, it } from 'vitest';
import { PostgresDatabase } from '../../infrastructure/postgres/database.js';
import { createCatalogService } from '../../modules/catalog/catalog-service.js';
import { chunkKnowledgeDocument } from '../../modules/knowledge/knowledge-chunking.js';
import { createDeterministicEmbeddingProvider } from '../../modules/knowledge/knowledge-embeddings.js';
import { createKnowledgeService } from '../../modules/knowledge/knowledge-service.js';
import {
  D05_VECTOR_INDEX,
  KNOWLEDGE_EMBEDDING_DIMENSIONS,
  KNOWLEDGE_EMBEDDING_MODEL,
  KNOWLEDGE_VECTOR_INDEX,
  KNOWLEDGE_VECTOR_METRIC,
  KNOWLEDGE_VECTOR_SCHEMA,
} from '../../modules/knowledge/knowledge-contracts.js';
import { createPgVectorKnowledgeStore } from '../../modules/knowledge/knowledge-vector-store.js';
import { D05_MODEL } from '../../modules/knowledge/openrouter-embeddings.js';
import {
  HORIZONTE13_EMBEDDING_CAP,
  HORIZONTE13_PRIOR_EMBEDDING_COST,
  openHorizonte13Batch,
} from '../helpers/d05-provider.js';
import { loadHorizonte13Fixture, seedHorizonte13Catalog } from '../helpers/horizonte-13.js';
import {
  createAdminPool,
  loadIntegrationConfig,
  requireIntegrationEnv,
} from '../helpers/local-env.js';

function assertLoopback(...connectionStrings: string[]): void {
  for (const connectionString of connectionStrings) {
    expect(['127.0.0.1', 'localhost', '[::1]']).toContain(
      new URL(connectionString).hostname,
    );
  }
}

interface LoggedHit {
  doc: number;
  score: number;
  title: string;
  model: string;
}

function loggedHits(
  documentIds: readonly string[],
  result: Awaited<ReturnType<ReturnType<typeof createKnowledgeService>['searchKnowledge']>>,
): LoggedHit[] {
  if (result.status !== 'found') return [];
  return result.hits.map((hit) => ({
    doc: documentIds.indexOf(hit.documentId),
    score: Number(hit.score.toFixed(6)),
    title: hit.title,
    model: hit.model,
  }));
}

it(
  'BL-A09 H13 — catálogo sintético ampliado, indexación y aislamiento con embeddings deterministas',
  async () => {
    const config = loadIntegrationConfig();
    const migration = requireIntegrationEnv('MIGRATION_DATABASE_URL');
    assertLoopback(config.database.connectionString, migration);
    const fixture = loadHorizonte13Fixture();
    const firstCase = fixture.retrieval.calibration[0];
    if (!firstCase) throw new Error('h13_missing_query');
    const [firstQuery] = firstCase;

    const tenant = randomUUID();
    const otherTenant = randomUUID();
    const admin = createAdminPool();
    const db = new PostgresDatabase(config.database);
    const vectorStore = createPgVectorKnowledgeStore(config.database);
    const knowledge = createKnowledgeService({
      db,
      vectorStore,
      embeddingProvider: createDeterministicEmbeddingProvider(),
    });
    const catalog = createCatalogService(db);
    const documentIds: string[] = [];

    const cleanup = async (): Promise<void> => {
      for (const documentId of documentIds) {
        await vectorStore
          .deleteDocument({ tenantId: tenant, documentId })
          .catch(() => undefined);
      }
      await admin.query('delete from app.jobs where tenant_id = any($1::uuid[])', [
        [tenant, otherTenant],
      ]);
      await admin.query(
        'delete from app.knowledge_documents where tenant_id = any($1::uuid[])',
        [[tenant, otherTenant]],
      );
      await admin.query(
        'delete from app.catalog_variants where tenant_id = any($1::uuid[])',
        [[tenant, otherTenant]],
      );
      await admin.query('delete from app.catalog_items where tenant_id = any($1::uuid[])', [
        [tenant, otherTenant],
      ]);
      await admin.query('delete from app.tenants where id = any($1::uuid[])', [
        [tenant, otherTenant],
      ]);
    };

    let cleaned = false;
    try {
      await admin.query(
        'insert into app.tenants(id, name) values ($1, $2), ($3, $4)',
        [tenant, fixture.business, otherTenant, `${fixture.business} ajeno`],
      );
      await seedHorizonte13Catalog(admin, tenant, fixture.catalog);

      const allCatalog = await catalog.searchCatalog(tenant, { limit: 20 });
      expect(allCatalog.status).toBe('found');
      if (allCatalog.status === 'found') {
        expect(allCatalog.items).toHaveLength(fixture.catalog.length);
        expect(new Set(allCatalog.items.map((item) => item.name)).size).toBe(
          fixture.catalog.length,
        );
        for (const expectedItem of fixture.catalog) {
          const actualItem = allCatalog.items.find(
            (item) => item.name === expectedItem.name,
          );
          expect(actualItem).toBeDefined();
          expect(actualItem?.kind).toBe(expectedItem.kind);
          expect(actualItem?.currency).toBe(expectedItem.currency);
          const expectedOffers = (
            expectedItem.variants?.length
              ? expectedItem.variants.map(
                  (variant) => [variant.publicLabel ?? variant.name, variant.priceAmount] as const,
                )
              : [[expectedItem.name, expectedItem.priceAmount] as const]
          )
            .map(([name, priceAmount]) => ({
              name,
              priceAmount,
              currency: expectedItem.currency,
            }))
            .sort((left, right) => left.name.localeCompare(right.name));
          const actualOffers = (actualItem?.offers ?? [])
            .map((offer) => ({
              name: offer.name,
              priceAmount: offer.priceAmount,
              currency: offer.currency,
            }))
            .sort((left, right) => left.name.localeCompare(right.name));
          expect(actualOffers).toEqual(expectedOffers);
          for (const offer of actualItem?.offers ?? []) {
            expect(await catalog.getOffer(tenant, offer.offerRef)).toEqual({
              status: 'found',
              offer,
            });
            expect(await catalog.getOffer(otherTenant, offer.offerRef)).toEqual({
              status: 'not_found',
            });
          }
        }
        const vocational = await catalog.searchCatalog(tenant, {
          query: 'orientación vocacional',
        });
        if (vocational.status === 'found') {
          expect(vocational.items.map((item) => item.name)).toContain(
            'Orientación vocacional',
          );
        }
        expect(
          allCatalog.items.reduce((total, item) => total + item.offers.length, 0),
        ).toBe(19);
        for (const [query, expectedItem] of [
          ['consulta regular', 'Consulta o sesión regular'],
          ['paquete de terapia', 'Terapia: primer paquete'],
          ['evaluación psicopedagógica', 'Evaluación psicopedagógica'],
        ] as const) {
          const result = await catalog.searchCatalog(tenant, { query });
          expect(result.status).toBe('found');
          if (result.status === 'found') {
            expect(result.items.map((item) => item.name)).toContain(expectedItem);
          }
        }
      }
      expect(await catalog.searchCatalog(otherTenant, { limit: 20 })).toEqual({
        status: 'found',
        items: [],
      });

      for (const doc of fixture.documents) {
        const created = await knowledge.createDocument(tenant, { ...doc, active: true });
        documentIds.push(created.id);
      }
      const jobs = await knowledge.processPendingIndexJobs(
        tenant,
        'h13-deterministic',
        fixture.documents.length + 2,
      );
      expect(jobs).toHaveLength(fixture.documents.length);
      expect(jobs.every((job) => job.status === 'indexed')).toBe(true);
      const expectedChunks = fixture.documents.reduce(
        (total, doc) => total + chunkKnowledgeDocument(doc).length,
        0,
      );
      const storedChunks = await admin.query<{ n: number }>(
        `select count(*)::int as n
           from app_vectors.${KNOWLEDGE_VECTOR_INDEX}
          where metadata->>'tenantId' = $1`,
        [tenant],
      );
      expect(storedChunks.rows[0]?.n).toBe(expectedChunks);

      let positiveTopOne = 0;
      let positiveTotal = 0;
      for (const split of ['calibration', 'validation'] as const) {
        for (const [index, [query, expected]] of fixture.retrieval[split].entries()) {
          const result = await knowledge.searchKnowledge(tenant, {
            query,
            topK: 3,
            minScore: -1,
          });
          expect(result.status).toBe('found');
          const hits = loggedHits(documentIds, result);
          expect(hits.every((hit) => hit.doc >= 0)).toBe(true);
          expect(hits.every((hit) => hit.model === KNOWLEDGE_EMBEDDING_MODEL)).toBe(true);
          if (expected !== null) {
            positiveTotal += 1;
            if (hits[0]?.doc === expected) positiveTopOne += 1;
          }
          if (process.env.A09_SHOW_SYNTHETIC === '1') {
            console.info('H13 determinista', split, index, expected, hits);
          }
        }
      }
      expect(positiveTopOne).toBeGreaterThan(0);
      expect(positiveTotal).toBe(fixture.documents.length * 2);

      const isolated = await knowledge.searchKnowledge(otherTenant, {
        query: firstQuery,
        topK: 3,
        minScore: -1,
      });
      expect(isolated).toEqual({ status: 'not_found' });
      const otherChunks = await admin.query<{ n: number }>(
        `select count(*)::int as n
           from app_vectors.${KNOWLEDGE_VECTOR_INDEX}
          where metadata->>'tenantId' = $1`,
        [otherTenant],
      );
      expect(otherChunks.rows[0]?.n).toBe(0);

      const firstDocumentId = documentIds[0];
      if (!firstDocumentId) throw new Error('h13_missing_document');
      await knowledge.setDocumentActive(tenant, firstDocumentId, false);
      const afterDeactivation = await knowledge.searchKnowledge(tenant, {
        query: firstQuery,
        topK: 3,
        minScore: -1,
      });
      expect(afterDeactivation.status).toBe('found');
      if (afterDeactivation.status === 'found') {
        expect(
          afterDeactivation.hits.some((hit) => hit.documentId === firstDocumentId),
        ).toBe(false);
      }
      const removedDocumentChunks = await admin.query<{ n: number }>(
        `select count(*)::int as n
           from app_vectors.${KNOWLEDGE_VECTOR_INDEX}
          where metadata->>'tenantId' = $1
            and metadata->>'documentId' = $2`,
        [tenant, firstDocumentId],
      );
      expect(removedDocumentChunks.rows[0]?.n).toBe(0);

      await cleanup();
      cleaned = true;
      const remainingVectors = await admin.query<{ n: number }>(
        `select count(*)::int as n
           from app_vectors.${KNOWLEDGE_VECTOR_INDEX}
          where metadata->>'tenantId' = any($1::text[])`,
        [[tenant, otherTenant]],
      );
      expect(remainingVectors.rows[0]?.n).toBe(0);
      for (const table of [
        'jobs',
        'knowledge_documents',
        'catalog_variants',
        'catalog_items',
      ]) {
        const remaining = await admin.query<{ n: number }>(
          `select count(*)::int as n from app.${table} where tenant_id = any($1::uuid[])`,
          [[tenant, otherTenant]],
        );
        expect(remaining.rows[0]?.n).toBe(0);
      }
      const remainingTenants = await admin.query<{ n: number }>(
        'select count(*)::int as n from app.tenants where id = any($1::uuid[])',
        [[tenant, otherTenant]],
      );
      expect(remainingTenants.rows[0]?.n).toBe(0);
    } finally {
      if (!cleaned) await cleanup().catch(() => undefined);
      await Promise.all([vectorStore.disconnect(), db.close(), admin.end()]);
    }
  },
  60_000,
);

if (process.env.D05_PAID === 'HORIZONTE-13' && process.env.npm_command === 'exec') {
  it(
    'D05 H13-paid — indexa y consulta el corpus Horizonte 13 con embeddings reales en PgVector',
    async () => {
      const config = loadIntegrationConfig();
      const migration = requireIntegrationEnv('MIGRATION_DATABASE_URL');
      assertLoopback(config.database.connectionString, migration);
      const fixture = loadHorizonte13Fixture();
      const firstCase = fixture.retrieval.calibration[0];
      if (!firstCase) throw new Error('h13_missing_query');
      const [firstQuery] = firstCase;

      const admin = createAdminPool();
      const db = new PostgresDatabase(config.database);
      const vectors = createPgVectorKnowledgeStore(config.database, D05_VECTOR_INDEX);
      const tenant = randomUUID();
      const otherTenant = randomUUID();
      const documentIds: string[] = [];

      const provisioning = new PgVector({
        id: 'gradia-h13-d05-provisioner',
        connectionString: migration,
        schemaName: KNOWLEDGE_VECTOR_SCHEMA,
        ssl: false,
      });
      try {
        await provisioning.createIndex({
          indexName: D05_VECTOR_INDEX,
          dimension: KNOWLEDGE_EMBEDDING_DIMENSIONS,
          metric: KNOWLEDGE_VECTOR_METRIC,
          indexConfig: { type: 'hnsw', hnsw: { m: 16, efConstruction: 64 } },
          metadataIndexes: ['tenantId', 'documentId', 'revision'],
        });
      } finally {
        await provisioning.disconnect();
      }
      await admin.query(
        `revoke all on app_vectors.${D05_VECTOR_INDEX}
           from public, anon, authenticated, service_role;
         grant select, insert, update, delete
           on app_vectors.${D05_VECTOR_INDEX} to gradia_runtime;
         grant usage, select
           on sequence app_vectors.${D05_VECTOR_INDEX}_id_seq to gradia_runtime`,
      );
      const apiGrants = await admin.query<{ grantee: string }>(
        `select grantee
           from information_schema.role_table_grants
          where table_schema = $1
            and table_name = $2
            and grantee in ('anon', 'authenticated', 'service_role', 'PUBLIC')`,
        [KNOWLEDGE_VECTOR_SCHEMA, D05_VECTOR_INDEX],
      );
      expect(apiGrants.rows).toEqual([]);
      const vectorsBefore = await admin.query<{ n: number }>(
        `select count(*)::int as n from app_vectors.${D05_VECTOR_INDEX}`,
      );
      expect(vectorsBefore.rows[0]?.n).toBe(0);

      const batch = openHorizonte13Batch();
      const knowledge = createKnowledgeService({
        db,
        vectorStore: vectors,
        embeddingProvider: batch.provider,
      });

      const cleanup = async (): Promise<void> => {
        for (const documentId of documentIds) {
          await vectors
            .deleteDocument({ tenantId: tenant, documentId })
            .catch(() => undefined);
        }
        await admin.query('delete from app.jobs where tenant_id = any($1::uuid[])', [
          [tenant, otherTenant],
        ]);
        await admin.query(
          'delete from app.knowledge_documents where tenant_id = any($1::uuid[])',
          [[tenant, otherTenant]],
        );
        await admin.query('delete from app.tenants where id = any($1::uuid[])', [
          [tenant, otherTenant],
        ]);
      };

      let cleaned = false;
      try {
        await admin.query(
          'insert into app.tenants(id, name) values ($1, $2), ($3, $4)',
          [tenant, `${fixture.business} H13 D05`, otherTenant, `${fixture.business} ajeno`],
        );
        for (const doc of fixture.documents) {
          const created = await knowledge.createDocument(tenant, { ...doc, active: true });
          documentIds.push(created.id);
        }
        const jobs = await knowledge.processPendingIndexJobs(
          tenant,
          'h13-d05',
          fixture.documents.length + 2,
        );
        expect(jobs).toHaveLength(fixture.documents.length);
        expect(jobs.every((job) => job.status === 'indexed')).toBe(true);
        const expectedChunks = fixture.documents.reduce(
          (total, doc) => total + chunkKnowledgeDocument(doc).length,
          0,
        );
        const indexedChunks = jobs.reduce(
          (total, job) => total + (job.status === 'indexed' ? job.chunks : 0),
          0,
        );
        expect(indexedChunks).toBe(expectedChunks);
        const storedChunks = await admin.query<{ n: number }>(
          `select count(*)::int as n
             from app_vectors.${D05_VECTOR_INDEX}
            where metadata->>'tenantId' = $1`,
          [tenant],
        );
        expect(storedChunks.rows[0]?.n).toBe(expectedChunks);
        batch.log({
          stage: 'indexed',
          documents: jobs.length,
          chunks: indexedChunks,
        });

        for (const split of ['calibration', 'validation'] as const) {
          for (const [index, [query, expected]] of fixture.retrieval[split].entries()) {
            const result = await knowledge.searchKnowledge(tenant, {
              query,
              topK: 3,
              minScore: -1,
            });
            expect(result.status).toBe('found');
            const hits = loggedHits(documentIds, result);
            expect(hits.length).toBeGreaterThan(0);
            expect(hits.length).toBeLessThanOrEqual(3);
            expect(hits.every((hit) => hit.doc >= 0)).toBe(true);
            expect(hits.every((hit) => hit.model === D05_MODEL)).toBe(true);
            expect(
              hits.every((hit, position) => position === 0 || hit.score <= (hits[position - 1]?.score ?? -1)),
            ).toBe(true);
            batch.log({ split, index, expected, hits });
            if (process.env.A09_SHOW_SYNTHETIC === '1') {
              console.info('H13 real', split, index, expected, hits);
            }
          }
        }

        const isolated = await knowledge.searchKnowledge(otherTenant, {
          query: firstQuery,
          topK: 3,
          minScore: -1,
        });
        expect(isolated).toEqual({ status: 'not_found' });
        const otherVectors = await admin.query<{ n: number }>(
          `select count(*)::int as n
             from app_vectors.${D05_VECTOR_INDEX}
            where metadata->>'tenantId' = $1`,
          [otherTenant],
        );
        expect(otherVectors.rows[0]?.n).toBe(0);
        batch.log({ check: 'isolation', status: isolated.status, otherVectors: 0 });

        const firstDocumentId = documentIds[0];
        if (!firstDocumentId) throw new Error('h13_missing_document');
        await knowledge.setDocumentActive(tenant, firstDocumentId, false);
        const afterDeactivation = await knowledge.searchKnowledge(tenant, {
          query: firstQuery,
          topK: 3,
          minScore: -1,
        });
        expect(afterDeactivation.status).toBe('found');
        if (afterDeactivation.status === 'found') {
          expect(
            afterDeactivation.hits.some((hit) => hit.documentId === firstDocumentId),
          ).toBe(false);
        }
        const removedDocumentChunks = await admin.query<{ n: number }>(
          `select count(*)::int as n
             from app_vectors.${D05_VECTOR_INDEX}
            where metadata->>'tenantId' = $1
              and metadata->>'documentId' = $2`,
          [tenant, firstDocumentId],
        );
        expect(removedDocumentChunks.rows[0]?.n).toBe(0);
        batch.log({
          check: 'deactivation',
          status: afterDeactivation.status,
          hits: loggedHits(documentIds, afterDeactivation),
        });

        await cleanup();
        cleaned = true;
        const remainingVectors = await admin.query<{ n: number }>(
          `select count(*)::int as n
             from app_vectors.${D05_VECTOR_INDEX}
            where metadata->>'tenantId' = any($1::text[])`,
          [[tenant, otherTenant]],
        );
        expect(remainingVectors.rows[0]?.n).toBe(0);
        const allVectors = await admin.query<{ n: number }>(
          `select count(*)::int as n from app_vectors.${D05_VECTOR_INDEX}`,
        );
        expect(allVectors.rows[0]?.n).toBe(0);
        for (const table of ['jobs', 'knowledge_documents']) {
          const remaining = await admin.query<{ n: number }>(
            `select count(*)::int as n from app.${table} where tenant_id = any($1::uuid[])`,
            [[tenant, otherTenant]],
          );
          expect(remaining.rows[0]?.n).toBe(0);
        }
        const remainingTenants = await admin.query<{ n: number }>(
          'select count(*)::int as n from app.tenants where id = any($1::uuid[])',
          [[tenant, otherTenant]],
        );
        expect(remainingTenants.rows[0]?.n).toBe(0);
        expect(batch.count()).toBe(46);
        expect(HORIZONTE13_PRIOR_EMBEDDING_COST + batch.actualCost()).toBeLessThanOrEqual(
          HORIZONTE13_EMBEDDING_CAP,
        );
        batch.log({
          complete: true,
          calls: batch.count(),
          actualCost: batch.actualCost(),
          priorEmbeddingsCost: HORIZONTE13_PRIOR_EMBEDDING_COST,
          vectorsRemaining: allVectors.rows[0]?.n,
        });
      } finally {
        if (!cleaned) await cleanup().catch(() => undefined);
        await Promise.all([
          vectors.disconnect(),
          db.close(),
          admin.end(),
        ]);
      }
    },
    240_000,
  );
}
