-- BL-VS S0 - Trazabilidad básica por turno para diagnóstico de canal real.
-- Una fila por turno; el contenido es un resumen estructurado de observabilidad,
-- sin secretos ni texto de conocimiento completo.

create table app.turn_traces (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references app.tenants (id) on delete restrict,
  conversation_id uuid not null,
  turn_id uuid not null,
  inbound_message_id uuid not null,
  data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint turn_traces_tenant_turn_unique unique (tenant_id, turn_id),
  constraint turn_traces_tenant_id_unique unique (tenant_id, id),
  constraint turn_traces_conversation_fk foreign key (tenant_id, conversation_id)
    references app.conversations (tenant_id, id) on delete restrict,
  constraint turn_traces_turn_fk foreign key (tenant_id, conversation_id, turn_id)
    references app.turns (tenant_id, conversation_id, id) on delete restrict,
  constraint turn_traces_inbound_fk foreign key (tenant_id, conversation_id, inbound_message_id)
    references app.messages (tenant_id, conversation_id, id) on delete restrict
);

create index turn_traces_tenant_conversation_created_idx
  on app.turn_traces (tenant_id, conversation_id, created_at desc);

create trigger turn_traces_set_updated_at
before update on app.turn_traces
for each row execute function app.set_updated_at();

alter table app.turn_traces enable row level security;

create policy turn_traces_runtime_select on app.turn_traces
for select to gradia_runtime using (tenant_id = app.current_tenant_id());
create policy turn_traces_runtime_insert on app.turn_traces
for insert to gradia_runtime with check (tenant_id = app.current_tenant_id());
create policy turn_traces_runtime_update on app.turn_traces
for update to gradia_runtime
using (tenant_id = app.current_tenant_id()) with check (tenant_id = app.current_tenant_id());
create policy turn_traces_provisioner_all on app.turn_traces
for all to gradia_provisioner using (true) with check (true);

revoke all on app.turn_traces from public;
grant select on app.turn_traces to gradia_runtime;
grant insert (tenant_id, conversation_id, turn_id, inbound_message_id, data)
  on app.turn_traces to gradia_runtime;
grant update (data) on app.turn_traces to gradia_runtime;
grant select, insert, update, delete on app.turn_traces to gradia_provisioner;

do $revoke_api_roles$
declare
  api_role text;
begin
  foreach api_role in array array['anon', 'authenticated', 'service_role'] loop
    if exists (select 1 from pg_roles where rolname = api_role) then
      execute format('revoke all on app.turn_traces from %I', api_role);
    end if;
  end loop;
end
$revoke_api_roles$;
