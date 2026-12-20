import { isUuid } from '../../infrastructure/postgres/database.js';
import { PgVector } from '@mastra/pg';
import type { AppConfig } from '../../config/config.js';
import {
  KNOWLEDGE_EMBEDDING_DIMENSIONS,
  KNOWLEDGE_VECTOR_INDEX,
  D05_VECTOR_INDEX,
  KNOWLEDGE_VECTOR_METRIC,
  KNOWLEDGE_VECTOR_NAMESPACE,
  KNOWLEDGE_VECTOR_SCHEMA,
} from './knowledge-contracts.js';

function checkScope(tenantId: string, documentId: string, revision: string) {
  if (!isUuid(tenantId) || !isUuid(documentId) || typeof revision !== 'string' ||
      !/^[1-9][0-9]*$/.test(revision)) {
    throw new Error('vector_scope_invalid');
  }
}

export function knowledgeVectorId(tenantId: string, documentId: string, revision: string, position: number) {
  return `${tenantId}:${documentId}:${revision}:${position}`;
}

export interface KnowledgeVectorHit {
  id: string;
  score: number;
  metadata: Record<string, unknown>;
}

export interface EmbeddedKnowledgeChunk {
  position: number;
  text: string;
  embedding: number[];
}

export interface KnowledgeVectorStore {
  upsertDocumentChunks(input: {
    tenantId: string;
    documentId: string;
    revision: string;
    title: string;
    model: string;
    chunks: readonly EmbeddedKnowledgeChunk[];
  }): Promise<void>;
  query(input: {
    tenantId: string;
    queryVector: readonly number[];
    topK: number;
    minScore: number;
  }): Promise<KnowledgeVectorHit[]>;
  deleteDocument(input: { tenantId: string; documentId: string }): Promise<void>;
  deleteRevision(input: {
    tenantId: string;
    documentId: string;
    revision: string;
  }): Promise<void>;
  deleteOtherRevisions(input: {
    tenantId: string;
    documentId: string;
    revision: string;
  }): Promise<void>;
  disconnect(): Promise<void>;
}

export function createPgVectorKnowledgeStore(
  database: AppConfig['database'],
  indexName: typeof KNOWLEDGE_VECTOR_INDEX | typeof D05_VECTOR_INDEX = KNOWLEDGE_VECTOR_INDEX,
): KnowledgeVectorStore {
  const vector = new PgVector({
    id: 'gradia-knowledge-vectors',
    connectionString: database.connectionString,
    ssl: database.ssl,
    schemaName: KNOWLEDGE_VECTOR_SCHEMA,
    disableInit: true,
    pgPoolOptions: {
      max: 2,
      idleTimeoutMillis: 10_000,
      connectionTimeoutMillis: database.connectionTimeoutMs,
      application_name: 'gradia-knowledge-vectors',
    },
  });

  return {
    async upsertDocumentChunks(input): Promise<void> {
      checkScope(input.tenantId, input.documentId, input.revision);
      if (input.chunks.length === 0) return;
      const ids = input.chunks.map(
        (chunk) => knowledgeVectorId(input.tenantId, input.documentId, input.revision, chunk.position),
      );
      const metadata = input.chunks.map((chunk) => ({
        tenantId: input.tenantId,
        documentId: input.documentId,
        revision: input.revision,
        position: chunk.position,
        title: input.title,
        content: chunk.text,
        model: input.model,
        dimensions: KNOWLEDGE_EMBEDDING_DIMENSIONS,
      }));
      await vector.upsert({
        indexName,
        namespace: KNOWLEDGE_VECTOR_NAMESPACE,
        ids,
        vectors: input.chunks.map((chunk) => chunk.embedding),
        metadata,
      });
    },

    async query(input): Promise<KnowledgeVectorHit[]> {
      if (!isUuid(input.tenantId)) throw new Error('vector_scope_invalid');
      const results = await vector.query({
        indexName,
        namespace: KNOWLEDGE_VECTOR_NAMESPACE,
        queryVector: [...input.queryVector],
        topK: input.topK,
        filter: { tenantId: input.tenantId },
        includeVector: false,
        minScore: input.minScore,
      });
      return results.map((result) => ({
        id: String(result.id),
        score: Number(result.score ?? 0),
        metadata:
          result.metadata && typeof result.metadata === 'object'
            ? (result.metadata as Record<string, unknown>)
            : {},
      }));
    },

    async deleteDocument(input): Promise<void> {
      if (!isUuid(input.tenantId) || !isUuid(input.documentId)) throw new Error('vector_scope_invalid');
      await vector.deleteVectors({
        indexName,
        namespace: KNOWLEDGE_VECTOR_NAMESPACE,
        filter: { tenantId: input.tenantId, documentId: input.documentId },
      });
    },

    async deleteRevision(input): Promise<void> {
      checkScope(input.tenantId, input.documentId, input.revision);
      await vector.deleteVectors({
        indexName,
        namespace: KNOWLEDGE_VECTOR_NAMESPACE,
        filter: {
          tenantId: input.tenantId,
          documentId: input.documentId,
          revision: input.revision,
        },
      });
    },

    async deleteOtherRevisions(input): Promise<void> {
      checkScope(input.tenantId, input.documentId, input.revision);
      await vector.deleteVectors({
        indexName,
        namespace: KNOWLEDGE_VECTOR_NAMESPACE,
        filter: {
          tenantId: input.tenantId,
          documentId: input.documentId,
          revision: { $ne: input.revision },
        },
      });
    },

    async disconnect(): Promise<void> {
      await vector.disconnect();
    },
  };
}

export const KNOWLEDGE_VECTOR_PROVISIONING = {
  schemaName: KNOWLEDGE_VECTOR_SCHEMA,
  indexName: KNOWLEDGE_VECTOR_INDEX,
  dimensions: KNOWLEDGE_EMBEDDING_DIMENSIONS,
  metric: KNOWLEDGE_VECTOR_METRIC,
  metadataIndexes: ['tenantId', 'documentId', 'revision'],
} as const;
