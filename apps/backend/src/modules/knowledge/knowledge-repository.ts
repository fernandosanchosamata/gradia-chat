import type pg from 'pg';
import type {
  KnowledgeDocument,
  KnowledgeDocumentInput,
  KnowledgeIndexStatus,
} from './knowledge-contracts.js';

interface KnowledgeDocumentRow {
  id: string;
  tenant_id: string;
  title: string;
  content: string;
  active: boolean;
  content_revision: string;
  indexed_revision: string | null;
  index_status: KnowledgeIndexStatus;
  indexed_at: Date | string | null;
  index_error_code: string | null;
  created_at: Date | string;
  updated_at: Date | string;
}

const DOCUMENT_COLUMNS = `id, tenant_id, title, content, active, content_revision,
  indexed_revision, index_status, indexed_at, index_error_code, created_at, updated_at`;

function toIso(value: Date | string): string {
  return value instanceof Date ? value.toISOString() : new Date(value).toISOString();
}

function toIsoOrNull(value: Date | string | null): string | null {
  return value === null ? null : toIso(value);
}

function mapDocument(row: KnowledgeDocumentRow): KnowledgeDocument {
  return {
    id: row.id,
    tenantId: row.tenant_id,
    title: row.title,
    content: row.content,
    active: row.active,
    contentRevision: String(row.content_revision),
    indexedRevision: row.indexed_revision === null ? null : String(row.indexed_revision),
    indexStatus: row.index_status,
    indexedAt: toIsoOrNull(row.indexed_at),
    indexErrorCode: row.index_error_code,
    createdAt: toIso(row.created_at),
    updatedAt: toIso(row.updated_at),
  };
}

export async function getKnowledgeDocumentRepository(
  client: pg.PoolClient,
  tenantId: string,
  documentId: string,
): Promise<KnowledgeDocument | null> {
  const result = await client.query<KnowledgeDocumentRow>(
    `select ${DOCUMENT_COLUMNS}
       from app.knowledge_documents
      where tenant_id = $1::uuid and id = $2::uuid`,
    [tenantId, documentId],
  );
  const row = result.rows[0];
  return row ? mapDocument(row) : null;
}

export async function lockKnowledgeDocumentRepository(
  client: pg.PoolClient,
  tenantId: string,
  documentId: string,
): Promise<KnowledgeDocument | null> {
  const result = await client.query<KnowledgeDocumentRow>(
    `select ${DOCUMENT_COLUMNS}
       from app.knowledge_documents
      where tenant_id = $1::uuid and id = $2::uuid
      for update`,
    [tenantId, documentId],
  );
  const row = result.rows[0];
  return row ? mapDocument(row) : null;
}

export async function insertKnowledgeDocumentRepository(
  client: pg.PoolClient,
  tenantId: string,
  input: KnowledgeDocumentInput,
): Promise<KnowledgeDocument> {
  const result = await client.query<KnowledgeDocumentRow>(
    `insert into app.knowledge_documents (
       tenant_id, title, content, active, content_revision, indexed_revision,
       index_status, indexed_at, index_error_code
     ) values ($1::uuid, $2, $3, $4, 1, null, $5, null, null)
     returning ${DOCUMENT_COLUMNS}`,
    [tenantId, input.title, input.content, input.active, input.active ? 'pending' : 'inactive'],
  );
  const row = result.rows[0];
  if (!row) throw new Error('No se pudo crear el documento de conocimiento');
  return mapDocument(row);
}

export async function updateKnowledgeDocumentRepository(
  client: pg.PoolClient,
  tenantId: string,
  documentId: string,
  input: KnowledgeDocumentInput,
  revision: number,
): Promise<KnowledgeDocument | null> {
  const result = await client.query<KnowledgeDocumentRow>(
    `update app.knowledge_documents
        set title = $3,
            content = $4,
            active = $5,
            content_revision = $6,
            indexed_revision = null,
            index_status = $7,
            indexed_at = null,
            index_error_code = null
      where tenant_id = $1::uuid and id = $2::uuid
      returning ${DOCUMENT_COLUMNS}`,
    [
      tenantId,
      documentId,
      input.title,
      input.content,
      input.active,
      revision,
      input.active ? 'pending' : 'inactive',
    ],
  );
  const row = result.rows[0];
  return row ? mapDocument(row) : null;
}

export async function markKnowledgeDocumentIndexingRepository(
  client: pg.PoolClient,
  tenantId: string,
  documentId: string,
  revision: string,
): Promise<void> {
  await client.query(
    `update app.knowledge_documents
        set index_status = 'indexing', index_error_code = null
      where tenant_id = $1::uuid
        and id = $2::uuid
        and active = true
        and content_revision = $3::bigint`,
    [tenantId, documentId, revision],
  );
}

export async function publishKnowledgeDocumentRevisionRepository(
  client: pg.PoolClient,
  tenantId: string,
  documentId: string,
  revision: string,
): Promise<boolean> {
  const result = await client.query(
    `update app.knowledge_documents
        set index_status = 'ready',
            indexed_revision = $3::bigint,
            indexed_at = now(),
            index_error_code = null
      where tenant_id = $1::uuid
        and id = $2::uuid
        and active = true
        and content_revision = $3::bigint`,
    [tenantId, documentId, revision],
  );
  return result.rowCount === 1;
}

export async function failKnowledgeDocumentIndexRepository(
  client: pg.PoolClient,
  tenantId: string,
  documentId: string,
  revision: string,
  errorCode: string,
): Promise<void> {
  await client.query(
    `update app.knowledge_documents
        set index_status = 'failed',
            indexed_revision = null,
            indexed_at = null,
            index_error_code = $4
      where tenant_id = $1::uuid
        and id = $2::uuid
        and active = true
        and content_revision = $3::bigint`,
    [tenantId, documentId, revision, errorCode],
  );
}

export interface KnowledgeDocumentValidationRow {
  id: string;
  title: string;
  content: string;
  content_revision: string;
  indexed_revision: string | null;
  index_status: KnowledgeIndexStatus;
  active: boolean;
}

export async function listKnowledgeDocumentsForValidationRepository(
  client: pg.PoolClient,
  tenantId: string,
  documentIds: readonly string[],
): Promise<Map<string, KnowledgeDocumentValidationRow>> {
  if (documentIds.length === 0) return new Map();
  const result = await client.query<KnowledgeDocumentValidationRow>(
    `select id, title, content, content_revision, indexed_revision, index_status, active
       from app.knowledge_documents
      where tenant_id = $1::uuid and id = any($2::uuid[])`,
    [tenantId, [...documentIds]],
  );
  return new Map(result.rows.map((row) => [row.id, row]));
}
