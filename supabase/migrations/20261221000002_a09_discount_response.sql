-- D-P3: cotizar otra variante no autoriza descuentos sobre precios oficiales.
alter table app.assistants
  add column discount_response text not null default 'refuse'
  check (discount_response in ('refuse', 'offer_lowest_eligible'));

grant update (discount_response) on app.assistants to gradia_runtime;
