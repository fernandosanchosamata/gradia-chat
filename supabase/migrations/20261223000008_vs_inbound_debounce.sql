-- BL-VS B - Agrupación temporal de mensajes entrantes por turno.
-- Los mensajes originales se conservan en app.messages; esta tabla asocia
-- varios mensajes entrantes a un único turno conversacional.

create table app.turn_inbound_messages (
  tenant_id uuid not null references app.tenants (id) on delete restrict,
  conversation_id uuid not null,
  turn_id uuid not null,
  message_id uuid not null,
  seq bigint not null check (seq >= 1),
  created_at timestamptz not null default now(),
  constraint turn_inbound_messages_pkey primary key (tenant_id, turn_id, message_id),
  constraint turn_inbound_messages_message_unique unique (tenant_id, message_id),
  constraint turn_inbound_messages_conversation_fk foreign key (tenant_id, conversation_id)
    references app.conversations (tenant_id, id) on delete restrict,
  constraint turn_inbound_messages_turn_fk foreign key (tenant_id, conversation_id, turn_id)
    references app.turns (tenant_id, conversation_id, id) on delete restrict,
  constraint turn_inbound_messages_message_fk foreign key (tenant_id, conversation_id, message_id)
    references app.messages (tenant_id, conversation_id, id) on delete restrict
);

create index turn_inbound_messages_turn_idx
  on app.turn_inbound_messages (tenant_id, turn_id, seq);

alter table app.turn_inbound_messages enable row level security;
create policy turn_inbound_messages_runtime_select on app.turn_inbound_messages
for select to gradia_runtime using (tenant_id = app.current_tenant_id());
create policy turn_inbound_messages_runtime_insert on app.turn_inbound_messages
for insert to gradia_runtime with check (tenant_id = app.current_tenant_id());
create policy turn_inbound_messages_provisioner_all on app.turn_inbound_messages
for all to gradia_provisioner using (true) with check (true);

revoke all on app.turn_inbound_messages from public;
grant select, insert on app.turn_inbound_messages to gradia_runtime;
grant select, insert, update, delete on app.turn_inbound_messages to gradia_provisioner;

do $revoke_api_roles$
declare
  api_role text;
begin
  foreach api_role in array array['anon', 'authenticated', 'service_role'] loop
    if exists (select 1 from pg_roles where rolname = api_role) then
      execute format('revoke all on app.turn_inbound_messages from %I', api_role);
    end if;
  end loop;
end
$revoke_api_roles$;

alter table app.turns
  add column debounce_opened_at timestamptz,
  add column debounce_closed_at timestamptz;

grant update (debounce_opened_at, debounce_closed_at) on app.turns to gradia_runtime;

alter table app.assistants
  add column inbound_debounce_window_ms integer not null default 0
    check (inbound_debounce_window_ms between 0 and 60000),
  add column inbound_debounce_max_wait_ms integer not null default 0
    check (inbound_debounce_max_wait_ms between 0 and 120000);

grant update (inbound_debounce_window_ms, inbound_debounce_max_wait_ms)
  on app.assistants to gradia_runtime;
