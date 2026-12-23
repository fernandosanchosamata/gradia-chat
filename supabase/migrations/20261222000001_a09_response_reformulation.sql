-- A09 Fase 1 - recuperación de respuesta por turno
-- Una única reformulación durable por turno lógico, bajo fence y lease vigentes.

alter table app.turns
  add column response_reformulation_used boolean not null default false;

grant update (response_reformulation_used) on app.turns to gradia_runtime;
