-- BL-A08. The assistant is unique per tenant. Its row is the serialization
-- point shared with the Send Gate, even for writers outside the backend.
alter table app.assistants
  add column dispatch_revision bigint not null default 0 check (dispatch_revision >= 0);

-- Leave pre-migration candidates without a snapshot: fail closed at dispatch.
alter table app.turns
  add column expected_dispatch_revision bigint check (expected_dispatch_revision >= 0);

create function app.capture_dispatch_revision()
returns trigger
language plpgsql
security invoker
set search_path = pg_catalog, pg_temp
as $$
begin
  select dispatch_revision into strict new.expected_dispatch_revision
    from app.assistants where tenant_id = new.tenant_id;
  return new;
end;
$$;
revoke all on function app.capture_dispatch_revision() from public;

-- Capture on every claim, including recovery. No runtime grant to set the snapshot.
create trigger turns_capture_dispatch_revision
before update of attempt_count on app.turns
for each row when (new.status = 'running' and new.attempt_count > old.attempt_count)
execute function app.capture_dispatch_revision();

create function app.bump_dispatch_revision()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  previous_tenant uuid;
  current_tenant uuid;
begin
  if tg_table_name = 'tenants' then
    current_tenant := new.id;
  else
    if tg_op <> 'INSERT' then previous_tenant := old.tenant_id; end if;
    if tg_op <> 'DELETE' then current_tenant := new.tenant_id; end if;
  end if;

  -- Cover both sides of a tenant move. One increment per affected source row.
  update app.assistants
     set dispatch_revision = dispatch_revision + 1
   where tenant_id in (previous_tenant, current_tenant);
  return null;
end;
$$;
revoke all on function app.bump_dispatch_revision() from public;

create trigger tenants_dispatch_revision
after update of status on app.tenants
for each row when (new.status is distinct from old.status)
execute function app.bump_dispatch_revision();

create trigger connections_dispatch_revision
after insert or update or delete on app.channel_connections
for each row execute function app.bump_dispatch_revision();

create trigger items_dispatch_revision
after insert or update or delete on app.catalog_items
for each row execute function app.bump_dispatch_revision();

create trigger variants_dispatch_revision
after insert or update or delete on app.catalog_variants
for each row execute function app.bump_dispatch_revision();

create trigger documents_dispatch_revision
after insert or update or delete on app.knowledge_documents
for each row execute function app.bump_dispatch_revision();
