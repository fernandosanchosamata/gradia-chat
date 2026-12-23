import { AppError } from '../../infrastructure/errors.js';
import { isUuid } from '../../infrastructure/postgres/database.js';
import type { PostgresDatabase } from '../../infrastructure/postgres/database.js';
import {
  claimNextIndexDocumentJobRepository,
  enqueueIndexDocumentJobRepository,
  finishIndexDocumentJobRepository,
  lockClaimedIndexDocumentJobRepository,
} from '../jobs/job-repository.js';
import { chunkKnowledgeDocument } from './knowledge-chunking.js';
import type {
  KnowledgeDocument,
  KnowledgeDocumentInput,
  KnowledgeHit,
  KnowledgeIndexJobOutcome,
  KnowledgeSearchResult,
} from './knowledge-contracts.js';
import {
  parseKnowledgeDocumentInput,
  parseKnowledgeSearchQuery,
} from './knowledge-contracts.js';
import type { EmbeddingProvider } from './knowledge-embeddings.js';
import {
  failKnowledgeDocumentIndexRepository,
  getKnowledgeDocumentRepository,
  insertKnowledgeDocumentRepository,
  listKnowledgeDocumentsForValidationRepository,
  lockKnowledgeDocumentRepository,
  markKnowledgeDocumentIndexingRepository,
  publishKnowledgeDocumentRevisionRepository,
  updateKnowledgeDocumentRepository,
} from './knowledge-repository.js';
import { knowledgeVectorId, type KnowledgeVectorStore } from './knowledge-vector-store.js';

export interface KnowledgeServiceDependencies {
  db: PostgresDatabase;
  vectorStore: KnowledgeVectorStore;
  embeddingProvider: EmbeddingProvider;
}

export interface KnowledgeService {
  createDocument(tenantId: string, input: unknown): Promise<KnowledgeDocument>;
  updateDocument(tenantId: string, documentId: string, input: unknown): Promise<KnowledgeDocument>;
  setDocumentActive(tenantId: string, documentId: string, active: boolean): Promise<KnowledgeDocument>;
  getDocument(tenantId: string, documentId: string): Promise<KnowledgeDocument>;
  processNextIndexJob(tenantId: string, workerId: string): Promise<KnowledgeIndexJobOutcome | null>;
  processPendingIndexJobs(
    tenantId: string,
    workerId: string,
    maxJobs?: number,
  ): Promise<KnowledgeIndexJobOutcome[]>;
  searchKnowledge(tenantId: string, input: unknown): Promise<KnowledgeSearchResult>;
}

function isFiniteEmbedding(vector: unknown, dimensions: number): vector is number[] {
  return (
    Array.isArray(vector) &&
    vector.length === dimensions &&
    vector.every((value) => typeof value === 'number' && Number.isFinite(value))
  );
}

function errorCode(error: unknown): string {
  if (error && typeof error === 'object' && 'code' in error) {
    const code = (error as { code?: unknown }).code;
    if (typeof code === 'string') return code.slice(0, 80);
  }
  return 'unknown_error';
}

function parseChunkMetadata(metadata: Record<string, unknown>): {
  tenantId: string;
  documentId: string;
  revision: string;
  position: number;
  title: string;
  content: string;
  model: string;
} | null {
  const tenantId = metadata.tenantId;
  const documentId = metadata.documentId;
  const revision = metadata.revision;
  const position = metadata.position;
  const title = metadata.title;
  const content = metadata.content;
  const model = metadata.model;
  if (
    typeof tenantId !== 'string' ||
    typeof documentId !== 'string' ||
    !isUuid(documentId) ||
    typeof revision !== 'string' ||
    !/^[1-9][0-9]*$/.test(revision) ||
    typeof position !== 'number' ||
    !Number.isInteger(position) ||
    position < 0 ||
    typeof title !== 'string' ||
    typeof content !== 'string' ||
    typeof model !== 'string'
  ) {
    return null;
  }
  return { tenantId, documentId, revision, position, title, content, model };
}

export function batchEmbeddingInputs(inputs: readonly string[], maxBytes = 6000): string[][] {
  const batches: string[][] = [];
  let current: string[] = [];
  for (const input of inputs) {
    const candidate = [...current, input];
    if (current.length > 0 && Buffer.byteLength(JSON.stringify(candidate), 'utf8') > maxBytes) {
      batches.push(current);
      current = [input];
    } else {
      current = candidate;
    }
  }
  if (current.length > 0) batches.push(current);
  return batches;
}

export function createKnowledgeService(deps: KnowledgeServiceDependencies): KnowledgeService {
  const { db, vectorStore, embeddingProvider } = deps;

  async function cleanupRevision(
    tenantId: string,
    documentId: string,
    revision: string,
  ): Promise<void> {
    await vectorStore.deleteRevision({ tenantId, documentId, revision }).catch(() => undefined);
  }

  async function failJob(
    tenantId: string,
    job: { id: string; documentId: string; documentRevision: string; fence: string },
    workerId: string,
    reasonCode: string,
  ): Promise<KnowledgeIndexJobOutcome> {
    await db
      .withTenant(tenantId, async (client) => {
        const locked = await lockClaimedIndexDocumentJobRepository(
          client,
          tenantId,
          job.id,
          workerId,
          job.fence,
        );
        if (!locked) return;
        await failKnowledgeDocumentIndexRepository(
          client,
          tenantId,
          job.documentId,
          job.documentRevision,
          reasonCode,
        );
        await finishIndexDocumentJobRepository(client, tenantId, job.id, 'failed', reasonCode);
      })
      .catch(() => undefined);
    await cleanupRevision(tenantId, job.documentId, job.documentRevision);
    return {
      status: 'failed',
      jobId: job.id,
      documentId: job.documentId,
      revision: job.documentRevision,
      reasonCode,
    };
  }

  return {
    async createDocument(tenantId, input): Promise<KnowledgeDocument> {
      const parsed = parseKnowledgeDocumentInput(input);
      return db.withTenant(tenantId, async (client) => {
        const document = await insertKnowledgeDocumentRepository(client, tenantId, parsed);
        if (document.active) {
          await enqueueIndexDocumentJobRepository(
            client,
            tenantId,
            document.id,
            document.contentRevision,
          );
        }
        return document;
      });
    },

    async updateDocument(tenantId, documentId, input): Promise<KnowledgeDocument> {
      const parsed = parseKnowledgeDocumentInput(input);
      if (!isUuid(documentId)) throw new AppError('not_found', 404, 'Documento no encontrado');
      return db.withTenant(tenantId, async (client) => {
        const current = await lockKnowledgeDocumentRepository(client, tenantId, documentId);
        if (!current) throw new AppError('not_found', 404, 'Documento no encontrado');
        if (
          current.title === parsed.title &&
          current.content === parsed.content &&
          current.active === parsed.active
        ) {
          return current;
        }
        const nextRevision = Number(current.contentRevision) + 1;
        const updated = await updateKnowledgeDocumentRepository(
          client,
          tenantId,
          documentId,
          parsed,
          nextRevision,
        );
        if (!updated) throw new AppError('not_found', 404, 'Documento no encontrado');
        if (updated.active) {
          await enqueueIndexDocumentJobRepository(
            client,
            tenantId,
            updated.id,
            updated.contentRevision,
          );
        }
        return updated;
      });
    },

    async setDocumentActive(tenantId, documentId, active): Promise<KnowledgeDocument> {
      if (!isUuid(documentId)) throw new AppError('not_found', 404, 'Documento no encontrado');
      const updated = await db.withTenant(tenantId, async (client) => {
        const current = await lockKnowledgeDocumentRepository(client, tenantId, documentId);
        if (!current) throw new AppError('not_found', 404, 'Documento no encontrado');
        if (current.active === active) return current;
        const input: KnowledgeDocumentInput = {
          title: current.title,
          content: current.content,
          active,
        };
        const nextRevision = Number(current.contentRevision) + 1;
        const result = await updateKnowledgeDocumentRepository(
          client,
          tenantId,
          documentId,
          input,
          nextRevision,
        );
        if (!result) throw new AppError('not_found', 404, 'Documento no encontrado');
        if (result.active) {
          await enqueueIndexDocumentJobRepository(
            client,
            tenantId,
            result.id,
            result.contentRevision,
          );
        }
        return result;
      });
      if (!active) {
        await vectorStore.deleteDocument({ tenantId, documentId }).catch(() => undefined);
      }
      return updated;
    },

    async getDocument(tenantId, documentId): Promise<KnowledgeDocument> {
      if (!isUuid(documentId)) throw new AppError('not_found', 404, 'Documento no encontrado');
      return db.withTenant(tenantId, async (client) => {
        const document = await getKnowledgeDocumentRepository(client, tenantId, documentId);
        if (!document) throw new AppError('not_found', 404, 'Documento no encontrado');
        return document;
      });
    },

    async processNextIndexJob(tenantId, workerId): Promise<KnowledgeIndexJobOutcome | null> {
      const worker = workerId.trim();
      if (!worker || worker.length > 100) throw new Error('workerId inválido');
      if (!isUuid(tenantId)) throw new Error('tenant_id inválido');

      const job = await db.withTenant(tenantId, async (client) => {
        const claimed = await claimNextIndexDocumentJobRepository(client, tenantId, worker);
        if (!claimed) return null;
        await markKnowledgeDocumentIndexingRepository(
          client,
          tenantId,
          claimed.documentId,
          claimed.documentRevision,
        );
        return claimed;
      });
      if (!job) return null;

      const document = await db.withTenant(tenantId, (client) =>
        getKnowledgeDocumentRepository(client, tenantId, job.documentId),
      );

      if (
        !document ||
        !document.active ||
        document.contentRevision !== job.documentRevision
      ) {
        const reasonCode = !document
          ? 'document_missing'
          : !document.active
            ? 'document_inactive'
            : 'stale_revision';
        const finalized = await db.withTenant(tenantId, async (client) => {
          const locked = await lockClaimedIndexDocumentJobRepository(
            client,
            tenantId,
            job.id,
            worker,
            job.fence,
          );
          if (!locked) return false;
          await finishIndexDocumentJobRepository(
            client,
            tenantId,
            job.id,
            'cancelled',
            reasonCode,
          );
          return true;
        });
        await cleanupRevision(tenantId, job.documentId, job.documentRevision);
        if (!finalized) {
          return {
            status: 'lost_claim',
            jobId: job.id,
            documentId: job.documentId,
            revision: job.documentRevision,
          };
        }
        return {
          status: 'cancelled',
          jobId: job.id,
          documentId: job.documentId,
          revision: job.documentRevision,
          reasonCode,
        };
      }

      const chunks = chunkKnowledgeDocument({ title: document.title, content: document.content });
      if (chunks.length === 0) {
        return failJob(tenantId, job, worker, 'empty_document');
      }

      let embeddings: number[][] = [];
      try {
        const batches = batchEmbeddingInputs(
          chunks.map((chunk) => `${document.title}\n${chunk.text}`),
        );
        for (const batch of batches) {
          embeddings.push(...await embeddingProvider.embedBatch(batch));
        }
        if (
          embeddings.length !== chunks.length ||
          embeddings.some((vector) => !isFiniteEmbedding(vector, embeddingProvider.dimensions))
        ) {
          return failJob(tenantId, job, worker, 'embedding_invalid');
        }
      } catch {
        return failJob(tenantId, job, worker, 'embedding_failed');
      }

      try {
        await vectorStore.upsertDocumentChunks({
          tenantId,
          documentId: document.id,
          revision: job.documentRevision,
          title: document.title,
          model: embeddingProvider.id,
          chunks: chunks.map((chunk, index) => ({
            position: chunk.position,
            text: chunk.text,
            embedding: embeddings[index] ?? [],
          })),
        });
      } catch {
        return failJob(tenantId, job, worker, 'vector_upsert_failed');
      }

      let publishStatus: 'indexed' | 'cancelled' | 'lost_claim';
      try {
        publishStatus = await db.withTenant(tenantId, async (client) => {
          const locked = await lockClaimedIndexDocumentJobRepository(
            client,
            tenantId,
            job.id,
            worker,
            job.fence,
          );
          if (!locked) return 'lost_claim' as const;
          const current = await lockKnowledgeDocumentRepository(client, tenantId, job.documentId);
          if (!current || !current.active || current.contentRevision !== job.documentRevision) {
            const reasonCode = !current
              ? 'document_missing'
              : !current.active
                ? 'document_inactive'
                : 'stale_revision';
            await finishIndexDocumentJobRepository(
              client,
              tenantId,
              job.id,
              'cancelled',
              reasonCode,
            );
            return 'cancelled' as const;
          }
          const published = await publishKnowledgeDocumentRevisionRepository(
            client,
            tenantId,
            job.documentId,
            job.documentRevision,
          );
          if (!published) {
            await finishIndexDocumentJobRepository(
              client,
              tenantId,
              job.id,
              'cancelled',
              'stale_revision',
            );
            return 'cancelled' as const;
          }
          await finishIndexDocumentJobRepository(client, tenantId, job.id, 'done', null);
          return 'indexed' as const;
        });
      } catch {
        return failJob(tenantId, job, worker, 'publication_failed');
      }

      if (publishStatus !== 'indexed') {
        await cleanupRevision(tenantId, job.documentId, job.documentRevision);
        if (publishStatus === 'lost_claim') {
          return {
            status: 'lost_claim',
            jobId: job.id,
            documentId: job.documentId,
            revision: job.documentRevision,
          };
        }
        return {
          status: 'cancelled',
          jobId: job.id,
          documentId: job.documentId,
          revision: job.documentRevision,
          reasonCode: 'stale_revision',
        };
      }

      await vectorStore
        .deleteOtherRevisions({
          tenantId,
          documentId: job.documentId,
          revision: job.documentRevision,
        })
        .catch(() => undefined);

      return {
        status: 'indexed',
        jobId: job.id,
        documentId: job.documentId,
        revision: job.documentRevision,
        chunks: chunks.length,
      };
    },

    async processPendingIndexJobs(
      tenantId,
      workerId,
      maxJobs = 50,
    ): Promise<KnowledgeIndexJobOutcome[]> {
      const results: KnowledgeIndexJobOutcome[] = [];
      for (let count = 0; count < maxJobs; count += 1) {
        const outcome = await this.processNextIndexJob(tenantId, workerId);
        if (!outcome) break;
        results.push(outcome);
      }
      return results;
    },

    async searchKnowledge(tenantId, input): Promise<KnowledgeSearchResult> {
      const query = parseKnowledgeSearchQuery(input, embeddingProvider.defaultMinScore);
      if (!isUuid(tenantId)) throw new Error('tenant_id inválido');

      let queryVector: number[];
      try {
        queryVector = await embeddingProvider.embed(query.query);
        if (!isFiniteEmbedding(queryVector, embeddingProvider.dimensions)) {
          return { status: 'unavailable', reasonCode: 'embedding_unavailable' };
        }
      } catch {
        return { status: 'unavailable', reasonCode: 'embedding_unavailable' };
      }

      let rawHits;
      try {
        rawHits = await vectorStore.query({
          tenantId,
          queryVector,
          topK: Math.min(30, query.topK * 3),
          minScore: query.minScore,
        });
      } catch {
        return { status: 'unavailable', reasonCode: 'vector_store_unavailable' };
      }

      const candidates = new Map<string, KnowledgeHit>();
      for (const raw of rawHits) {
        const metadata = parseChunkMetadata(raw.metadata);
        if (!metadata) continue;
        if (metadata.tenantId !== tenantId) continue;
        if (metadata.model !== embeddingProvider.id) continue;
        if (raw.id !== knowledgeVectorId(tenantId, metadata.documentId, metadata.revision, metadata.position)) continue;
        if (!Number.isFinite(raw.score) || raw.score < query.minScore) continue;
        const key = raw.id;
        const existing = candidates.get(key);
        if (existing && existing.score >= raw.score) continue;
        candidates.set(key, {
          documentId: metadata.documentId,
          revision: metadata.revision,
          position: metadata.position,
          title: metadata.title,
          content: metadata.content,
          score: raw.score,
          model: metadata.model,
        });
      }
      if (candidates.size === 0) return { status: 'not_found' };

      const candidateList = [...candidates.values()];
      const documentIds = [...new Set(candidateList.map((hit) => hit.documentId))];

      let validDocuments;
      try {
        validDocuments = await db.withTenant(tenantId, (client) =>
          listKnowledgeDocumentsForValidationRepository(client, tenantId, documentIds),
        );
      } catch {
        return { status: 'unavailable', reasonCode: 'document_validation_unavailable' };
      }

      // Treat vector metadata as untrusted. Only publish text reproduced from the
      // current relational source under the tenant's RLS, once per document.
      const chunks = new Map<string, ReturnType<typeof chunkKnowledgeDocument>>();
      const hits = candidateList
        .flatMap((hit) => {
          const document = validDocuments.get(hit.documentId);
          if (!document?.active || document.index_status !== 'ready' ||
              document.indexed_revision !== document.content_revision ||
              document.content_revision !== hit.revision || document.title !== hit.title) return [];
          let parts = chunks.get(document.id);
          if (!parts) {
            parts = chunkKnowledgeDocument(document);
            chunks.set(document.id, parts);
          }
          const part = parts[hit.position];
          if (!part || part.text !== hit.content) return [];
          return [{ ...hit, title: document.title, content: part.text }];
        })
        .sort((left, right) => right.score - left.score || left.documentId.localeCompare(right.documentId) || left.position - right.position)
        .slice(0, query.topK);

      if (hits.length === 0) return { status: 'not_found' };
      return { status: 'found', hits };
    },
  };
}
