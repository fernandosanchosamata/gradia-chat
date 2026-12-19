-- M05 - Eventos de canal y trabajos durables para recepción/salida Zernio (BL-A08)
--
-- Mantiene app.messages como fuente oficial de mensajes y extiende app.jobs
-- para process_turn y send_message. No crea un broker paralelo.

alter table app.jobs drop constraint if exists jobs_kind_check;
alter table app.jobs
  add constraint jobs_kind_check check (kind in ('index_document', 'process_turn', 'send_message'));

alter table app.jobs
  add column conversation_id uuid,
  add column turn_id uuid,
  add column message_id uuid;

alter table app.jobs
  add constraint jobs_conversation_fk foreign key (tenant_id, conversation_id)
    references app.conversations (tenant_id, id) on delete restrict,
  add constraint jobs_turn_fk foreign key (tenant_id, conversation_id, turn_id)
    references app.turns (tenant_id, conversation_id, id) on delete restrict,
  add constraint jobs_message_fk foreign key (tenant_id, conversation_id, message_id)
    references app.messages (tenant_id, conversation_id, id) on delete restrict,
  add constraint jobs_a08_reference_check check (
    (
      kind = 'index_document'
      and conversation_id is null and turn_id is null and message_id is null
    )
    or (
      kind = 'process_turn'
      and document_id is null and document_revision is null
      and conversation_id is not null and turn_id is not null and message_id is null
    )
    or (
      kind = 'send_message'
      and document_id is null and document_revision is null
      and conversation_id is not null and turn_id is null and message_id is not null
    )
  );

grant insert (conversation_id, turn_id, message_id) on app.jobs to gradia_runtime;

create table app.channel_events (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references app.tenants (id) on delete restrict,
  connection_id uuid not null,
  event_key text not null check (length(btrim(event_key)) between 1 and 300),
  event_type text not null check (length(btrim(event_type)) between 1 and 100),
  provider_occurred_at timestamptz,
  received_at timestamptz not null default now(),
  message_id uuid references app.messages (id) on delete restrict,
  status text not null check (status in ('applied', 'ignored', 'rejected')),
  error_code text,
  created_at timestamptz not null default now(),
  constraint channel_events_tenant_id_unique unique (tenant_id, id),
  constraint channel_events_connection_event_unique unique (tenant_id, connection_id, event_key),
  constraint channel_events_connection_fk foreign key (tenant_id, connection_id)
    references app.channel_connections (tenant_id, id) on delete restrict
);

create index channel_events_message_idx
  on app.channel_events (tenant_id, message_id)
  where message_id is not null;

alter table app.channel_events enable row level security;

create policy channel_events_runtime_select on app.channel_events
for select to gradia_runtime
using (tenant_id = app.current_tenant_id());

create policy channel_events_runtime_insert on app.channel_events
for insert to gradia_runtime
with check (tenant_id = app.current_tenant_id());

create policy channel_events_provisioner_all on app.channel_events
for all to gradia_provisioner using (true) with check (true);

revoke all on app.channel_events from public;

grant select on app.channel_events to gradia_runtime;
grant insert (
  tenant_id,
  connection_id,
  event_key,
  event_type,
  provider_occurred_at,
  received_at,
  message_id,
  status,
  error_code
) on app.channel_events to gradia_runtime;

grant select, insert, update, delete on app.channel_events to gradia_provisioner;

do $revoke_api_roles$
declare
  api_role text;
begin
  foreach api_role in array array['anon', 'authenticated', 'service_role'] loop
    if exists (select 1 from pg_roles where rolname = api_role) then
      execute format('revoke all on app.channel_events from %I', api_role);
    end if;
  end loop;
end
$revoke_api_roles$;

-- Resolución acotada de conexión Zernio por cuenta externa para el webhook.
-- No expone otras columnas y solo devuelve la conexión Zernio/WhatsApp que
-- coincida con la cuenta autenticada del evento.
create or replace function app.resolve_zernio_connection(p_account_id text)
returns table (
  tenant_id uuid,
  connection_id uuid,
  assistant_id uuid,
  external_connection_key text,
  status text,
  config_revision bigint
)
language sql
stable
security definer
set search_path = pg_catalog, app, pg_temp
as $$
  select c.tenant_id, c.id, c.assistant_id, c.external_connection_key, c.status, c.config_revision
    from app.channel_connections c
   where c.provider = 'zernio'
     and c.channel = 'whatsapp'
     and c.external_account_id = p_account_id
   order by c.created_at, c.id
   limit 1
$$;

revoke all on function app.resolve_zernio_connection(text) from public;
grant execute on function app.resolve_zernio_connection(text) to gradia_runtime;
