# Handoff de desarrollo — gradIA chat

- **Actualizado:** 2026-12-18
- **Agente / sesión:** OpenCode — separación en commits de BL-A07, publicación, despliegue de `backend:v8` en staging y verificación
- **Etapa / BL actual:** BL-A07 — Registro conversacional y bandeja mínima (versionado, publicado y backend desplegado en staging `v8`; Pendiente de validación)
- **Rama y último commit relevante:** `main` · publicados en `origin/main`: entregas previas hasta `2962fc9`, más `49e783b` (`feat(a07): añade API de conversaciones e historial con aislamiento`), `5631e40` (`feat(a07): añade bandeja mínima y historial en frontend`) y el commit de documentación que contiene este handoff
- **Estado del working tree:** limpio tras el commit de documentación de esta sesión
- **Estado del trabajo:** BL-A01 `Aceptado`; D-01 aprobada como M2 e implementada/corregida en A05 (`readOnly:true`); BL-A02/A03/A04 `Pendiente de validación`; BL-A05 `Pendiente de validación` (correcciones y precio validados en staging `v7`/`v8`; faltan revisión, LLM real y Evals); BL-A06 `Pendiente de validación` (migración 07 y `v8` en staging; faltan revisión, LLM real y Evals); **BL-A07 `Pendiente de validación`** (código backend/frontend publicado, backend `v8` desplegado y API verificada en staging; frontend Pages sin republicar y E2E de navegador pendiente; integración con mensajería real se cierra en A08); BL-A08 y BL-A09 no iniciados

## Objetivo de la sesión

Separar BL-A07 en commits de backend, frontend y documentación, publicarlos en `origin/main`, construir y desplegar `backend:v8` en staging y verificar la API desplegada. No se amplió el alcance a BL-A08/A09, GitHub Actions, LLM reales, Evals pagadas ni datos reales.

## Completado y estado verificable

- **Commits BL-A07:** `49e783b` (backend: contratos, repositorio, servicio, `CrmService`, rutas HTTP y pruebas); `5631e40` (frontend: cliente/tipos API, `Inbox`, `App`, estilos y `features/inbox/Inbox.tsx`); commit de documentación que contiene este handoff. Los tres se publican en `origin/main`.
- **Backend A07:** `GET /api/conversations` (cursor opaco base64url, orden `last_activity_at desc, id desc`, `limit` máximo 50) y `GET /api/conversations/:conversationId/messages` (`seq` ascendente, paginación `beforeSeq`/`limit` máximo 100); DTO público sin IDs internos, tenant, hilo, turno, proveedor, claves de envío ni trazas; autorización `conversations.read` para admin/operador, `403` para superadministrador, aislamiento por tenant con `404` en accesos cruzados; estados `received/pending/sending/accepted/failed/uncertain/cancelled` visibles.
- **Frontend A07:** bandeja mínima en `apps/frontend/src/features/inbox/Inbox.tsx` con listado, historial, etiquetas de origen/estado, paginación y selección persistente mediante `?conversation=` (sin `localStorage`); solo visible para miembros. Compila y pasa typecheck/build, pero **Cloudflare Pages no fue republicado**; la URL pública del frontend sigue mostrando la vista mínima previa sin la bandeja.
- **Staging `backend:v8`:** imagen publicada en `us-east5-docker.pkg.dev/gradia-chat-staging/gradia-chat/backend:v8` (digest `sha256:e2a3fe0b0de55106917b817059deeb99d5f0daed6123b40648142a529fcbe9c9`) y desplegada como revisión `gradia-chat-backend-00010-95m` con 100 % del tráfico, misma configuración, cuenta de servicio y secreto `database-url`; sin migración ni recursos nuevos.
- **Verificación remota:** health nueva `200 {"status":"ok"}` en 5/5 comprobaciones, legacy `200`, frontend `200` (vista previa antigua); regresión `verify-staging.mjs` igual que en `v7`; con JWT sintético de `operator.alpha@gradia.test`, `GET /api/conversations` respondió `200` con 0 conversaciones y sin campos internos; `superadmin@gradia.test` recibió `403`; sin token `401`. Evidencia en `docs/operations/STAGING_A01.md`.
- **Entrega previa de la sesión:** corrección de precios `cc46ad1` desplegada previamente en `v7`; condición de cierre A08 de `recentOfferRefs` documentada en `c562a50`; staging `v7` y documentación en `2962fc9`.
- **Documentación actualizada:** `HANDOFF.md`, `docs/operations/STAGING_A01.md` (sección `v8`), `docs/product/MVP_BACKLOG.md`, `README.md` y `AGENTS.md`.

## Pendiente / bloqueos / riesgos

- **BL-A07 frontend en staging:** falta autorización y publicación de `apps/frontend/dist` en Cloudflare Pages para ver la bandeja en la URL pública; el backend `v8` ya expone la API.
- **BL-A07 pruebas:** no se ejecutó E2E con navegador real; la API está cubierta por integración/contrato/seguridad y el frontend por typecheck/build. La observación de conversaciones reales de prueba con mensajería se completa en BL-A08.
- **Aceptación:** BL-A05/A06/A07 permanecen `Pendiente de validación`; se requiere revisión del responsable y, para A05/A06, LLM real/Evals. Las pruebas locales usan modelos deterministas y datos sintéticos.
- **Condiciones de cierre A08 — fencing/lease:** demostrar con dos instancias/pools y reclamación de lease que un worker vencido no escribe Working Memory, no inserta respuesta ni finaliza/despacha un turno tras ser reemplazado; cerrar la carrera entre revalidación y escritura nativa de Mastra y definir lease renovado/recuperado.
- **Condiciones de cierre A08 — referencias comunicadas:** `recentOfferRefs` solo debe reflejar ofertas de mensajes outbound `accepted`; cubrir `pending`/`failed`/`cancelled`/`uncertain`, aceptación tardía/fuera de orden, «el segundo» tras envío fallido y replay sin duplicados.
- **Condiciones de cierre A08 — aislamiento nativo:** `app_vectors`/`app_mastra` sin RLS propia por pools nativos; definir y probar aislamiento soportado o compensación equivalente aprobada (VAL-02/V-03/MD-V02).
- **Grounding con LLM real/Evals:** VAL-05 sigue `Pendiente`; D-05 real de embeddings y calibración siguen pendientes antes de A09/piloto.
- **Otros pendientes:** A02/A03/A04 pendientes de validar efectos con A05/A06/A08; VAL-01/02/03/04/05/06/07/08/09/10/11 siguen `Pendiente`; no se ejecutaron Evals pagadas, LLM real, E2E navegador, carga, Zernio/WhatsApp real, backup/restore ni producción.

## Pruebas y evidencia

Entorno local: Node `v24.22.1`, npm `11.19.1`, PostgreSQL local `17.12`, Supabase local, pgvector `0.8.2`; modelos deterministas sin red; costo de APIs: 0.

- `npm test` — **56/56** pruebas unitarias/contrato aprobadas en 10 archivos.
- `npm run typecheck` — backend y frontend correctos.
- `npm run test:integration` — **63/63** pruebas aprobadas en 7 archivos (incluye 4 de `inbox.integration.test.ts`); `--no-file-parallelism`.
- `npm run test:val04` — **11/11** aprobadas.
- `npm run build` — backend y frontend aprobados.
- `npm audit --audit-level=moderate` — **0 vulnerabilidades**.
- `docker build`/`docker push` `backend:v8` — imagen publicada; despliegue en Cloud Run revisión `gradia-chat-backend-00010-95m`; health/API verificados.
- Evidencia local A07: `apps/backend/src/modules/conversations/`, `apps/backend/src/application/crm-service.ts`, `apps/backend/src/http/crm/routes.ts`, `apps/frontend/src/features/inbox/Inbox.tsx`, `apps/backend/src/tests/integration/inbox.integration.test.ts`.
- Pruebas omitidas: E2E con navegador real de la bandeja, publicación Cloudflare Pages del frontend A07, Evals/LLM real pagado, calidad conversacional/grounding con proveedor real, turno conversacional end-to-end contra staging, carga/concurrencia multiproceso, Zernio/WhatsApp real, retención/borrado/backup-restore y producción.

## Siguiente acción concreta

Revisar BL-A07 y decidir si se autoriza publicar el frontend en Cloudflare Pages y ejecutar E2E de navegador; revisar BL-A05/A06 y decidir LLM real/Evals. Para BL-A08 se requiere autorización específica y coordinación con la cuenta Zernio del responsable (credenciales fuera de Git/chat, conexión de prueba y número autorizado). No iniciar A08/A09, no implementar GitHub Actions, no desplegar a producción ni provisionar recursos nuevos sin autorización explícita.

## Referencias y autorizaciones

- `docs/product/MVP_BACKLOG.md` BL-A05/BL-A06/BL-A07/BL-A08; `docs/product/FUNCTIONAL_REQUIREMENTS.md` RF-CON-01–03; `docs/design/DATA_MODEL.md` §8.2–8.3; `docs/design/PROJECT_STRUCTURE.md` §7; `docs/design/IMPLEMENTATION_PLAN.md` A07–A08.
- `docs/decisions/D-01-historial-efectivo-m2.md`; `docs/validation/TECHNICAL_REVIEW.md`; `docs/operations/STAGING_A01.md`.
- **Autorización vigente:** el responsable autorizó la separación de BL-A07 en commits de backend/frontend/documentación, su publicación en `origin/main` y la generación/despliegue de `backend:v8` en staging con verificación. **No** se autorizó publicar el frontend en Cloudflare Pages, iniciar BL-A08/A09, LLM/APIs pagadas, Evals pagadas, datos reales, GitHub Actions, recursos nuevos, producción ni modificación de `mastra-whatsapp-poc`.
- **Puerta siguiente:** revisión y eventual publicación Pages/E2E de BL-A07; prueba real con Zernio y cierre de condiciones A08 bajo autorización explícita.
