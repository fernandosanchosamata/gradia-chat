import type pg from 'pg';

export interface IndexDocumentJob {
  id: string;
  tenantId: string;
  documentId: string;
  documentRevision: string;
  status: 'pending' | 'running' | 'done' | 'failed' | 'cancelled' | 'needs_reconciliation';
  attemptCount: number;
  fence: string;
  claimedBy: string | null;
  leaseUntil: string | null;
}

interface JobRow {
  id: string;
  tenant_id: string;
  document_id: string;
  document_revision: string;
  status: IndexDocumentJob['status'];
  attempt_count: number;
  fence: string;
  claimed_by: string | null;
  lease_until: Date | string | null;
}

const JOB_COLUMNS = `id, tenant_id, document_id, document_revision, status,
  attempt_count, fence, claimed_by, lease_until`;

function mapJob(row: JobRow): IndexDocumentJob {
  return {
    id: row.id,
    tenantId: row.tenant_id,
    documentId: row.document_id,
    documentRevision: String(row.document_revision),
    status: row.status,
    attemptCount: row.attempt_count,
    fence: String(row.fence),
    claimedBy: row.claimed_by,
    leaseUntil:
      row.lease_until === null
        ? null
        : row.lease_until instanceof Date
          ? row.lease_until.toISOString()
          : new Date(row.lease_until).toISOString(),
  };
}

export async function enqueueIndexDocumentJobRepository(
  client: pg.PoolClient,
  tenantId: string,
  documentId: string,
  revision: string,
): Promise<void> {
  await client.query(
    `insert into app.jobs (
       tenant_id, kind, dedupe_key, document_id, document_revision, status
     ) values ($1::uuid, 'index_document', $2, $3::uuid, $4::bigint, 'pending')
     on conflict (tenant_id, dedupe_key) do nothing`,
    [tenantId, `index_document:${documentId}:${revision}`, documentId, revision],
  );
}

export async function enqueueProcessTurnJobRepository(
  client: pg.PoolClient,
  tenantId: string,
  conversationId: string,
  turnId: string,
): Promise<string> {
  const result = await client.query<{id: string}>(
    `insert into app.jobs (
       tenant_id, kind, dedupe_key, conversation_id, turn_id, status
     ) values ($1::uuid, 'process_turn', $2, $3::uuid, $4::uuid, 'pending')
     on conflict (tenant_id, dedupe_key) do nothing returning id`,
    [tenantId, `process_turn:${turnId}`, conversationId, turnId],
  );
  const id = result.rows[0]?.id;
  if (!id) throw new Error('missing_process_turn_job');
  return id;
}

export async function enqueueSendMessageJobRepository(
  client: pg.PoolClient,
  tenantId: string,
  conversationId: string,
  messageId: string,
): Promise<void> {
  await client.query(
    `insert into app.jobs (
       tenant_id, kind, dedupe_key, conversation_id, message_id, status
     ) values ($1::uuid, 'send_message', $2, $3::uuid, $4::uuid, 'pending')
     on conflict (tenant_id, dedupe_key) do nothing`,
    [tenantId, `send_message:${messageId}`, conversationId, messageId],
  );
}

export async function claimNextIndexDocumentJobRepository(
  client: pg.PoolClient,
  tenantId: string,
  workerId: string,
  leaseSeconds = 60,
): Promise<IndexDocumentJob | null> {
  const result = await client.query<JobRow>(
    `with next_job as (
       select id
         from app.jobs
        where tenant_id = $1::uuid
          and kind = 'index_document'
          and status = 'pending'
          and available_at <= now()
        order by available_at, created_at, id
        for update skip locked
        limit 1
     )
     update app.jobs job
        set status = 'running',
            claimed_by = $2,
            lease_until = now() + ($3::int * interval '1 second'),
            attempt_count = job.attempt_count + 1,
            fence = job.fence + 1
       from next_job
      where job.tenant_id = $1::uuid and job.id = next_job.id
      returning job.id, job.tenant_id, job.document_id, job.document_revision,
                job.status, job.attempt_count, job.fence, job.claimed_by, job.lease_until`,
    [tenantId, workerId, leaseSeconds],
  );
  const row = result.rows[0];
  return row ? mapJob(row) : null;
}

export async function lockClaimedIndexDocumentJobRepository(
  client: pg.PoolClient,
  tenantId: string,
  jobId: string,
  workerId: string,
  fence: string,
): Promise<IndexDocumentJob | null> {
  const result = await client.query<JobRow>(
    `select ${JOB_COLUMNS}
       from app.jobs
      where tenant_id = $1::uuid
        and id = $2::uuid
        and kind = 'index_document'
        and status = 'running'
        and claimed_by = $3
        and fence = $4::bigint
      for update`,
    [tenantId, jobId, workerId, fence],
  );
  const row = result.rows[0];
  return row ? mapJob(row) : null;
}

export async function finishIndexDocumentJobRepository(
  client: pg.PoolClient,
  tenantId: string,
  jobId: string,
  status: 'done' | 'failed' | 'cancelled',
  errorCode: string | null,
): Promise<void> {
  await client.query(
    `update app.jobs
        set status = $3,
            lease_until = null,
            last_error_code = $4
      where tenant_id = $1::uuid and id = $2::uuid`,
    [tenantId, jobId, status, errorCode],
  );
}
