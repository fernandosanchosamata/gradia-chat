# Handoff de desarrollo — gradIA chat

- **Actualizado:** 2026-12-18
- **Agente / sesión:** OpenCode — despliegue del frontend A07, commit/push y despliegue de la primera fase BL-A08 (M05 + `backend:v9`)
- **Etapa / BL actual:** BL-A07 `Pendiente de validación` (backend `v8`/frontend Pages desplegados; falta E2E navegador); BL-A08 `En curso` (primera fase de recepción Zernio versionada, publicada, migración 08 aplicada en staging y webhook desplegado en `v9`; falta ejecutor de turnos, Send Gate y envío)
- **Rama y último commit relevante:** `main` · publicados en `origin/main`: `e3435f9` (`feat(a08): inicia recepción durable de webhook Zernio`) y el commit de documentación que contiene este handoff
- **Estado del working tree:** limpio tras el commit de documentación de esta sesión
- **Estado del trabajo:** BL-A01 `Aceptado`; D-01 aprobada como M2 e implementada/corregida en A05 (`readOnly:true`); BL-A02/A03/A04 `Pendiente de validación`; BL-A05/BL-A06 `Pendiente de validación` (staging `v9`; faltan revisión, LLM real y Evals); BL-A07 `Pendiente de validación` (backend `v9` y frontend Pages A07 desplegados; falta E2E navegador); BL-A08 `En curso` (recepción durable Zernio en staging `v9`; faltan ejecutor/Send Gate/envío real); BL-A09 no iniciado

## Objetivo de la sesión

- Publicar el frontend A07 en Cloudflare Pages.
- Iniciar BL-A08 con el contrato Zernio de referencia, dejando la primera fase local probada.
- Commit/push de BL-A08, aplicar la migración 08 en staging y desplegar `backend:v9` con verificación.
- Explicar el acceso al panel de staging (la contraseña de panel es `SEED_SYNTHETIC_PASSWORD`, no `LOCAL_RUNTIME_DB_PASSWORD`).

No se ejecutaron mensajes reales Zernio, LLM reales, Evals pagadas ni datos reales; no se configuraron secretos Zernio en staging todavía.

## Completado y estado verificable

- **Frontend BL-A07:** publicado en Cloudflare Pages deployment `https://d516c8eb.gradia-chat-web.pages.dev` y alias `https://gradia-chat-web.pages.dev`, sirviendo `assets/index-D-v2lw7T.js`; build con Supabase y API de staging verificados en el bundle (no usa Supabase local).
- **BL-A08 primera fase (`e3435f9`):**
  - `supabase/migrations/20261218000001_m05_channel_events_jobs.sql`: `app.channel_events` con RLS/grants, `app.jobs` extendido para `process_turn`/`send_message` con referencias y checks, y función `app.resolve_zernio_connection(account_id)` restringida a `gradia_runtime`.
  - `modules/channels/zernio-adapter.ts`: firma HMAC-SHA256 fail-closed, parser normalizado de `message.received` y cliente de envío `POST {base}/v1/inbox/conversations/{conversationId}/messages` con Bearer, `accountId`, `User-Agent` y texto.
  - `modules/channels/zernio-webhook-service.ts`: resuelve la conexión Zernio activa por `external_account_id`, registra en una transacción con RLS `channel_events`, contacto/conversación, mensaje inbound `received`, turno `pending` y job durable `process_turn:<turnId>`; deduplica reintentos por `(tenant_id, connection_id, event_key)`; ignora eventos no-mensaje/cuentas desconocidas/conexiones inactivas.
  - `POST /webhooks/zernio`: valida firma antes de parsear; `200` tras commit durable o duplicado; `403` firma inválida; `400` JSON inválido; `503` si falta secreto. `GET /webhooks/zernio` responde `ok`. Montado fuera de JWT de usuario.
  - Config opcional: `ZERNIO_API_KEY`, `ZERNIO_WEBHOOK_SECRET`, `ZERNIO_API_BASE_URL` (default `https://zernio.com/api`).
  - Evaluación de la referencia `D:\git\ai\02_clients\sensespsicologos\senses-agente-ia`: valioso el contrato de path/headers/payload/firma y advertencia de `User-Agent`; no se copió Workers/Durable Objects/multicanal/Senses; la referencia omite firma si falta secreto y aquí se exige fail-closed.
- **Staging M05 + `v9`:**
  - Migración `20261218000001_m05_channel_events_jobs.sql` aplicada en Supabase staging; ledger remoto con **8 versiones**; `channel_events`, columnas de `jobs` y función verificadas; roles Data API sin privilegios.
  - Imagen `backend:v9` publicada (`sha256:60446621293d174b36102d1bec93364b1e86ddb11978d77ff45217bd0d91a21f`) y desplegada como revisión `gradia-chat-backend-00011-pgw` con 100 % del tráfico, misma configuración y secreto `database-url`.
  - Health nueva `200` tras un primer `503` transitorio; legacy `200`; `GET /webhooks/zernio` `200 ok`; `POST /webhooks/zernio` sin secreto configurado `503 webhook_not_configured` (esperado); regresión API de `verify-staging.mjs` correcta.
- **Acceso al panel staging:** el login usa las cuentas `admin.alpha@gradia.test` / `operator.alpha@gradia.test` y la contraseña de `SEED_SYNTHETIC_PASSWORD` en `.env.staging.local` (línea 13), no `LOCAL_RUNTIME_DB_PASSWORD` (línea 12, que es la contraseña del rol PostgreSQL). Verificado por script contra Supabase staging: ambas cuentas inician sesión correctamente.

## Pendiente / bloqueos / riesgos

- **BL-A08 continúa En curso:** falta ejecutor durable de `process_turn` (el motor no está conectado al runtime HTTP y no hay LLM real configurado), Send Gate, envío con `sendZernioTextMessage`, reintentos/reconciliación, estados `accepted/failed/uncertain`, actualización de `recentOfferRefs` solo con `accepted`, y cierre de fencing/lease y aislamiento nativo. Configurar Zernio ahora solo deja mensajes entrantes en la bandeja, sin respuesta automática.
- **Secretos Zernio no configurados en staging:** `ZERNIO_API_KEY` y `ZERNIO_WEBHOOK_SECRET` deben cargarse en Secret Manager/Cloud Run (no en Git/chat/`.tmp/cloudrun-env.yaml`); para CLI local/staging van en `.env.local`/`.env.staging.local`. La conexión de cada tenant en `app.channel_connections` necesita `external_account_id` de Zernio y `status='active'`. El webhook de Zernio debe usar `https://gradia-chat-backend-893518776041.us-east5.run.app/webhooks/zernio`, evento `message.received` y el mismo secreto.
- **Ejecución durable (VAL-07/D-03):** no se creó Cloud Tasks/Scheduler ni worker persistente; decisión y costo pendientes de autorización.
- **BL-A07:** falta E2E con navegador real de la bandeja.
- **Aceptación/LLM/Evals:** BL-A05/A06/A07/A08 pendientes de revisión; LLM real/Evals y D-05 real de embeddings siguen pendientes antes de A09/piloto.
- **Otros:** VAL-01–VAL-11 siguen `Pendiente`; no se ejecutaron carga, backup/restore ni producción.

## Pruebas y evidencia

Entorno local: Node `v24.22.1`, npm `11.19.1`, PostgreSQL local `17.12`, Supabase local, pgvector `0.8.2`; sin llamadas externas.

- `npm test` — **60/60** pruebas unitarias/contrato en 11 archivos.
- `npm run typecheck` — backend y frontend correctos.
- `npm run test:integration` — **66/66** pruebas en 8 archivos (`zernio-webhook.integration.test.ts`: 3); `--no-file-parallelism`.
- `npm run test:val04` — **11/11**.
- `npm run build` — backend y frontend correctos.
- `npm audit --audit-level=moderate` — **0 vulnerabilidades**.
- Staging: migración 08 aplicada (ledger 8), `backend:v9` revisión `gradia-chat-backend-00011-pgw`, health/regresión API y webhook `GET 200`/`POST 503` sin secreto; frontend Pages `200` con bundle A07.
- Pruebas omitidas: E2E navegador A07, webhook/firma Zernio real, envío real, Evals/LLM real, carga/concurrencia distribuida, backup/restore y producción.

## Siguiente acción concreta

Continuar BL-A08: implementar el ejecutor durable de turnos y el Send Gate/envío Zernio con pruebas locales, definir mecanismo de ejecución si se requiere Cloud Tasks/Scheduler, y después autorizar secretos Zernio y prueba real con número/destinatario de prueba. Revisar BL-A05/A06/A07 y decidir LLM real/Evals. No iniciar A09, GitHub Actions ni producción sin autorización.

## Referencias y autorizaciones

- Referencia técnica Zernio (solo lectura, sin modificar): `D:\git\ai\02_clients\sensespsicologos\senses-agente-ia` (`src/channels/zernio.ts`, `src/index.ts`, `docs/tutorial-deploy-bot.md`, `docs/traslado-numero-zernio-20261206.md`).
- `docs/product/MVP_BACKLOG.md` BL-A07/BL-A08; `docs/design/IMPLEMENTATION_PLAN.md` A07–A08; `docs/operations/STAGING_A01.md`; `docs/decisions/D-01-historial-efectivo-m2.md`; `docs/validation/TECHNICAL_REVIEW.md`.
- **Autorización vigente:** el responsable autorizó desplegar BL-A07 en staging, iniciar BL-A08 con la referencia Zernio, commit/push de esta primera fase, aplicar la migración 08 en staging y desplegar la imagen. **No** se autorizó configurar secretos/mensajes reales Zernio, implementar aún Cloud Tasks/Scheduler, LLM/Evals pagadas, datos reales, GitHub Actions, BL-A09, producción ni modificar la referencia.
