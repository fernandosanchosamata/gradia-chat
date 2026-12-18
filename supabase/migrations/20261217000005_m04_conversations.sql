-- M04 - Conversaciones, mensajes, turnos y esquema nativo de memoria (BL-A05)
--
-- La fuente oficial de comunicación es app.messages: solo inbound received y
-- outbound accepted forman historial efectivo. La Working Memory sigue siendo
-- nativa de Mastra en app_mastra, aprovisionada con PostgresStore; este módulo
-- no crea tablas de memoria propias.

create schema if not exists app_mastra;
revoke all on schema app_mastra from public;
grant usage on schema app_mastra to gradia_runtime, gradia_provisioner;

alter default privileges in schema app_mastra revoke all on tables from public;
alter default privileges in schema app_mastra revoke all on functions from public;
alter default privileges in schema app_mastra revoke all on sequences from public;

create table app.contacts (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references app.tenants (id) on delete restrict,
  connection_id uuid not null,
  external_contact_key text not null
    check (length(btrim(external_contact_key)) between 1 and 200),
  phone_e164 text check (phone_e164 is null or phone_e164 ~ '^\+[1-9][0-9]{6,14}$'),
  display_name text check (display_name is null or length(btrim(display_name)) between 1 and 200),
  first_interaction_at timestamptz not null default now(),
  last_interaction_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint contacts_tenant_connection_external_unique unique (tenant_id, connection_id, external_contact_key),
  constraint contacts_tenant_id_unique unique (tenant_id, id),
  constraint contacts_tenant_connection_id_unique unique (tenant_id, connection_id, id),
  constraint contacts_connection_fk foreign key (tenant_id, connection_id)
    references app.channel_connections (tenant_id, id) on delete restrict
);

create table app.conversations (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references app.tenants (id) on delete restrict,
  connection_id uuid not null,
  contact_id uuid not null,
  assistant_id uuid not null,
  mastra_thread_id text not null,
  mastra_resource_id text not null,
  next_message_seq bigint not null default 1 check (next_message_seq >= 1),
  last_inbound_at timestamptz,
  last_activity_at timestamptz not null default now(),
  mode text not null default 'automatic' check (mode in ('automatic', 'manual')),
  followup_status text not null default 'open' check (followup_status in ('open', 'pending', 'closed')),
  attention_epoch bigint not null default 0 check (attention_epoch >= 0),
  protected_suspension boolean not null default false,
  processing_fence bigint not null default 0 check (processing_fence >= 0),
  processing_lease_until timestamptz,
  active_turn_id uuid,
  memory_projection_seq bigint not null default 0 check (memory_projection_seq >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint conversations_tenant_connection_contact_unique unique (tenant_id, connection_id, contact_id),
  constraint conversations_tenant_id_unique unique (tenant_id, id),
  constraint conversations_tenant_id_connection_unique unique (tenant_id, id, connection_id),
  constraint conversations_thread_unique unique (mastra_thread_id),
  constraint conversations_contact_fk foreign key (tenant_id, connection_id, contact_id)
    references app.contacts (tenant_id, connection_id, id) on delete restrict,
  constraint conversations_assistant_fk foreign key (tenant_id, assistant_id)
    references app.assistants (tenant_id, id) on delete restrict
);

create table app.messages (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references app.tenants (id) on delete restrict,
  conversation_id uuid not null,
  connection_id uuid not null,
  seq bigint not null check (seq >= 1),
  direction text not null check (direction in ('inbound', 'outbound')),
  origin text not null check (origin in ('customer', 'assistant', 'operator', 'system')),
  kind text not null default 'text' check (kind in ('text')),
  body text,
  operator_user_id uuid references auth.users (id) on delete restrict,
  provider_message_id text,
  source_turn_id uuid,
  send_key text,
  delivery_status text not null
    check (delivery_status in ('received', 'pending', 'sending', 'accepted', 'failed', 'uncertain', 'cancelled')),
  provider_occurred_at timestamptz,
  accepted_at timestamptz,
  send_started_at timestamptz,
  send_attempts integer not null default 0 check (send_attempts >= 0),
  send_error_code text,
  expected_attention_epoch bigint,
  expected_activation_epoch bigint,
  expected_connection_revision bigint,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint messages_tenant_conversation_seq_unique unique (tenant_id, conversation_id, seq),
  constraint messages_tenant_conversation_id_unique unique (tenant_id, conversation_id, id),
  constraint messages_conversation_fk foreign key (tenant_id, conversation_id, connection_id)
    references app.conversations (tenant_id, id, connection_id) on delete restrict,
  constraint messages_text_body_check check (body is not null and length(btrim(body)) between 1 and 4000),
  constraint messages_direction_origin_status_check check (
    (direction = 'inbound' and origin = 'customer' and delivery_status = 'received')
    or (
      direction = 'outbound'
      and origin in ('assistant', 'operator', 'system')
      and delivery_status in ('pending', 'sending', 'accepted', 'failed', 'uncertain', 'cancelled')
    )
  ),
  constraint messages_operator_check check (origin <> 'operator' or operator_user_id is not null),
  constraint messages_assistant_turn_check check (origin <> 'assistant' or source_turn_id is not null)
);

create unique index messages_provider_message_unique
  on app.messages (tenant_id, connection_id, provider_message_id)
  where provider_message_id is not null;

create unique index messages_send_key_unique
  on app.messages (tenant_id, send_key)
  where send_key is not null;

create table app.turns (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references app.tenants (id) on delete restrict,
  conversation_id uuid not null,
  inbound_message_id uuid not null,
  status text not null default 'pending'
    check (status in ('pending', 'running', 'awaiting_dispatch', 'completed', 'skipped', 'failed', 'needs_reconciliation')),
  attempt_count integer not null default 0 check (attempt_count >= 0),
  fence bigint not null default 0 check (fence >= 0),
  started_at timestamptz,
  finished_at timestamptz,
  error_code text,
  config_revision bigint,
  attention_epoch bigint,
  activation_epoch bigint,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint turns_tenant_inbound_unique unique (tenant_id, inbound_message_id),
  constraint turns_tenant_id_unique unique (tenant_id, id),
  constraint turns_tenant_conversation_id_unique unique (tenant_id, conversation_id, id),
  constraint turns_conversation_fk foreign key (tenant_id, conversation_id)
    references app.conversations (tenant_id, id) on delete restrict,
  constraint turns_inbound_message_fk foreign key (tenant_id, conversation_id, inbound_message_id)
    references app.messages (tenant_id, conversation_id, id) on delete restrict
);

alter table app.messages
  add constraint messages_source_turn_fk foreign key (tenant_id, conversation_id, source_turn_id)
  references app.turns (tenant_id, conversation_id, id) on delete restrict;

alter table app.conversations
  add constraint conversations_active_turn_fk foreign key (tenant_id, id, active_turn_id)
  references app.turns (tenant_id, conversation_id, id) on delete restrict;

create index conversations_tenant_activity_idx
  on app.conversations (tenant_id, last_activity_at desc, id);

create index turns_tenant_conversation_status_idx
  on app.turns (tenant_id, conversation_id, status);

create trigger contacts_set_updated_at
before update on app.contacts
for each row execute function app.set_updated_at();

create trigger conversations_set_updated_at
before update on app.conversations
for each row execute function app.set_updated_at();

create trigger messages_set_updated_at
before update on app.messages
for each row execute function app.set_updated_at();

create trigger turns_set_updated_at
before update on app.turns
for each row execute function app.set_updated_at();

alter table app.contacts enable row level security;
alter table app.conversations enable row level security;
alter table app.messages enable row level security;
alter table app.turns enable row level security;

create policy contacts_runtime_select on app.contacts
for select to gradia_runtime using (tenant_id = app.current_tenant_id());
create policy contacts_runtime_insert on app.contacts
for insert to gradia_runtime with check (tenant_id = app.current_tenant_id());
create policy contacts_runtime_update on app.contacts
for update to gradia_runtime
using (tenant_id = app.current_tenant_id()) with check (tenant_id = app.current_tenant_id());

create policy conversations_runtime_select on app.conversations
for select to gradia_runtime using (tenant_id = app.current_tenant_id());
create policy conversations_runtime_insert on app.conversations
for insert to gradia_runtime with check (tenant_id = app.current_tenant_id());
create policy conversations_runtime_update on app.conversations
for update to gradia_runtime
using (tenant_id = app.current_tenant_id()) with check (tenant_id = app.current_tenant_id());

create policy messages_runtime_select on app.messages
for select to gradia_runtime using (tenant_id = app.current_tenant_id());
create policy messages_runtime_insert on app.messages
for insert to gradia_runtime with check (tenant_id = app.current_tenant_id());
create policy messages_runtime_update on app.messages
for update to gradia_runtime
using (tenant_id = app.current_tenant_id()) with check (tenant_id = app.current_tenant_id());

create policy turns_runtime_select on app.turns
for select to gradia_runtime using (tenant_id = app.current_tenant_id());
create policy turns_runtime_insert on app.turns
for insert to gradia_runtime with check (tenant_id = app.current_tenant_id());
create policy turns_runtime_update on app.turns
for update to gradia_runtime
using (tenant_id = app.current_tenant_id()) with check (tenant_id = app.current_tenant_id());

create policy contacts_provisioner_all on app.contacts
for all to gradia_provisioner using (true) with check (true);
create policy conversations_provisioner_all on app.conversations
for all to gradia_provisioner using (true) with check (true);
create policy messages_provisioner_all on app.messages
for all to gradia_provisioner using (true) with check (true);
create policy turns_provisioner_all on app.turns
for all to gradia_provisioner using (true) with check (true);

revoke all on app.contacts, app.conversations, app.messages, app.turns from public;

grant select on app.contacts, app.conversations, app.messages, app.turns to gradia_runtime;

grant insert (
  tenant_id, connection_id, external_contact_key, phone_e164, display_name,
  first_interaction_at, last_interaction_at
) on app.contacts to gradia_runtime;
grant update (display_name, phone_e164, last_interaction_at) on app.contacts to gradia_runtime;

grant insert (
  tenant_id, connection_id, contact_id, assistant_id, mastra_thread_id,
  mastra_resource_id, next_message_seq, last_inbound_at, last_activity_at,
  attention_epoch, processing_fence, active_turn_id, memory_projection_seq
) on app.conversations to gradia_runtime;
grant update (
  next_message_seq, last_inbound_at, last_activity_at, attention_epoch,
  processing_fence, processing_lease_until, active_turn_id, memory_projection_seq
) on app.conversations to gradia_runtime;

grant insert (
  tenant_id, conversation_id, connection_id, seq, direction, origin, kind, body,
  operator_user_id, provider_message_id, source_turn_id, send_key, delivery_status,
  provider_occurred_at, accepted_at, send_started_at, send_attempts, send_error_code,
  expected_attention_epoch, expected_activation_epoch, expected_connection_revision
) on app.messages to gradia_runtime;
grant update (
  delivery_status, provider_message_id, accepted_at, send_started_at,
  send_attempts, send_error_code
) on app.messages to gradia_runtime;

grant insert (
  tenant_id, conversation_id, inbound_message_id, status, config_revision,
  attention_epoch, activation_epoch
) on app.turns to gradia_runtime;
grant update (
  status, attempt_count, fence, started_at, finished_at, error_code,
  config_revision, attention_epoch, activation_epoch
) on app.turns to gradia_runtime;

grant select, insert, update, delete
  on app.contacts, app.conversations, app.messages, app.turns
  to gradia_provisioner;

do $revoke_api_roles$
declare
  api_role text;
begin
  foreach api_role in array array['anon', 'authenticated', 'service_role'] loop
    if exists (select 1 from pg_roles where rolname = api_role) then
      execute format('revoke all on app.contacts, app.conversations, app.messages, app.turns from %I', api_role);
      execute format('revoke all on schema app_mastra from %I', api_role);
    end if;
  end loop;
end
$revoke_api_roles$;
