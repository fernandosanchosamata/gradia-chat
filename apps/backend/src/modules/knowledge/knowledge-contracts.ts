import { z } from 'zod';
import { AppError } from '../../infrastructure/errors.js';

export const KNOWLEDGE_EMBEDDING_MODEL = 'deterministic-local-v1';
export const KNOWLEDGE_EMBEDDING_DIMENSIONS = 1536;
export const KNOWLEDGE_VECTOR_SCHEMA = 'app_vectors';
export const D05_VECTOR_INDEX = 'knowledge_te3small_v1';
export const KNOWLEDGE_VECTOR_INDEX = 'knowledge_chunks';
export const KNOWLEDGE_VECTOR_NAMESPACE = 'knowledge';
export const KNOWLEDGE_VECTOR_METRIC = 'cosine';
export const KNOWLEDGE_DEFAULT_TOP_K = 5;
export const KNOWLEDGE_DEFAULT_MIN_SCORE = 0.12;

export type KnowledgeIndexStatus = 'pending' | 'indexing' | 'ready' | 'failed' | 'inactive';

export interface KnowledgeDocument {
  id: string;
  tenantId: string;
  title: string;
  content: string;
  active: boolean;
  contentRevision: string;
  indexedRevision: string | null;
  indexStatus: KnowledgeIndexStatus;
  indexedAt: string | null;
  indexErrorCode: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface KnowledgeDocumentInput {
  title: string;
  content: string;
  active: boolean;
}

export interface KnowledgeSearchQuery {
  query: string;
  topK: number;
  minScore: number;
}

export interface KnowledgeHit {
  documentId: string;
  revision: string;
  position: number;
  title: string;
  content: string;
  score: number;
  model: string;
}

export type KnowledgeUnavailableReason =
  | 'embedding_unavailable'
  | 'vector_store_unavailable'
  | 'document_validation_unavailable';

export type KnowledgeSearchResult =
  | { status: 'found'; hits: KnowledgeHit[] }
  | { status: 'not_found' }
  | { status: 'unavailable'; reasonCode: KnowledgeUnavailableReason };

export type KnowledgeIndexJobOutcome =
  | { status: 'indexed'; jobId: string; documentId: string; revision: string; chunks: number }
  | {
      status: 'cancelled';
      jobId: string;
      documentId: string;
      revision: string;
      reasonCode: 'stale_revision' | 'document_inactive' | 'document_missing';
    }
  | { status: 'failed'; jobId: string; documentId: string; revision: string; reasonCode: string }
  | { status: 'lost_claim'; jobId: string; documentId: string; revision: string };

export const knowledgeDocumentInputSchema = z.strictObject({
  title: z.string().trim().min(1).max(200),
  content: z.string().trim().min(1).max(20000),
  active: z.boolean(),
});

export const knowledgeSearchQuerySchema = z.strictObject({
  query: z.string().trim().min(1).max(500),
  topK: z.number().int().min(1).max(10).optional(),
  minScore: z.number().min(-1).max(1).optional(),
});

export function parseKnowledgeDocumentInput(input: unknown): KnowledgeDocumentInput {
  const parsed = knowledgeDocumentInputSchema.safeParse(input);
  if (!parsed.success) {
    throw new AppError('invalid_request', 400, 'Documento de conocimiento inválido');
  }
  return parsed.data;
}

export function parseKnowledgeSearchQuery(input: unknown, defaultMinScore = KNOWLEDGE_DEFAULT_MIN_SCORE): KnowledgeSearchQuery {
  const parsed = knowledgeSearchQuerySchema.safeParse(input);
  if (!parsed.success) {
    throw new AppError('invalid_request', 400, 'Consulta de conocimiento inválida');
  }
  return {
    query: parsed.data.query,
    topK: parsed.data.topK ?? KNOWLEDGE_DEFAULT_TOP_K,
    minScore: parsed.data.minScore ?? defaultMinScore,
  };
}
