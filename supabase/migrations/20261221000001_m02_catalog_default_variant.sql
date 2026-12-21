-- BL-A09 D-P2-1. La preferencia no concede visibilidad ni activa ofertas.
alter table app.catalog_variants
  add column is_default boolean not null default false;

create unique index catalog_variants_one_default_per_item
  on app.catalog_variants (tenant_id, item_id)
  where is_default;
