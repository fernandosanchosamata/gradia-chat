-- BL-VS A - Proyección comercial de variantes internas y política separada de objeción de precio.
-- Condiciones comerciales propias de cada variante y flag de política por asistente.
-- No crea entidades nuevas; reutiliza catálogo y configuración existentes.

alter table app.catalog_variants
  add column commercial_conditions text not null default ''
    check (char_length(commercial_conditions) <= 2000);

alter table app.assistants
  add column price_objection_alternative boolean not null default false;

grant update (price_objection_alternative) on app.assistants to gradia_runtime;
