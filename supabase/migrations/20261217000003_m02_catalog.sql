-- M02 - Catálogo comercial relacional básico (BL-A03)
--
-- Productos/servicios y variantes por tenant, sin JSONB de atributos,
-- plantillas, inventario, pedidos ni carrito. `gradia_runtime` solo lee el
-- catálogo de su tenant; la carga/administración inicial usa el provisioner.

create table app.catalog_items (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references app.tenants (id) on delete restrict,
  kind text not null check (kind in ('product', 'service')),
  name text not null check (length(btrim(name)) between 1 and 200),
  description text not null default '' check (char_length(description) <= 2000),
  price_amount numeric(14, 4) check (price_amount is null or price_amount >= 0),
  currency char(3) not null check (currency ~ '^[A-Z]{3}$'),
  commercial_conditions text not null default '' check (char_length(commercial_conditions) <= 2000),
  active boolean not null default false,
  visibility text not null default 'internal' check (visibility in ('public', 'internal')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint catalog_items_tenant_id_unique unique (tenant_id, id)
);

create table app.catalog_variants (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references app.tenants (id) on delete restrict,
  item_id uuid not null,
  name text not null check (length(btrim(name)) between 1 and 200),
  public_label text check (public_label is null or length(btrim(public_label)) between 1 and 200),
  description text not null default '' check (char_length(description) <= 2000),
  price_amount numeric(14, 4) check (price_amount is null or price_amount >= 0),
  active boolean not null default false,
  visibility text not null default 'internal' check (visibility in ('public', 'internal')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint catalog_variants_tenant_item_id_unique unique (tenant_id, item_id, id),
  constraint catalog_variants_item_fk foreign key (tenant_id, item_id)
    references app.catalog_items (tenant_id, id) on delete restrict
);

create index catalog_items_tenant_active_kind_idx
  on app.catalog_items (tenant_id, active, kind);

create index catalog_variants_tenant_item_active_idx
  on app.catalog_variants (tenant_id, item_id, active);

create trigger catalog_items_set_updated_at
before update on app.catalog_items
for each row execute function app.set_updated_at();

create trigger catalog_variants_set_updated_at
before update on app.catalog_variants
for each row execute function app.set_updated_at();

alter table app.catalog_items enable row level security;
alter table app.catalog_variants enable row level security;

create policy catalog_items_runtime_select on app.catalog_items
for select to gradia_runtime
using (tenant_id = app.current_tenant_id());

create policy catalog_variants_runtime_select on app.catalog_variants
for select to gradia_runtime
using (tenant_id = app.current_tenant_id());

create policy catalog_items_provisioner_all on app.catalog_items
for all to gradia_provisioner using (true) with check (true);

create policy catalog_variants_provisioner_all on app.catalog_variants
for all to gradia_provisioner using (true) with check (true);

revoke all on app.catalog_items, app.catalog_variants from public;

grant select on app.catalog_items, app.catalog_variants to gradia_runtime;

grant select, insert, update, delete
  on app.catalog_items, app.catalog_variants
  to gradia_provisioner;

do $revoke_api_roles$
declare
  api_role text;
begin
  foreach api_role in array array['anon', 'authenticated', 'service_role'] loop
    if exists (select 1 from pg_roles where rolname = api_role) then
      execute format('revoke all on app.catalog_items, app.catalog_variants from %I', api_role);
    end if;
  end loop;
end
$revoke_api_roles$;
