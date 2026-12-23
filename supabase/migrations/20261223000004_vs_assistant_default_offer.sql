-- BL-VS S0 - Referencia opcional al servicio recomendado por defecto del negocio.
-- Solo guarda la referencia opaca del catálogo; nombre, precio y condiciones se resuelven en runtime.

alter table app.assistants
  add column default_offer_ref text check (
    default_offer_ref is null or length(btrim(default_offer_ref)) between 1 and 200
  );

grant update (default_offer_ref) on app.assistants to gradia_runtime;
