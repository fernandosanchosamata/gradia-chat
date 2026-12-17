-- M01 - Fundamentos de identidad, negocio y acceso multitenant (BL-A01)
--
-- Crea el esquema lógico `app`, las entidades mínimas de identidad y configuración,
-- los roles de migración/provisioning/runtime, RLS por tenant y las funciones de
-- resolución acotadas. No crea objetos nativos de Mastra/PgVector (A04/A05) ni
-- tablas de conversaciones/mensajes (M04).
--
-- Contexto de tenant: el backend abre una transacción, ejecuta
--   select set_config('app.tenant_id', $1, true);
-- y realiza todas las consultas de dominio en esa misma conexión. Sin contexto,
-- las políticas RLS no devuelven filas. `gradia_runtime` no es propietario de los
-- objetos, no tiene BYPASSRLS y no puede ejecutar DDL.

create schema if not exists app;

revoke all on schema app from public;

do $roles$
begin
  if not exists (select 1 from pg_roles where rolname = 'gradia_migrator') then
    execute 'create role gradia_migrator nologin nosuperuser nocreatedb nocreaterole noreplication nobypassrls';
  end if;
  if not exists (select 1 from pg_roles where rolname = 'gradia_provisioner') then
    execute 'create role gradia_provisioner nologin nosuperuser nocreatedb nocreaterole noreplication nobypassrls';
  end if;
  if not exists (select 1 from pg_roles where rolname = 'gradia_runtime') then
    execute 'create role gradia_runtime login nosuperuser nocreatedb nocreaterole noreplication nobypassrls';
  end if;
end
$roles$;

-- Permite que el ejecutor de migraciones locales (postgres) use el rol de
-- provisioning al sembrar datos sintéticos. No se concede al runtime.
grant gradia_provisioner to postgres;

create table app.tenants (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(btrim(name)) between 1 and 200),
  status text not null default 'active' check (status in ('active', 'disabled')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table app.tenant_members (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references app.tenants (id) on delete restrict,
  user_id uuid not null references auth.users (id) on delete restrict,
  role text not null check (role in ('admin', 'operator')),
  status text not null default 'active' check (status in ('active', 'disabled')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint tenant_members_user_unique unique (user_id),
  constraint tenant_members_tenant_user_unique unique (tenant_id, user_id)
);

create table app.platform_admins (
  user_id uuid primary key references auth.users (id) on delete restrict,
  status text not null default 'active' check (status in ('active', 'disabled')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table app.assistants (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references app.tenants (id) on delete restrict,
  name text not null check (length(btrim(name)) between 1 and 200),
  language text not null default 'es' check (language in ('es', 'en')),
  business_name text,
  business_description text,
  business_activity text,
  business_goal text,
  tone text not null default 'cercano' check (tone in ('cercano', 'formal', 'neutral')),
  formality text not null default 'neutral' check (formality in ('informal', 'neutral', 'formal')),
  response_length text not null default 'breve' check (response_length in ('breve', 'media', 'detallada')),
  use_emojis boolean not null default false,
  custom_instructions text not null default '',
  enabled boolean not null default false,
  config_revision bigint not null default 1 check (config_revision > 0),
  activation_epoch bigint not null default 0 check (activation_epoch >= 0),
  can_query_catalog boolean not null default false,
  can_query_knowledge boolean not null default false,
  can_record_preferences boolean not null default false,
  can_recommend boolean not null default false,
  allow_price_information boolean not null default false,
  allow_authorized_discount boolean not null default false,
  allow_known_availability boolean not null default false,
  handoff_on_purchase_intent boolean not null default false,
  handoff_on_unauthorized_discount boolean not null default false,
  handoff_on_unknown_information boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint assistants_tenant_unique unique (tenant_id),
  constraint assistants_tenant_id_unique unique (tenant_id, id)
);

create table app.channel_connections (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references app.tenants (id) on delete restrict,
  assistant_id uuid not null,
  channel text not null check (channel = 'whatsapp'),
  provider text not null check (provider = 'zernio'),
  external_connection_key text not null check (length(btrim(external_connection_key)) > 0),
  external_account_id text,
  external_profile_id text,
  phone_e164 text check (phone_e164 is null or phone_e164 ~ '^\+[1-9][0-9]{6,14}$'),
  credential_ref text not null check (length(btrim(credential_ref)) > 0),
  status text not null default 'disabled' check (status in ('active', 'disabled', 'invalid')),
  config_revision bigint not null default 1 check (config_revision > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint channel_connections_tenant_unique unique (tenant_id),
  constraint channel_connections_tenant_id_unique unique (tenant_id, id),
  constraint channel_connections_provider_key_unique unique (provider, external_connection_key),
  constraint channel_connections_assistant_fk foreign key (tenant_id, assistant_id)
    references app.assistants (tenant_id, id) on delete restrict
);

create function app.set_updated_at()
returns trigger
language plpgsql
set search_path = pg_catalog, pg_temp
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create trigger tenants_set_updated_at
before update on app.tenants
for each row execute function app.set_updated_at();

create trigger tenant_members_set_updated_at
before update on app.tenant_members
for each row execute function app.set_updated_at();

create trigger platform_admins_set_updated_at
before update on app.platform_admins
for each row execute function app.set_updated_at();

create trigger assistants_set_updated_at
before update on app.assistants
for each row execute function app.set_updated_at();

create trigger channel_connections_set_updated_at
before update on app.channel_connections
for each row execute function app.set_updated_at();

-- Un usuario no puede ser miembro ordinario y platform_admin a la vez. El lock
-- por usuario serializa altas concurrentes en las dos tablas.
create function app.enforce_identity_scope_exclusivity()
returns trigger
language plpgsql
security definer
set search_path = app, pg_temp
as $$
begin
  perform pg_advisory_xact_lock(hashtextextended('app.identity_scope:' || new.user_id::text, 0));

  if tg_table_name = 'tenant_members' then
    if exists (select 1 from app.platform_admins pa where pa.user_id = new.user_id) then
      raise exception using errcode = '23514', message = 'identity_scope_conflict';
    end if;
  elsif tg_table_name = 'platform_admins' then
    if exists (select 1 from app.tenant_members tm where tm.user_id = new.user_id) then
      raise exception using errcode = '23514', message = 'identity_scope_conflict';
    end if;
  end if;

  return new;
end;
$$;

create trigger tenant_members_identity_scope_exclusive
before insert or update of user_id on app.tenant_members
for each row execute function app.enforce_identity_scope_exclusivity();

create trigger platform_admins_identity_scope_exclusive
before insert or update of user_id on app.platform_admins
for each row execute function app.enforce_identity_scope_exclusivity();

-- Contexto transaccional del tenant. Sin valor válido devuelve null y RLS deniega.
create function app.current_tenant_id()
returns uuid
language sql
stable
set search_path = pg_catalog, pg_temp
as $$
  select nullif(current_setting('app.tenant_id', true), '')::uuid;
$$;

-- Resolución acotada del actor autenticado. Evita dar al runtime lectura directa
-- de platform_admins y centraliza la comprobación de membresía/estado.
create function app.resolve_actor(p_user_id uuid)
returns table (
  user_id uuid,
  tenant_id uuid,
  member_role text,
  member_status text,
  tenant_status text,
  tenant_name text,
  is_platform_admin boolean,
  platform_admin_status text
)
language sql
stable
security definer
set search_path = app, pg_temp
as $$
  select
    p_user_id as user_id,
    tm.tenant_id,
    tm.role as member_role,
    tm.status as member_status,
    t.status as tenant_status,
    t.name as tenant_name,
    (pa.user_id is not null) as is_platform_admin,
    pa.status as platform_admin_status
  from (select 1) as singleton
  left join app.tenant_members tm on tm.user_id = p_user_id
  left join app.tenants t on t.id = tm.tenant_id
  left join app.platform_admins pa on pa.user_id = p_user_id;
$$;

-- Listado de plataforma estrictamente limitado a metadatos de negocio. La
-- función se autoprotege: solo un platform_admin activo obtiene filas.
create function app.list_platform_tenants(p_user_id uuid)
returns table (
  id uuid,
  name text,
  status text,
  created_at timestamptz
)
language plpgsql
stable
security definer
set search_path = app, pg_temp
as $$
begin
  if not exists (
    select 1
    from app.platform_admins pa
    where pa.user_id = p_user_id and pa.status = 'active'
  ) then
    return;
  end if;

  return query
    select t.id, t.name, t.status, t.created_at
    from app.tenants t
    order by t.name, t.id;
end;
$$;

alter table app.tenants enable row level security;
alter table app.tenant_members enable row level security;
alter table app.platform_admins enable row level security;
alter table app.assistants enable row level security;
alter table app.channel_connections enable row level security;

create policy tenants_runtime_select on app.tenants
for select to gradia_runtime
using (id = app.current_tenant_id());

create policy tenant_members_runtime_select on app.tenant_members
for select to gradia_runtime
using (tenant_id = app.current_tenant_id());

create policy assistants_runtime_select on app.assistants
for select to gradia_runtime
using (tenant_id = app.current_tenant_id());

create policy channel_connections_runtime_select on app.channel_connections
for select to gradia_runtime
using (tenant_id = app.current_tenant_id());

-- El provisioner solo se usa desde scripts controlados, nunca desde HTTP.
create policy tenants_provisioner_all on app.tenants
for all to gradia_provisioner using (true) with check (true);

create policy tenant_members_provisioner_all on app.tenant_members
for all to gradia_provisioner using (true) with check (true);

create policy platform_admins_provisioner_all on app.platform_admins
for all to gradia_provisioner using (true) with check (true);

create policy assistants_provisioner_all on app.assistants
for all to gradia_provisioner using (true) with check (true);

create policy channel_connections_provisioner_all on app.channel_connections
for all to gradia_provisioner using (true) with check (true);

grant usage on schema app to gradia_migrator, gradia_provisioner, gradia_runtime;
grant create on schema app to gradia_migrator;

grant select on app.tenants, app.tenant_members, app.assistants, app.channel_connections
  to gradia_runtime;

grant select, insert, update, delete
  on app.tenants, app.tenant_members, app.platform_admins, app.assistants, app.channel_connections
  to gradia_provisioner;

revoke all on function app.current_tenant_id() from public;
revoke all on function app.resolve_actor(uuid) from public;
revoke all on function app.list_platform_tenants(uuid) from public;

grant execute on function app.current_tenant_id() to gradia_runtime, gradia_provisioner;
grant execute on function app.resolve_actor(uuid) to gradia_runtime, gradia_provisioner;
grant execute on function app.list_platform_tenants(uuid) to gradia_runtime;

do $revoke_api_roles$
declare
  api_role text;
begin
  foreach api_role in array array['anon', 'authenticated', 'service_role'] loop
    if exists (select 1 from pg_roles where rolname = api_role) then
      execute format('revoke all on schema app from %I', api_role);
      execute format('revoke all on all tables in schema app from %I', api_role);
      execute format('revoke all on all functions in schema app from %I', api_role);
    end if;
  end loop;
end
$revoke_api_roles$;

alter default privileges in schema app revoke all on tables from public;
alter default privileges in schema app revoke all on functions from public;
alter default privileges in schema app revoke all on sequences from public;

comment on schema app is 'Dominio propio de gradIA chat; no expuesto a la Data API';
comment on table app.tenant_members is 'UQ(user_id): un usuario ordinario pertenece a un único tenant';
comment on table app.platform_admins is 'Rol de plataforma sin tenant ni acceso automático a datos privados';
comment on table app.channel_connections is 'Una conexión por tenant en el MVP; credential_ref nunca contiene el secreto';
