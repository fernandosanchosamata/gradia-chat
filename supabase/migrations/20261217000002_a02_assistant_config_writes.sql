-- A02 - Escritura acotada de configuración del asistente (BL-A02)
--
-- M01 dejó app.assistants en solo lectura para gradia_runtime. La configuración
-- administrativa de BL-A02 actualiza únicamente las columnas editables y los
-- contadores internos de revisión/activación de la fila del tenant actual.
-- No se conceden UPDATE sobre id, tenant_id ni created_at; RLS sigue filtrando
-- por app.tenant_id y no se añaden columnas para System Prompt ni secretos.

create policy assistants_runtime_update on app.assistants
for update to gradia_runtime
using (tenant_id = app.current_tenant_id())
with check (tenant_id = app.current_tenant_id());

grant update (
  name,
  language,
  business_name,
  business_description,
  business_activity,
  business_goal,
  tone,
  formality,
  response_length,
  use_emojis,
  custom_instructions,
  enabled,
  config_revision,
  activation_epoch,
  can_query_catalog,
  can_query_knowledge,
  can_record_preferences,
  can_recommend,
  allow_price_information,
  allow_authorized_discount,
  allow_known_availability,
  handoff_on_purchase_intent,
  handoff_on_unauthorized_discount,
  handoff_on_unknown_information
) on app.assistants to gradia_runtime;
