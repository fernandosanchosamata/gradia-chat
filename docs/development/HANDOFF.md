# Handoff de desarrollo — gradIA chat

- **Actualizado:** 2026-12-17
- **Agente / sesión:** OpenCode — aceptación de BL-A01/D-01, implementación de BL-A02 y actualización de staging
- **Etapa / BL actual:** BL-A02 — Configuración persistente del asistente
- **Rama y último commit relevante:** `main` · `bd662fa` (`feat(deploy): incorpora staging sintético de A01 en Supabase, Cloud Run y Pages`) y commit de BL-A02 que contiene este handoff; push a `origin/main` ejecutado al cierre
- **Estado del working tree:** limpio tras el commit de BL-A02; artefactos locales (`.env*`, `.tmp`, `node_modules`, `dist`) ignorados por Git
- **Estado del trabajo:** BL-A01 `Aceptado` por el responsable; D-01 aprobada como M2; BL-A02 `Pendiente de validación` (implementación local, pruebas y backend desplegado/verificado en staging; revisión y efectos con A05/A06/A08 pendientes); BL-A03 no iniciado

## Objetivo de la sesión

Registrar la aprobación del responsable de BL-A01 y de D-01 (M2), implementar BL-A02 en local con datos sintéticos —servicio persistente de configuración de seis secciones, activación global con épocas/revisión, constructor de instrucciones y políticas estructuradas protegidas, sin UI— y desplegar la actualización de backend en staging con verificación remota. Mantener las fronteras de módulos, no construir memoria paralela ni funcionalidades futuras y no crear recursos adicionales.

## Completado y estado verificable

- **Decisiones del responsable (2026-12-17):** BL-A01 pasa a `Aceptado` con evidencia local y de staging; D-01 se aprueba como **M2 (contexto efectivo explícito + Working Memory nativa)** y se registra en `docs/decisions/D-01-historial-efectivo-m2.md`. La coordinación concurrente de Working Memory sigue pendiente antes de A05/A08; VAL-04 no se declara cerrado.
- **Migración A02:** `supabase/migrations/20261217000002_a02_assistant_config_writes.sql` añade política RLS de `UPDATE` para `gradia_runtime` sobre `app.assistants` filtrada por `app.current_tenant_id()` y `GRANT UPDATE` por columnas (sin `id`, `tenant_id` ni `created_at`; sin columnas para System Prompt, contratos internos ni secretos). Aplicada en local mediante `npm run migrate:local` y en staging remoto con `GRADIA_ENV_FILE=.env.staging.local npm run migrate:local`; ledger remoto contiene M01 y A02.
- **Módulo `assistant-config`:**
  - `assistant-schema.ts`: validación Zod estricta de seis secciones (`identity`, `business`, `communication`, `customInstructions`, `capabilities`, `policies`) y de la activación (`{ enabled }`). Normaliza espacios/CRLF, aplica límites, rechaza campos desconocidos/protegidos (`systemPrompt`, `enabled`, `id`, `tenantId`, revisiones, etc.) y devuelve errores 400 saneados.
  - `assistant-instructions.ts`: reglas base protegidas versionadas en código (`a02.v1`), perfil de negocio y texto libre como bloques separados con autoridad limitada, snapshot de capacidades/políticas con `defaultDecision: 'deny'`, controles no deshabilitables (solicitud humana expresa y seguridad crítica) y helpers `isCapabilityAllowed`/`isPolicyAllowed`. Las instrucciones libres no modifican capacidades ni políticas.
  - `assistant-repository.ts`: lectura existente más `updateAssistantConfigRecord` (incremento atómico de `config_revision`) y `updateAssistantActivationRecord` (incrementa `activation_epoch` y `config_revision` solo cuando `enabled` cambia; idempotente con el mismo valor).
  - `crm-service.ts` y `http/crm/routes.ts`: `PUT /api/assistant` (seis secciones) y `PUT /api/assistant/activation` (`{ enabled }`), ambos con permiso `assistant.manage` (solo administrador del tenant); `GET /api/assistant` se mantiene. Un operador, superadministrador o admin de otro tenant no pueden modificar; un `tenantId` o `systemPrompt` en el cuerpo se rechaza y nunca se resuelve el tenant desde la petición. Sin UI ni formularios (etapa C).
- **Pruebas añadidas:** `apps/backend/src/tests/unit/assistant-config.test.ts` (validación, instrucciones protegidas, AI-05, dos perfiles independientes), ampliación de `http-contract.test.ts` (PUT/activación, roles, payloads inválidos, errores saneados) y `apps/backend/src/tests/integration/assistant-config.integration.test.ts` (persistencia y reinicio, default deny, activación/epoch, roles, aislamiento, concurrencia y RLS/grants directos del runtime). Estado local restaurado a la configuración sintética de semilla tras las pruebas.
- **Staging actualizado a backend A02 (2026-12-17, autorizado por el responsable):** imagen `us-east5-docker.pkg.dev/gradia-chat-staging/gradia-chat/backend:v2` publicada; Cloud Run `gradia-chat-backend` desplegada en revisión `gradia-chat-backend-00004-94r` sobre los mismos recursos (sin nuevos servicios ni costos). Verificación remota: health `200`; migración A02 en ledger y política `assistants_runtime_update` visible; `PUT /api/assistant` de `admin.alpha` actualizó configuración y `config_revision` 1→2, persistió al releer, mantuvo aislamiento de Beta y no expuso prompt protegido; operador y superadmin recibieron `403`; `systemPrompt` fue rechazado con `400`; activación `true` incrementó `activation_epoch` 0→1, repetición idempotente y desactivación 1→2; configuración original restaurada. El frontend Pages no cambió (sin UI A02; sigue mostrando la vista mínima de A01).
- **Documentación actualizada:** `docs/decisions/D-01-historial-efectivo-m2.md`; `docs/product/MVP_BACKLOG.md` (A01 `Aceptado`, A02 `Pendiente de validación`); `docs/validation/TECHNICAL_REVIEW.md` (VAL-02/03/04 y D-01/D-08); `AGENTS.md` §1 y `README.md`.

## Pendiente / bloqueos / riesgos

- **Aceptación de BL-A02:** no se declara `Aceptado`. Falta revisión del responsable y validar sus efectos al integrarse con BL-A05/A06/A08 (comportamiento de respuestas, tool deshabilitada, desactivación global y AI-05 con motor real). La UI de configuración corresponde a C02.
- **Staging:** backend actualizado a A02 con la migración aditiva y la imagen `v2`, sin nuevos recursos; el frontend Pages mantiene la UI mínima de A01. Cualquier cambio futuro en staging requiere nueva verificación y no crear recursos adicionales.
- **VAL-04 / D-01:** D-01 ya está aprobada (M2), pero la exclusión concurrente de Working Memory y la verificación con proveedor real de mensajes `assistant` consecutivos siguen pendientes antes de A05/A08. La validación local de WM con advisory lock es solo evidencia de viabilidad.
- **Git:** cambios de BL-A02 incluidos en el commit de entrega y push a `origin/main` ejecutado al cierre; sin cambios pendientes.
- **Dependencias y costos:** `npm audit` sigue en 0 vulnerabilidades tras añadir solo código/migración; recursos de staging existentes reutilizados sin nuevos costos en esta sesión.
- **Otros pendientes fuera de alcance:** VAL-01/02/03/05/06/07/08/09/10/11 permanecen `Pendiente` en sus puertas; no se ejecutaron Evals pagadas, E2E de navegador, carga, Zernio/WhatsApp real ni pruebas de retención/backup.
- **Laboratorio intacto:** `mastra-whatsapp-poc` sigue limpio en `main`, SHA `263c67f4fd58b88629ac939e9c2dc6e69c8f87de`.

## Pruebas y evidencia

Entorno: Node `v24.22.1`, npm `11.19.1`, PostgreSQL local `17.12`, Supabase local; sin llamadas pagadas.

- `npm run migrate:local` — aplicada `20261217000002_a02_assistant_config_writes.sql` en local y en staging remoto (`GRADIA_ENV_FILE=.env.staging.local`); ledger local/remoto con M01 y A02.
- `npm test` — 6 archivos, **32/32** pruebas unitarias/contrato aprobadas (incluye 9 nuevas de BL-A02 y contrato HTTP ampliado).
- `npm run typecheck` — backend y frontend aprobados.
- `npm run build` — backend y frontend aprobados.
- `npm run test:integration` — 3 archivos, **26/26** pruebas aprobadas: 9 de seguridad A01 + 11 de VAL-04 + 6 de integración A02, contra PostgreSQL/Supabase local real.
- `npm run test:val04` — 1 archivo, **11/11** aprobadas.
- `npm audit` — 0 vulnerabilidades.
- **Staging A02:** `docker build/push` de `backend:v2`, `gcloud run deploy` revisión `gradia-chat-backend-00004-94r`; health `200`; script de verificación remota con JWT real: configuración actualizada y restaurada, `config_revision` 1→2, persistencia, aislamiento Beta, `403` para operador/superadmin, `400` para `systemPrompt`, activación/epoch 0→1→2 idempotente; frontend `200`. Evidencia detallada en `docs/operations/STAGING_A01.md`.
- Evidencia: `apps/backend/src/tests/unit/assistant-config.test.ts`, `apps/backend/src/tests/contract/http-contract.test.ts`, `apps/backend/src/tests/integration/assistant-config.integration.test.ts`, `docs/decisions/D-01-historial-efectivo-m2.md`, `docs/validation/VAL-04_MEMORY_SPIKE.md`, `docs/operations/STAGING_A01.md`.
- Pruebas omitidas: Evals con LLM, E2E de navegador, carga/concurrencia multiproceso desplegada, Zernio/WhatsApp real, retención/borrado/backup-restore y UI de configuración C02.

## Siguiente acción concreta

Revisar el diff y la evidencia de BL-A02 (local y staging) y decidir si se acepta; después, decidir si se inicia BL-A03 (catálogo y consulta) o se espera a la integración de A02 con A05. No iniciar A03 ni provisionar recursos nuevos sin autorización explícita.

## Referencias y autorizaciones

- `docs/product/MVP_BACKLOG.md` BL-A01/A02; `docs/design/CONVERSATION_ENGINE_DESIGN.md` §7 y §10.2; `docs/design/DATA_MODEL.md` §5.3; `docs/design/PROJECT_STRUCTURE.md` módulo `assistant-config`; `docs/design/IMPLEMENTATION_PLAN.md` §§7, 12.
- `docs/decisions/D-01-historial-efectivo-m2.md`; `docs/validation/VAL-04_MEMORY_SPIKE.md`; `docs/validation/TECHNICAL_REVIEW.md`; `docs/operations/STAGING_A01.md`.
- **Autorización vigente de esta sesión:** el responsable aprobó BL-A01 y D-01 (M2), autorizó proceder con BL-A02 en local con datos sintéticos y autorizó crear el commit, hacer push y subir la actualización a staging. No se autorizaron Evals pagadas, datos reales, contratación de servicios nuevos ni modificación de `mastra-whatsapp-poc`.
- **Puerta siguiente:** revisión/aceptación de BL-A02 y decisión sobre el siguiente BL.
