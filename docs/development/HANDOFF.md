# Handoff de desarrollo — gradIA chat

- **Actualizado:** 2026-12-17
- **Agente / sesión:** OpenCode — implementación local de BL-A05 (Conversation Engine con Mastra y modelos deterministas locales)
- **Etapa / BL actual:** BL-A05 — Conversation Engine con Mastra
- **Rama y último commit relevante:** `main` · `e931d96` (`feat(a04): añade conocimiento textual e indexación PgVector`); los cambios de BL-A05 no tienen commit ni push
- **Estado del working tree:** no limpio; cambios modificados y sin trackear de BL-A05 y documentación; sin commit ni push
- **Estado del trabajo:** BL-A01 `Aceptado`; D-01 aprobada como M2 e implementada localmente; BL-A02/A03/A04 `Pendiente de validación` (backends desplegados en staging A04; efectos con A05/A06/A08 pendientes); BL-A05 `Pendiente de validación` (implementación local y pruebas con modelos deterministas; staging, proveedor LLM real y revisión pendientes); BL-A06 no iniciado

## Objetivo de la sesión

Implementar BL-A05 en local sin APIs pagadas: motor conversacional sobre Mastra (Agent + Structured Output + Memory/PostgresStore), historial efectivo explícito M2, Working Memory nativa con Zod, persistencia de contactos/conversaciones/mensajes/turnos, integración con configuración A02, catálogo A03 y conocimiento A04, guardas de salida y pruebas deterministas de continuidad, correcciones, referencias, ambigüedad, fallos, aislamiento y candidatos bloqueados. No implementar A06 (Control Plane/ledger), A07 (bandeja) ni A08 (Zernio/Send Gate).

## Completado y estado verificable

- **Migración M04 aplicada en local:** `supabase/migrations/20261217000005_m04_conversations.sql` y `20261217000006_m04_conversation_grants_fix.sql` crean `app.contacts`, `app.conversations`, `app.messages`, `app.turns`, constraints compuestas por tenant, claves circulares de turno/mensaje, RLS y grants acotados para `gradia_runtime`/`gradia_provisioner`, y el esquema `app_mastra` para la memoria nativa. Aplicadas solo en local; staging sigue en A04 (imagen `v4`).
- **Provisión de memoria nativa:** `scripts/check/provision-mastra-memory.ts` (`npm run provision:memory`) inicializa `PostgresStore` de `@mastra/pg` en `app_mastra`, concede DML a runtime/provisioner y revoca roles Data API. Ejecutado en local. `@mastra/memory@1.44.0` pasó a `dependencies` del backend (misma versión fijada) para el runtime de producción; `npm audit` en 0 y Docker build local verificado.
- **Módulo `conversations`:** `conversation-repository.ts` y `conversation-service.ts` resuelven conexión/asistente del tenant, crean contacto/conversación con `threadId = tenant:<t>:conversation:<id>` y `resourceId = tenant:<t>:contact:<id>`, deduplican inbound por `provider_message_id`, asignan secuencia local, persisten mensaje `received` y turno `pending`, y proyectan historial efectivo solo con inbound `received` y outbound `accepted` (operadores humanos con etiqueta `[Operador humano]`).
- **Módulo `conversation-engine`:**
  - `engine.ts`: `processTurn(tenantId, turnId)` reclama turno con fence/lease, comprueba asistente activo, modo, suspensión y epoch; carga configuración vigente A02 y Working Memory nativa; ejecuta Semantic Agent (Mastra `Agent` + `structuredOutput` Zod estricto) y Commercial Agent (Mastra `Agent` con `Memory` en M2: historial explícito, `lastMessages:false`, `readOnly:true`); valida referencias contra catálogo, facts contra evidencia del mensaje, política de capacidades/precios/descuentos, conocimiento y guardas; actualiza WM bajo advisory lock con relectura y Zod; persiste respuesta pendiente (`awaiting_dispatch`) sin marcarla como enviada.
  - `semantic-schema.ts` y `working-memory.ts`: contrato semántico genérico (sin enums Senses) y WM estricta con `needSummary`, `preferences`, `relevantDetails`, `currentItemRef`, `recentOfferRefs`; correcciones `replace` conservan otros hechos y `remove` elimina solo el hecho indicado.
  - `output-guard.ts`: bloquea importes no autorizados o sin evidencia, descuentos porcentuales no autorizados, exposición de instrucciones/IDs internos, confirmaciones de acciones no ejecutadas y respuestas vacías/largas.
  - `deterministic-models.ts`: modelos Mastra deterministas locales (`MastraLanguageModelV2Mock`) para semantic/commercial, sin red ni costo; etiquetados explícitamente como sustitutos de pruebas, no calidad LLM real.
- **Pruebas añadidas:** `apps/backend/src/tests/unit/conversation-engine.test.ts` (WM, guardas, schema semántico) y `apps/backend/src/tests/integration/conversation-engine.integration.test.ts` (7 pruebas: multiturno con referencia “el segundo”, dos intenciones, agradecimiento y reinicio con nueva instancia de pool/Memory; corrección de preferencia conservando otro hecho; ambigüedad sin opciones; candidatos maliciosos bloqueados; capacidad deshabilitada/ausencia de evidencia/knowledge unavailable; asistente desactivado e historial efectivo que excluye pendientes; aislamiento de dos negocios con el mismo identificador externo).
- **Documentación actualizada:** `docs/decisions/D-01-historial-efectivo-m2.md` (nota de implementación), `docs/product/MVP_BACKLOG.md`, `docs/validation/TECHNICAL_REVIEW.md`, `AGENTS.md` §1 y `README.md`.

## Pendiente / bloqueos / riesgos

- **Aceptación de BL-A05:** no se declara `Aceptado`. Falta revisión del responsable, ejecución con un proveedor LLM real autorizado y Evals/E2E de calidad; las pruebas locales usan modelos deterministas y no acreditan calidad conversacional real. La integración del Control Plane/ledger y efectos comerciales corresponde a A06; bandeja a A07; Send Gate/Zernio a A08.
- **Concurrencia y fencing:** WM se actualiza bajo advisory lock + relectura en una instancia local; falta probar dos procesos desplegados, worker vencido/lease y fencing completo antes de A08. La coordinación de WM queda documentada como pendiente en D-01.
- **Staging:** sigue en backend A04 (imagen `v4`, M01–M03, catálogo y conocimiento). M04, provisión de memoria nativa, seed/engine A05 y nueva imagen no se aplicaron en remoto; requiere autorización para commit/push y actualización de staging.
- **Git:** cambios de BL-A05 sin commit ni push; falta autorización expresa para versionar/publicar.
- **Limitación PgVector/Mastra nativos:** las tablas nativas de `app_vectors` y `app_mastra` no tienen RLS propia porque los pools de las librerías no propagan `app.tenant_id`; se protegen con filtro de tenant + revalidación relacional y roles Data API sin acceso. Revisar aislamiento nativo antes de producción (V-03/MD-V02).
- **D-05 real:** proveedor/modelo/dimensión de embeddings reales y calibración semántica siguen pendientes antes de A09/piloto; A05 usa embeddings deterministas locales para conocimiento.
- **Otros pendientes:** A02/A03/A04 siguen pendientes de validar efectos con A05/A06/A08; D-01 M2 tiene pendiente la prueba multi-proceso/fencing; VAL-01/02/03/05/06/07/08/09/10/11 permanecen `Pendiente` en sus puertas; no se ejecutaron Evals pagadas, E2E de navegador, carga, Zernio/WhatsApp real ni backup/restore.
- **Laboratorio intacto:** `mastra-whatsapp-poc` no fue modificado por esta sesión; working tree limpio en `main`, HEAD actual `bc8d65ab20a0e8dddc98168567e050f87639f1af`.

## Pruebas y evidencia

Entorno: Node `v24.22.1`, npm `11.19.1`, PostgreSQL local `17.12`, Supabase local, pgvector `0.8.2`; modelos semántico/comercial deterministas (`MastraLanguageModelV2Mock`) sin red; costo de APIs: 0.

- `npm run migrate:local` — aplicadas M04 y corrección de grants en local; ledger local con M01/A02/M02/M03/M04/A05-fix.
- `npm run provision:memory` — Mastra PostgresStore provisionado en `app_mastra`.
- `npm test` — 9 archivos, **48/48** pruebas unitarias/contrato aprobadas.
- `npx tsc -p apps/backend/tsconfig.json --noEmit` y frontend — correctos.
- `npm run build` — backend y frontend aprobados.
- `npm run test:integration` — 6 archivos, **45/45** pruebas aprobadas: A01 9 + VAL-04 11 + A02 6 + A03 5 + A04 7 + A05 7.
- `npm run test:val04` — **11/11** aprobadas.
- `npm audit` — 0 vulnerabilidades.
- `docker build -f apps/backend/Dockerfile -t gradia-chat-backend:a05-check .` — build local de producción con `@mastra/memory` incluido aprobado.
- Evidencia: `apps/backend/src/modules/conversations/`, `apps/backend/src/modules/conversation-engine/`, `apps/backend/src/tests/unit/conversation-engine.test.ts`, `apps/backend/src/tests/integration/conversation-engine.integration.test.ts`, `supabase/migrations/20261217000005_m04_conversations.sql`, `20261217000006_m04_conversation_grants_fix.sql`, `scripts/check/provision-mastra-memory.ts`.
- Pruebas omitidas: Evals con LLM real, calidad semántica/grounding con proveedor real, E2E de navegador, carga/concurrencia multiproceso desplegada, Zernio/WhatsApp real, retención/borrado/backup-restore y staging de A05.

## Siguiente acción concreta

Revisar el diff y la evidencia local de BL-A05; autorizar commit/push y, si se desea, actualizar staging con M04, provisión de memoria nativa y nueva imagen. Decidir si se inicia BL-A06 (Control Plane/ledger) o se espera a la integración y revisión de A05; no iniciar A06 ni provisionar recursos nuevos sin autorización explícita.

## Referencias y autorizaciones

- `docs/product/MVP_BACKLOG.md` BL-A05; `docs/product/FUNCTIONAL_REQUIREMENTS.md` RF-ENG-01–11; `docs/product/BUSINESS_FLOWS.md` BF-07–10/BF-12; `docs/design/DATA_MODEL.md` §8–9 y M04; `docs/design/CONVERSATION_ENGINE_DESIGN.md` §§4–13; `docs/design/PROJECT_STRUCTURE.md` módulos `conversations`/`conversation-engine`.
- `docs/decisions/D-01-historial-efectivo-m2.md`, `docs/decisions/D-05-embeddings-locales-a04.md`; `docs/validation/TECHNICAL_REVIEW.md`; `docs/operations/STAGING_A01.md`.
- **Autorización vigente de esta sesión:** el responsable autorizó commit/push y staging de BL-A04 y proceder con BL-A05 en local sin costo. No se autorizó commit/push ni despliegue de A05 en staging, APIs/LLM pagados, Evals pagadas, datos reales, contratación de servicios nuevos ni modificación de `mastra-whatsapp-poc`.
- **Puerta siguiente:** revisión de BL-A05 y decisión sobre commit/push, staging y siguiente BL.
