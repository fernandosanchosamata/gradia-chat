-- BL-VS D - Observabilidad de costo real separada del límite presupuestario.

create table app.llm_cost_events (
  id uuid primary key default gen_random_uuid(),
  budget_key text not null check (length(btrim(budget_key)) between 1 and 100),
  kind text not null check (kind in ('chat', 'embedding')),
  stage text not null check (length(btrim(stage)) between 1 and 60),
  reported_cost_usd numeric(16, 8),
  input_tokens integer check (input_tokens is null or input_tokens >= 0),
  output_tokens integer check (output_tokens is null or output_tokens >= 0),
  created_at timestamptz not null default now()
);

create index llm_cost_events_key_created_idx
  on app.llm_cost_events (budget_key, created_at desc);

revoke all on app.llm_cost_events from public;
grant select, insert on app.llm_cost_events to gradia_runtime;
grant select, insert, delete on app.llm_cost_events to gradia_provisioner;

do $revoke_api_roles$
declare
  api_role text;
begin
  foreach api_role in array array['anon', 'authenticated', 'service_role'] loop
    if exists (select 1 from pg_roles where rolname = api_role) then
      execute format('revoke all on app.llm_cost_events from %I', api_role);
    end if;
  end loop;
end
$revoke_api_roles$;
