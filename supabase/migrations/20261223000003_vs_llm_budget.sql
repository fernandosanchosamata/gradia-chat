-- BL-VS S0 - Control global de presupuesto LLM/embeddings para entorno controlado.
-- Contador no sensible por clave de presupuesto; sin acceso de roles Data API.

create table app.llm_budget_usage (
  budget_key text primary key check (length(btrim(budget_key)) between 1 and 100),
  reserved_usd numeric(14, 6) not null default 0 check (reserved_usd >= 0),
  spent_usd numeric(14, 6) not null default 0 check (spent_usd >= 0),
  updated_at timestamptz not null default now()
);

create trigger llm_budget_usage_set_updated_at
before update on app.llm_budget_usage
for each row execute function app.set_updated_at();

revoke all on app.llm_budget_usage from public;
grant select, insert, update on app.llm_budget_usage to gradia_runtime;
grant select, insert, update, delete on app.llm_budget_usage to gradia_provisioner;

do $revoke_api_roles$
declare
  api_role text;
begin
  foreach api_role in array array['anon', 'authenticated', 'service_role'] loop
    if exists (select 1 from pg_roles where rolname = api_role) then
      execute format('revoke all on app.llm_budget_usage from %I', api_role);
    end if;
  end loop;
end
$revoke_api_roles$;
