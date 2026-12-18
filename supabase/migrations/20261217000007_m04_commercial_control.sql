-- M04 - Control Plane comercial básico y durable (BL-A06)
--
-- commercial_state conserva la selección y preferencia comercial vigentes por
-- conversación (sin importes duplicados, pagos, reservas, carrito ni pedidos).
-- commercial_actions es el ledger durable e idempotente de acciones aplicadas,
-- bloqueadas o fallidas; no sustituye los registros de efectos externos.

create table app.commercial_state (
  tenant_id uuid not null references app.tenants (id) on delete restrict,
  conversation_id uuid not null,
  selected_item_id uuid,
  selected_variant_id uuid,
  preference_text text check (
    preference_text is null
    or (
      length(btrim(preference_text)) between 1 and 120
      and preference_text = btrim(preference_text)
    )
  ),
  state_revision bigint not null default 0 check (state_revision >= 0),
  updated_at timestamptz not null default now(),
  constraint commercial_state_pkey primary key (tenant_id, conversation_id),
  constraint commercial_state_conversation_fk foreign key (tenant_id, conversation_id)
    references app.conversations (tenant_id, id) on delete restrict,
  constraint commercial_state_item_fk foreign key (tenant_id, selected_item_id)
    references app.catalog_items (tenant_id, id) on delete restrict,
  constraint commercial_state_variant_fk
    foreign key (tenant_id, selected_item_id, selected_variant_id)
    references app.catalog_variants (tenant_id, item_id, id) on delete restrict,
  constraint commercial_state_variant_requires_item check (
    selected_variant_id is null or selected_item_id is not null
  )
);

create table app.commercial_actions (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references app.tenants (id) on delete restrict,
  conversation_id uuid not null,
  turn_id uuid not null,
  effect_key text not null check (effect_key ~ '^[0-9a-f]{64}$'),
  action_type text not null check (action_type in ('selection', 'preference')),
  status text not null check (status in ('applied', 'blocked', 'failed')),
  reason_code text check (
    reason_code is null or reason_code ~ '^[a-z][a-z0-9_]{1,63}$'
  ),
  result_state_revision bigint check (
    result_state_revision is null or result_state_revision >= 1
  ),
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint commercial_actions_tenant_effect_unique unique (tenant_id, effect_key),
  constraint commercial_actions_tenant_id_unique unique (tenant_id, id),
  constraint commercial_actions_conversation_fk foreign key (tenant_id, conversation_id)
    references app.conversations (tenant_id, id) on delete restrict,
  constraint commercial_actions_turn_fk foreign key (tenant_id, conversation_id, turn_id)
    references app.turns (tenant_id, conversation_id, id) on delete restrict,
  constraint commercial_actions_outcome_check check (
    (
      status = 'applied'
      and result_state_revision is not null
      and completed_at is not null
      and reason_code is null
    )
    or (
      status in ('blocked', 'failed')
      and result_state_revision is null
      and completed_at is not null
      and reason_code is not null
    )
  )
);

create index commercial_actions_tenant_conversation_created_idx
  on app.commercial_actions (tenant_id, conversation_id, created_at);

create trigger commercial_state_set_updated_at
before update on app.commercial_state
for each row execute function app.set_updated_at();

create trigger commercial_actions_set_updated_at
before update on app.commercial_actions
for each row execute function app.set_updated_at();

alter table app.commercial_state enable row level security;
alter table app.commercial_actions enable row level security;

create policy commercial_state_runtime_select on app.commercial_state
for select to gradia_runtime using (tenant_id = app.current_tenant_id());
create policy commercial_state_runtime_insert on app.commercial_state
for insert to gradia_runtime with check (tenant_id = app.current_tenant_id());
create policy commercial_state_runtime_update on app.commercial_state
for update to gradia_runtime
using (tenant_id = app.current_tenant_id()) with check (tenant_id = app.current_tenant_id());

create policy commercial_actions_runtime_select on app.commercial_actions
for select to gradia_runtime using (tenant_id = app.current_tenant_id());
create policy commercial_actions_runtime_insert on app.commercial_actions
for insert to gradia_runtime with check (tenant_id = app.current_tenant_id());
create policy commercial_actions_runtime_update on app.commercial_actions
for update to gradia_runtime
using (tenant_id = app.current_tenant_id()) with check (tenant_id = app.current_tenant_id());

create policy commercial_state_provisioner_all on app.commercial_state
for all to gradia_provisioner using (true) with check (true);
create policy commercial_actions_provisioner_all on app.commercial_actions
for all to gradia_provisioner using (true) with check (true);

revoke all on app.commercial_state, app.commercial_actions from public;

grant select on app.commercial_state, app.commercial_actions to gradia_runtime;

grant insert (
  tenant_id, conversation_id, selected_item_id, selected_variant_id,
  preference_text, state_revision
) on app.commercial_state to gradia_runtime;
grant update (
  selected_item_id, selected_variant_id, preference_text, state_revision
) on app.commercial_state to gradia_runtime;

grant insert (
  tenant_id, conversation_id, turn_id, effect_key, action_type, status,
  reason_code, result_state_revision, completed_at
) on app.commercial_actions to gradia_runtime;
grant update (
  status, reason_code, result_state_revision, completed_at
) on app.commercial_actions to gradia_runtime;

grant select, insert, update, delete
  on app.commercial_state, app.commercial_actions
  to gradia_provisioner;

do $revoke_api_roles$
declare
  api_role text;
begin
  foreach api_role in array array['anon', 'authenticated', 'service_role'] loop
    if exists (select 1 from pg_roles where rolname = api_role) then
      execute format(
        'revoke all on app.commercial_state, app.commercial_actions from %I',
        api_role
      );
    end if;
  end loop;
end
$revoke_api_roles$;
