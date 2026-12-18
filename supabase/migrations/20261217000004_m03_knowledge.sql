-- M03 - Conocimiento textual, trabajos de indexación y provisión PgVector (BL-A04)
--
-- Crea los documentos de conocimiento (fuente oficial), una cola lógica mínima
-- para index_document y el esquema dedicado app_vectors donde el provisioner
-- inicializa el índice nativo de PgVector. El runtime solo lee/escribe sus
-- documentos por tenant y encola/procesa trabajos de su tenant; la tabla nativa
-- de PgVector se provisiona con la API soportada de @mastra/pg y se relee con
-- filtro de tenant + revalidación en app.knowledge_documents.

create extension if not exists vector with schema extensions;
grant usage on schema extensions to gradia_runtime, gradia_provisioner;

create schema if not exists app_vectors;

revoke all on schema app_vectors from public;
grant usage on schema app_vectors to gradia_runtime, gradia_provisioner;

alter default privileges in schema app_vectors revoke all on tables from public;
alter default privileges in schema app_vectors revoke all on functions from public;
alter default privileges in schema app_vectors revoke all on sequences from public;

create table app.knowledge_documents (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references app.tenants (id) on delete restrict,
  title text not null check (length(btrim(title)) between 1 and 200),
  content text not null check (length(btrim(content)) between 1 and 20000),
  active boolean not null default false,
  content_revision bigint not null default 1 check (content_revision > 0),
  indexed_revision bigint check (indexed_revision is null or indexed_revision > 0),
  index_status text not null default 'inactive'
    check (index_status in ('pending', 'indexing', 'ready', 'failed', 'inactive')),
  indexed_at timestamptz,
  index_error_code text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint knowledge_documents_tenant_id_unique unique (tenant_id, id),
  constraint knowledge_documents_ready_revision_check check (
    index_status <> 'ready'
    or (indexed_revision is not null and indexed_revision = content_revision)
  )
);

create index knowledge_documents_tenant_active_status_idx
  on app.knowledge_documents (tenant_id, active, index_status);

create table app.jobs (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references app.tenants (id) on delete restrict,
  kind text not null check (kind in ('index_document')),
  dedupe_key text not null check (length(btrim(dedupe_key)) between 1 and 300),
  document_id uuid,
  document_revision bigint check (document_revision is null or document_revision > 0),
  status text not null default 'pending'
    check (status in ('pending', 'running', 'done', 'failed', 'cancelled', 'needs_reconciliation')),
  available_at timestamptz not null default now(),
  attempt_count integer not null default 0 check (attempt_count >= 0),
  lease_until timestamptz,
  claimed_by text,
  fence bigint not null default 0 check (fence >= 0),
  last_error_code text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint jobs_tenant_dedupe_unique unique (tenant_id, dedupe_key),
  constraint jobs_tenant_id_unique unique (tenant_id, id),
  constraint jobs_index_document_reference_check check (
    kind <> 'index_document' or (document_id is not null and document_revision is not null)
  ),
  constraint jobs_document_fk foreign key (tenant_id, document_id)
    references app.knowledge_documents (tenant_id, id) on delete restrict
);

create index jobs_status_available_idx on app.jobs (status, available_at, id);
create index jobs_status_lease_idx on app.jobs (status, lease_until);

create trigger knowledge_documents_set_updated_at
before update on app.knowledge_documents
for each row execute function app.set_updated_at();

create trigger jobs_set_updated_at
before update on app.jobs
for each row execute function app.set_updated_at();

alter table app.knowledge_documents enable row level security;
alter table app.jobs enable row level security;

create policy knowledge_documents_runtime_select on app.knowledge_documents
for select to gradia_runtime
using (tenant_id = app.current_tenant_id());

create policy knowledge_documents_runtime_insert on app.knowledge_documents
for insert to gradia_runtime
with check (tenant_id = app.current_tenant_id());

create policy knowledge_documents_runtime_update on app.knowledge_documents
for update to gradia_runtime
using (tenant_id = app.current_tenant_id())
with check (tenant_id = app.current_tenant_id());

create policy knowledge_documents_provisioner_all on app.knowledge_documents
for all to gradia_provisioner using (true) with check (true);

create policy jobs_runtime_select on app.jobs
for select to gradia_runtime
using (tenant_id = app.current_tenant_id());

create policy jobs_runtime_insert on app.jobs
for insert to gradia_runtime
with check (tenant_id = app.current_tenant_id());

create policy jobs_runtime_update on app.jobs
for update to gradia_runtime
using (tenant_id = app.current_tenant_id())
with check (tenant_id = app.current_tenant_id());

create policy jobs_provisioner_all on app.jobs
for all to gradia_provisioner using (true) with check (true);

revoke all on app.knowledge_documents, app.jobs from public;

grant select on app.knowledge_documents, app.jobs to gradia_runtime;

grant insert (
  tenant_id,
  title,
  content,
  active,
  content_revision,
  indexed_revision,
  index_status,
  indexed_at,
  index_error_code
) on app.knowledge_documents to gradia_runtime;

grant update (
  title,
  content,
  active,
  content_revision,
  indexed_revision,
  index_status,
  indexed_at,
  index_error_code
) on app.knowledge_documents to gradia_runtime;

grant insert (
  tenant_id,
  kind,
  dedupe_key,
  document_id,
  document_revision,
  status,
  available_at,
  attempt_count,
  lease_until,
  claimed_by,
  fence,
  last_error_code
) on app.jobs to gradia_runtime;

grant update (
  status,
  available_at,
  attempt_count,
  lease_until,
  claimed_by,
  fence,
  last_error_code
) on app.jobs to gradia_runtime;

grant select, insert, update, delete on app.knowledge_documents, app.jobs
  to gradia_provisioner;

do $revoke_api_roles$
declare
  api_role text;
begin
  foreach api_role in array array['anon', 'authenticated', 'service_role'] loop
    if exists (select 1 from pg_roles where rolname = api_role) then
      execute format('revoke all on app.knowledge_documents, app.jobs from %I', api_role);
      execute format('revoke all on schema app_vectors from %I', api_role);
    end if;
  end loop;
end
$revoke_api_roles$;
