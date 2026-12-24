-- BL-VS C - Ciclo de vida de conversaciones por contacto.
-- Archivar conserva la identidad del contacto y permite una nueva conversación activa.

alter table app.conversations
  add column archived_at timestamptz,
  add column archived_by uuid;

alter table app.conversations
  drop constraint conversations_tenant_connection_contact_unique;

create unique index conversations_active_contact_unique
  on app.conversations (tenant_id, connection_id, contact_id)
  where archived_at is null;

create index conversations_tenant_archived_idx
  on app.conversations (tenant_id, archived_at, last_activity_at desc);

grant update (archived_at, archived_by) on app.conversations to gradia_runtime;
