import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { AppConfig } from '../../config/config.js';
import { PostgresDatabase } from '../../infrastructure/postgres/database.js';
import { createDeterministicEmbeddingProvider } from '../../modules/knowledge/knowledge-embeddings.js';
import type { EmbeddingProvider } from '../../modules/knowledge/knowledge-embeddings.js';
import { createKnowledgeService } from '../../modules/knowledge/knowledge-service.js';
import type { KnowledgeService } from '../../modules/knowledge/knowledge-service.js';
import { createPgVectorKnowledgeStore } from '../../modules/knowledge/knowledge-vector-store.js';
import type { KnowledgeVectorStore } from '../../modules/knowledge/knowledge-vector-store.js';
import {
  TENANT_ALPHA,
  TENANT_BETA,
  createAdminPool,
  createRuntimeClient,
  loadIntegrationConfig,
} from '../helpers/local-env.js';

describe('BL-A04 - conocimiento textual, indexación durable y PgVector', () => {
  let config: AppConfig;
  let db: PostgresDatabase;
  let vectorStore: KnowledgeVectorStore;
  let service: KnowledgeService;
  let adminPool: ReturnType<typeof createAdminPool>;
  const createdDocuments: Array<{ tenantId: string; documentId: string }> = [];
  const isolatedTenants: string[] = [];

  // A zero-hit assertion requires a corpus without other matching documents.
  async function isolatedTenant() {
    const id = randomUUID();
    await adminPool.query("insert into app.tenants(id,name) values ($1,'Revisiones sintéticas')",[id]);
    isolatedTenants.push(id);
    return id;
  }

  async function cleanupDocument(tenantId: string, documentId: string): Promise<void> {
    await vectorStore.deleteDocument({ tenantId, documentId }).catch(() => undefined);
    await adminPool.query('delete from app.jobs where tenant_id = $1 and document_id = $2', [
      tenantId,
      documentId,
    ]);
    await adminPool.query('delete from app.knowledge_documents where tenant_id = $1 and id = $2', [
      tenantId,
      documentId,
    ]);
  }

  async function createDocument(
    tenantId: string,
    input: { title: string; content: string; active: boolean },
  ) {
    const document = await service.createDocument(tenantId, input);
    createdDocuments.push({ tenantId, documentId: document.id });
    return document;
  }

  async function processAll(tenantId: string, workerId = 'test-indexer') {
    const outcomes = [];
    for (let count = 0; count < 30; count += 1) {
      const outcome = await service.processNextIndexJob(tenantId, workerId);
      if (!outcome) break;
      outcomes.push(outcome);
    }
    return outcomes;
  }

  beforeAll(() => {
    config = loadIntegrationConfig();
    db = new PostgresDatabase(config.database);
    vectorStore = createPgVectorKnowledgeStore(config.database);
    service = createKnowledgeService({
      db,
      vectorStore,
      embeddingProvider: createDeterministicEmbeddingProvider(),
    });
    adminPool = createAdminPool();
  });

  afterAll(async () => {
    for (const created of createdDocuments) {
      await cleanupDocument(created.tenantId, created.documentId).catch(() => undefined);
    }
    for (const id of isolatedTenants) {
      await adminPool.query('delete from app.tenants where id=$1',[id]);
    }
    await vectorStore?.disconnect();
    await db?.close();
    await adminPool?.end();
  });

  it('indexa un documento activo y recupera evidencia con una consulta parafraseada', async () => {
    const token = `aurora-${randomUUID().slice(0, 8)}`;
    const document = await createDocument(TENANT_ALPHA, {
      title: `Guía de entregas ${token}`,
      content: `## Entregas urgentes\nLos pedidos urgentes de ${token} se entregan en 12 horas hábiles en la ciudad.\n\n## Preguntas frecuentes\n¿Cuánto tarda una entrega urgente de ${token}? La entrega urgente de ${token} tarda 12 horas hábiles.`,
      active: true,
    });
    expect(document.indexStatus).toBe('pending');
    expect(document.contentRevision).toBe('1');
    expect(document.indexedRevision).toBeNull();

    const outcomes = await processAll(TENANT_ALPHA);
    const ourOutcome = outcomes.find((outcome) => outcome.documentId === document.id);
    expect(ourOutcome?.status).toBe('indexed');
    const indexed = await service.getDocument(TENANT_ALPHA, document.id);
    expect(indexed.indexStatus).toBe('ready');
    expect(indexed.indexedRevision).toBe('1');
    expect(indexed.indexedAt).toBeTruthy();

    const found = await service.searchKnowledge(TENANT_ALPHA, {
      query: `¿En cuánto tiempo se entrega un pedido urgente de ${token}?`,
    });
    expect(found.status).toBe('found');
    if (found.status === 'found') {
      expect(found.hits[0]?.documentId).toBe(document.id);
      expect(found.hits[0]?.revision).toBe('1');
      expect(found.hits[0]?.content).toContain(token);
      expect(found.hits[0]?.model).toBe('deterministic-local-v1');
      expect(found.hits.every((hit) => hit.score >= 0.12)).toBe(true);
    }

    const unrelated = await service.searchKnowledge(TENANT_ALPHA, {
      query: 'receta de cocina italiana',
    });
    expect(unrelated).toEqual({ status: 'not_found' });
  });

  it('A08 rechaza fragmentos suplantados incluso si la revisión y el tenant parecen válidos', async () => {
    const title = 'Manual ' + randomUUID();
    const content = 'La entrega sintética de Alfa se realiza los miércoles.';
    const doc = await createDocument(TENANT_ALPHA, {title, content, active:true});
    await processAll(TENANT_ALPHA);
    const embeddingProvider = createDeterministicEmbeddingProvider();
    const rows = await vectorStore.query({
      tenantId: TENANT_ALPHA, queryVector: await embeddingProvider.embed(title + '\n' + content),
      topK: 10, minScore: 0,
    });
    const hit = rows.find(row => row.metadata.documentId === doc.id);
    if (!hit) throw new Error('missing_indexed_fixture');
    const search = async (candidate: NonNullable<typeof hit>) => createKnowledgeService({
      db, embeddingProvider, vectorStore: { ...vectorStore, query: async () => [candidate] },
    }).searchKnowledge(TENANT_ALPHA, {query: title, minScore: 0});
    expect((await search(hit)).status).toBe('found');
    for (const candidate of [
      { ...hit, id: hit.id.replace(TENANT_ALPHA, TENANT_BETA) },
      { ...hit, metadata: {...hit.metadata, tenantId: TENANT_BETA} },
      { ...hit, metadata: {...hit.metadata, content:'Contenido ajeno de Beta'} },
      { ...hit, metadata: {...hit.metadata, title:'Título ajeno de Beta'} },
    ]) {
      expect(await search(candidate)).toEqual({status:'not_found'});
    }
    await expect(vectorStore.deleteDocument({tenantId: '', documentId:doc.id})).rejects.toThrow('vector_scope_invalid');
    await vectorStore.deleteDocument({tenantId:TENANT_BETA, documentId:doc.id});
    expect((await service.searchKnowledge(TENANT_ALPHA, {query:title, minScore:0})).status).toBe('found');
  });

  it('aísla recuperación y vectores por tenant aunque el contenido sea idéntico', async () => {
    const token = `nocturno-${randomUUID().slice(0, 8)}`;
    const content = `## Horario ${token}\nEl club ${token} abre de 21:00 a 02:00 todos los viernes.\n\n## Preguntas frecuentes\n¿Cuándo abre el club ${token}? Abre los viernes de 21:00 a 02:00.`;
    const alphaDocument = await createDocument(TENANT_ALPHA, {
      title: `Club ${token}`,
      content,
      active: true,
    });
    const betaDocument = await createDocument(TENANT_BETA, {
      title: `Club ${token}`,
      content,
      active: true,
    });
    await processAll(TENANT_ALPHA);
    await processAll(TENANT_BETA);

    const alphaResult = await service.searchKnowledge(TENANT_ALPHA, {
      query: `¿Cuándo abre el club ${token}?`,
    });
    const betaResult = await service.searchKnowledge(TENANT_BETA, {
      query: `¿Cuándo abre el club ${token}?`,
    });
    expect(alphaResult.status).toBe('found');
    expect(betaResult.status).toBe('found');
    if (alphaResult.status === 'found') {
      expect(alphaResult.hits.map((hit) => hit.documentId)).toContain(alphaDocument.id);
      expect(alphaResult.hits.map((hit) => hit.documentId)).not.toContain(betaDocument.id);
    }
    if (betaResult.status === 'found') {
      expect(betaResult.hits.map((hit) => hit.documentId)).toContain(betaDocument.id);
      expect(betaResult.hits.map((hit) => hit.documentId)).not.toContain(alphaDocument.id);
    }
  });

  it('AI-06 invalida la revisión anterior, publica la nueva y la excluye al desactivar', async () => {
    const tenant = await isolatedTenant();
    // Keep the local embedding coordinates stable across runs.
    const token = 'revisionmostrador';
    const oldCode = `antiguo${token}`;
    const newCode = `nuevo${token}`;
    const document = await createDocument(tenant, {
      title: `Documento ${token}`,
      content: `## Regla primera\nEl código vigente es ${oldCode} y se atiende en mostrador.`,
      active: true,
    });
    await processAll(tenant);
    const oldSearch = await service.searchKnowledge(tenant, {
      query: `${oldCode} mostrador`,
    });
    expect(oldSearch.status).toBe('found');

    // Actualizar antes de procesar la nueva revisión deja el documento sin cobertura.
    const updated = await service.updateDocument(tenant, document.id, {
      title: `Documento ${token}`,
      content: `## Regla segunda\nEl código vigente es ${newCode} y se atiende por ventanilla.`,
      active: true,
    });
    expect(updated.contentRevision).toBe('2');
    expect(updated.indexedRevision).toBeNull();
    expect(updated.indexStatus).toBe('pending');

    const staleVectorSearch = await service.searchKnowledge(tenant, {
      query: `${oldCode} mostrador`,
    });
    expect(staleVectorSearch).toEqual({ status: 'not_found' });

    const outcomes = await processAll(tenant);
    const ours = outcomes.filter((outcome) => outcome.documentId === document.id);
    expect(ours.some((outcome) => outcome.status === 'indexed' && outcome.revision === '2')).toBe(
      true,
    );

    const current = await service.getDocument(tenant, document.id);
    expect(current.indexStatus).toBe('ready');
    expect(current.indexedRevision).toBe('2');

    const oldAfter = await service.searchKnowledge(tenant, {
      query: `${oldCode} mostrador`,
    });
    expect(oldAfter).toEqual({ status: 'not_found' });
    const newSearch = await service.searchKnowledge(tenant, {
      query: `${newCode} ventanilla`,
    });
    expect(newSearch.status).toBe('found');
    if (newSearch.status === 'found') {
      expect(newSearch.hits[0]?.documentId).toBe(document.id);
      expect(newSearch.hits[0]?.revision).toBe('2');
    }

    const remainingVectors = await adminPool.query<{ count: string }>(
      `select count(*)::text as count from app_vectors.knowledge_chunks
        where metadata->>'tenantId' = $1 and metadata->>'documentId' = $2`,
      [tenant, document.id],
    );
    expect(remainingVectors.rows[0]?.count).toBe('1');
    expect(
      await adminPool.query<{ count: string }>(
        `select count(*)::text as count from app_vectors.knowledge_chunks
          where metadata->>'tenantId' = $1 and metadata->>'documentId' = $2
            and metadata->>'revision' = '1'`,
        [tenant, document.id],
      ),
    ).toMatchObject({ rows: [{ count: '0' }] });
    await service.setDocumentActive(tenant, document.id, false);
    for (const query of [oldCode+' mostrador', newCode+' ventanilla']) {
      expect(await service.searchKnowledge(tenant, {query})).toEqual({status:'not_found'});
    }
  });

  it('cancela un trabajo obsoleto si el documento cambia antes de procesar la revisión', async () => {
    const tenant = await isolatedTenant();
    const token = 'revisionborrador';
    const oldCode = `inicial${token}`;
    const newCode = `final${token}`;
    const document = await createDocument(tenant, {
      title: `Borrador ${token}`,
      content: `## Borrador\nContenido inicial ${oldCode} antes de corregir.`,
      active: true,
    });
    const updated = await service.updateDocument(tenant, document.id, {
      title: `Borrador ${token}`,
      content: `## Corregido\nContenido final ${newCode} después de corregir.`,
      active: true,
    });
    expect(updated.contentRevision).toBe('2');

    const outcomes = await processAll(tenant);
    const ours = outcomes.filter((outcome) => outcome.documentId === document.id);
    expect(
      ours.some(
        (outcome) =>
          outcome.status === 'cancelled' &&
          outcome.revision === '1' &&
          outcome.reasonCode === 'stale_revision',
      ),
    ).toBe(true);
    expect(ours.some((outcome) => outcome.status === 'indexed' && outcome.revision === '2')).toBe(
      true,
    );
    const current = await service.getDocument(tenant, document.id);
    expect(current.indexStatus).toBe('ready');
    expect(current.indexedRevision).toBe('2');
    expect(
      await service.searchKnowledge(tenant, { query: oldCode }),
    ).toEqual({ status: 'not_found' });
    expect(
      (await service.searchKnowledge(tenant, { query: newCode })).status,
    ).toBe('found');
  });

  it('desactivar excluye inmediatamente y reactivar exige nueva indexación', async () => {
    const token = `reactiva-${randomUUID().slice(0, 8)}`;
    const document = await createDocument(TENANT_ALPHA, {
      title: `Aviso ${token}`,
      content: `## Aviso\nEl aviso ${token} indica que el servicio inicia a las 8:00.`,
      active: true,
    });
    await processAll(TENANT_ALPHA);
    expect(
      (await service.searchKnowledge(TENANT_ALPHA, { query: `${token} servicio inicia` })).status,
    ).toBe('found');

    const revision = async (tenantId: string) => Number((await adminPool.query(
      'select dispatch_revision from app.assistants where tenant_id=$1', [tenantId],
    )).rows[0].dispatch_revision);
    const alpha = await revision(TENANT_ALPHA);
    const beta = await revision(TENANT_BETA);
    const deactivated = await service.setDocumentActive(TENANT_ALPHA, document.id, false);
    expect(await revision(TENANT_ALPHA)).toBe(alpha + 1);
    expect(deactivated.active).toBe(false);
    expect(deactivated.indexStatus).toBe('inactive');
    expect(deactivated.indexedRevision).toBeNull();
    expect(deactivated.contentRevision).toBe('2');
    expect(
      await service.searchKnowledge(TENANT_ALPHA, { query: `${token} servicio inicia` }),
    ).toEqual({ status: 'not_found' });

    const vectorsAfterDeactivate = await adminPool.query<{ count: string }>(
      `select count(*)::text as count from app_vectors.knowledge_chunks
        where metadata->>'tenantId' = $1 and metadata->>'documentId' = $2`,
      [TENANT_ALPHA, document.id],
    );
    expect(vectorsAfterDeactivate.rows[0]?.count).toBe('0');

    const reactivated = await service.setDocumentActive(TENANT_ALPHA, document.id, true);
    expect(reactivated.active).toBe(true);
    expect(reactivated.indexStatus).toBe('pending');
    expect(reactivated.contentRevision).toBe('3');
    expect(await revision(TENANT_ALPHA)).toBe(alpha + 2);
    expect(
      await service.searchKnowledge(TENANT_ALPHA, { query: `${token} servicio inicia` }),
    ).toEqual({ status: 'not_found' });

    const outcomes = await processAll(TENANT_ALPHA);
    expect(
      outcomes.some(
        (outcome) =>
          outcome.documentId === document.id &&
          outcome.status === 'indexed' &&
          outcome.revision === '3',
      ),
    ).toBe(true);
    expect(await revision(TENANT_ALPHA)).toBeGreaterThan(alpha + 2);
    expect(await revision(TENANT_BETA)).toBe(beta);
    expect(
      (await service.searchKnowledge(TENANT_ALPHA, { query: `${token} servicio inicia` })).status,
    ).toBe('found');
  });

  it('un fallo de embeddings deja el trabajo fallido sin publicar contenido obsoleto', async () => {
    // Random tokens can hash to a seeded FAQ's embedding coordinate.
    const token = 'pruebadeindexacionfallida';
    const uniqueToken = `fallo${token}`;
    const failingProvider: EmbeddingProvider = {
      id: 'deterministic-local-v1',
      dimensions: 1536,
      async embed() {
        throw new Error('fallo sintético de embeddings');
      },
      async embedBatch() {
        throw new Error('fallo sintético de embeddings');
      },
    };
    const failingService = createKnowledgeService({
      db,
      vectorStore,
      embeddingProvider: failingProvider,
    });
    const document = await createDocument(TENANT_ALPHA, {
      title: `Fallo ${token}`,
      content: `## Fallo\nEl contenido ${uniqueToken} no debe publicarse si falla el embedding.`,
      active: true,
    });
    const outcomes = [];
    for (let count = 0; count < 30; count += 1) {
      const outcome = await failingService.processNextIndexJob(TENANT_ALPHA, 'test-failing');
      if (!outcome) break;
      outcomes.push(outcome);
    }
    const ours = outcomes.find((outcome) => outcome.documentId === document.id);
    expect(ours).toMatchObject({ status: 'failed', reasonCode: 'embedding_failed' });

    const failedDocument = await service.getDocument(TENANT_ALPHA, document.id);
    expect(failedDocument.indexStatus).toBe('failed');
    expect(failedDocument.indexedRevision).toBeNull();
    expect(failedDocument.indexErrorCode).toBe('embedding_failed');
    const indexed = await adminPool.query(
      `select 1 from app_vectors.knowledge_chunks
        where metadata->>'tenantId'=$1 and metadata->>'documentId'=$2`,
      [TENANT_ALPHA, document.id],
    );
    expect(indexed.rowCount).toBe(0);

    const searchWithFailingProvider = await failingService.searchKnowledge(TENANT_ALPHA, {
      query: uniqueToken,
    });
    expect(searchWithFailingProvider).toEqual({
      status: 'unavailable',
      reasonCode: 'embedding_unavailable',
    });
    const searchWithWorkingProvider = await service.searchKnowledge(TENANT_ALPHA, {
      query: uniqueToken,
    });
    // A different document can match the same local embedding coordinate.
    // The failed document must be absent even when the search returns hits.
    if (searchWithWorkingProvider.status === 'found') {
      for (const hit of searchWithWorkingProvider.hits) {
        expect(hit.documentId).not.toBe(document.id);
        expect(hit.content).not.toContain(uniqueToken);
      }
    } else {
      expect(searchWithWorkingProvider).toEqual({ status: 'not_found' });
    }

    const brokenVectorStore: KnowledgeVectorStore = {
      ...vectorStore,
      async query() {
        throw new Error('fallo sintético de vector store');
      },
    };
    const brokenService = createKnowledgeService({
      db,
      vectorStore: brokenVectorStore,
      embeddingProvider: createDeterministicEmbeddingProvider(),
    });
    expect(
      await brokenService.searchKnowledge(TENANT_ALPHA, { query: 'horario de atención' }),
    ).toEqual({ status: 'unavailable', reasonCode: 'vector_store_unavailable' });
  });

  it('RLS, grants y roles de Data API protegen documentos, jobs y el esquema nativo', async () => {
    const client = createRuntimeClient();
    await client.connect();
    try {
      const withoutContext = await client.query<{ docs: string; jobs: string }>(
        `select (select count(*)::text from app.knowledge_documents) as docs,
                (select count(*)::text from app.jobs) as jobs`,
      );
      expect(withoutContext.rows[0]).toEqual({ docs: '0', jobs: '0' });

      await client.query('begin');
      await client.query("select set_config('app.tenant_id', $1, true)", [TENANT_ALPHA]);
      const alphaDocs = await client.query<{ tenant_id: string }>(
        'select distinct tenant_id from app.knowledge_documents',
      );
      expect(alphaDocs.rows).toEqual([{ tenant_id: TENANT_ALPHA }]);
      await client.query('rollback');
    } finally {
      await client.end();
    }

    const privileges = await adminPool.query<{
      role: string;
      native_select: boolean;
      docs_select: boolean;
    }>(
      `select role, has_table_privilege(role, 'app_vectors.knowledge_chunks', 'SELECT') as native_select,
              has_table_privilege(role, 'app.knowledge_documents', 'SELECT') as docs_select
         from unnest(array['anon', 'authenticated', 'service_role', 'gradia_runtime']) as role`,
    );
    const byRole = new Map(privileges.rows.map((row) => [row.role, row]));
    for (const role of ['anon', 'authenticated', 'service_role']) {
      expect(byRole.get(role)).toEqual({
        role,
        native_select: false,
        docs_select: false,
      });
    }
    expect(byRole.get('gradia_runtime')).toEqual({
      role: 'gradia_runtime',
      native_select: true,
      docs_select: true,
    });
  });
});
