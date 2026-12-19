# Staging sintético de BL-A01 — operación y evidencia

> La [operación A08](STAGING_A08.md) actualiza el inventario histórico de este documento con la revisión v10, la migración 09 y la ejecución durable en staging.

- **Fecha:** 2026-12-17
- **Alcance:** validar el resultado de BL-A01 fuera del entorno local: aplicación desplegada, persistencia externa, autenticación y aislamiento multitenant con datos exclusivamente sintéticos.
- **Autorización:** el responsable autorizó desplegar en infraestructura externa y usar el certificado público de Supabase. No se reutilizaron recursos, datos ni credenciales del smoke; se crearon recursos propios de staging.
- **Secretos:** los valores reales viven en `.env.staging.local` (ignorado por Git) y en Secret Manager. Este documento no contiene contraseñas, claves API ni tokens.

## Recursos creados

| Recurso | Identificador / URL | Notas |
|---|---|---|
| Supabase proyecto | `gradia-chat-staging` · ref `eqjnmaaeraudnkxfcqoi` · región `us-east-2` | Organización `Gradia labs` (plan Free). URL pública: `https://eqjnmaaeraudnkxfcqoi.supabase.co`. Proyecto separado de `senses-smoke`. |
| PostgreSQL remoto | Session Pooler `aws-1-us-east-2.pooler.supabase.com:5432` | TLS `verify-full`; CA pública en `apps/backend/certs/prod-ca-2021.crt` (SHA-256 `700723581420DD1AC98FD7E9AC529F0EF210EADCAF87FC868A3AD7D114C2F3B7`). Usuarios de pooler: `postgres.<ref>` para migración/seed y `gradia_runtime.<ref>` para runtime. |
| GCP proyecto | `gradia-chat-staging` | Cuenta de facturación existente del responsable vinculada; APIs de Cloud Run, Artifact Registry y Secret Manager habilitadas. |
| Artifact Registry | `us-east5-docker.pkg.dev/gradia-chat-staging/gradia-chat/backend:v9` | Imagen actual del backend (A05 corregido + A06 + precios + A07 + primera fase A08 webhook Zernio); `v1`–`v8` corresponden a entregas previas. Construida con `apps/backend/Dockerfile`. |
| Cloud Run | `gradia-chat-backend` · revisión actual `gradia-chat-backend-00011-pgw` · `https://gradia-chat-backend-893518776041.us-east5.run.app` (URL legacy: `https://gradia-chat-backend-o2mmjv2tta-ul.a.run.app`) | Región `us-east5`; 1 vCPU, 512 MiB, min 0, max 2, concurrencia 5, timeout 120 s, `--allow-unauthenticated` (la API exige JWT en rutas privadas). |
| Service Account | `gradia-chat-run@gradia-chat-staging.iam.gserviceaccount.com` | Usada por Cloud Run; permisos `artifactregistry.reader` y `secretmanager.secretAccessor` sobre `database-url`. |
| Secret Manager | `database-url` (versión activa `latest`) | Contiene `DATABASE_URL` del rol `gradia_runtime`; no se documenta su valor. |
| Cloudflare Pages | `gradia-chat-web` · `https://gradia-chat-web.pages.dev` · último deployment A07 `https://d516c8eb.gradia-chat-web.pages.dev` | Rama de producción `main`; build Vite con variables públicas de staging. Proyecto propio, distinto de `gradia-smoke-web`. |

## Configuración de staging

`.env.staging.local` (raíz, ignorado por Git) contiene las variables necesarias para migración, seed y build del frontend. Claves usadas, sin valores:

- `SUPABASE_URL`, `SUPABASE_ANON_KEY` (publishable), `SUPABASE_SERVICE_ROLE_KEY` (secret key; solo seed/admin), `SUPABASE_PROJECT_REF`.
- `MIGRATION_DATABASE_URL` (`postgres.<ref>`), `MIGRATION_DATABASE_SSL=verify-full`, `MIGRATION_DATABASE_CA_PATH=apps/backend/certs/prod-ca-2021.crt`.
- `DATABASE_URL` (`gradia_runtime.<ref>`), `DATABASE_SSL=verify-full`, `DATABASE_CA_PATH=apps/backend/certs/prod-ca-2021.crt`, `LOCAL_RUNTIME_DB_PASSWORD` (usada por `apply-migrations` para fijar la contraseña del rol runtime), `SEED_SYNTHETIC_PASSWORD`, `ALLOW_SYNTHETIC_SEED=1`.
- `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `VITE_API_BASE_URL` se pasan en el entorno al construir el frontend; su valor de staging es el proyecto Supabase remoto y la URL de Cloud Run.

El backend usa en Cloud Run las variables públicas `NODE_ENV=production`, `HOST=0.0.0.0`, `LOG_LEVEL=info`, `DATABASE_SSL=verify-full`, `DATABASE_CA_PATH=/app/apps/backend/certs/prod-ca-2021.crt`, `DATABASE_POOL_MAX=2`, timeouts, `SUPABASE_URL`, `SUPABASE_ANON_KEY` y `CORS_ALLOWED_ORIGINS` con `http://127.0.0.1:5173`, `http://localhost:5173` y `https://gradia-chat-web.pages.dev`. `PORT` no se define como variable de entorno en Cloud Run porque es reservada y la inyecta la plataforma; `HOST=0.0.0.0` es obligatorio para recibir tráfico. `DATABASE_URL` se inyecta desde Secret Manager.

## Procedimiento reproducible

1. **Migración y seed remotos** (con `.env.staging.local` ya presente; nunca commitear):
   ```powershell
   $env:GRADIA_ENV_FILE = '.env.staging.local'
   npm run migrate:local
   npm run seed:local
   ```
   `migrate:local` aplica M01 con checksum/ledger y Advisory Lock; `seed:local` es idempotente y crea los cinco usuarios sintéticos de Auth y los dos negocios sintéticos.
2. **Imagen del backend:**
   ```powershell
   docker build -f apps/backend/Dockerfile -t us-east5-docker.pkg.dev/gradia-chat-staging/gradia-chat/backend:v9 .
   docker push us-east5-docker.pkg.dev/gradia-chat-staging/gradia-chat/backend:v9
   ```
   El Dockerfile usa Node 24, build multi-stage, usuario `node`, `npm ci` con lockfile del workspace y hornea el certificado público de CA. `.env*` está excluido del contexto por `.dockerignore`.
3. **Cloud Run:**
   ```powershell
   gcloud run deploy gradia-chat-backend `
     --image us-east5-docker.pkg.dev/gradia-chat-staging/gradia-chat/backend:v9 `
     --region us-east5 --platform managed --allow-unauthenticated `
     --service-account gradia-chat-run@gradia-chat-staging.iam.gserviceaccount.com `
     --cpu 1 --memory 512Mi --min-instances 0 --max-instances 2 `
     --concurrency 5 --timeout 120 --port 8080 `
     --env-vars-file .tmp/cloudrun-env.yaml `
     --set-secrets DATABASE_URL=database-url:latest `
     --project gradia-chat-staging
   ```
   `.tmp/cloudrun-env.yaml` es un archivo local ignorado por Git; contiene solo variables públicas, nunca `DATABASE_URL` ni claves secretas.
4. **Frontend a Cloudflare Pages:** construir con las tres variables `VITE_*` de staging y publicar `apps/frontend/dist` con Wrangler usando la sesión OAuth existente:
   ```powershell
   $env:VITE_SUPABASE_URL = '<URL de Supabase staging>'
   $env:VITE_SUPABASE_ANON_KEY = '<publishable key de staging>'
   $env:VITE_API_BASE_URL = 'https://gradia-chat-backend-o2mmjv2tta-ul.a.run.app'
   npm run build -w @gradia/frontend
   npx wrangler@4 pages deploy apps/frontend/dist --project-name gradia-chat-web --branch main --commit-dirty=true
   ```
   El proyecto Pages ya existe; no usar `--force` en despliegues posteriores.

## Actualización BL-A02 (2026-12-17)

Se actualizó el backend de staging sin crear recursos nuevos:

- Migración aplicada con `$env:GRADIA_ENV_FILE = '.env.staging.local'; npm run migrate:local`: `20261217000002_a02_assistant_config_writes.sql`; el ledger remoto contiene M01 y A02 y la política `assistants_runtime_update` está activa.
- Imagen `backend:v2` publicada y desplegada en Cloud Run, revisión `gradia-chat-backend-00004-94r` (misma configuración: 1 vCPU, 512 MiB, min 0/max 2, concurrencia 5, timeout 120 s, secreto `database-url`).
- Verificación remota con JWT real de Supabase staging:
  - `PUT /api/assistant` de `admin.alpha@gradia.test` actualizó las seis secciones, incrementó `config_revision` de 1 a 2 y persistió al releer; el response no expuso reglas base protegidas ni `systemPrompt`;
  - `admin.beta@gradia.test` mantuvo su configuración sin cambios;
  - operador y superadministrador recibieron `403`;
  - un payload con `systemPrompt` fue rechazado con `400 invalid_request` sin eco del texto;
  - activación: `enabled=true` incrementó `activation_epoch` de 0 a 1, repetir el mismo valor lo mantuvo idempotente y `enabled=false` lo llevó a 2;
  - la configuración y activación originales se restauraron al finalizar la verificación.
- El frontend de Cloudflare Pages no cambió: sigue mostrando la UI mínima de A01; BL-A02 no incluye formularios (C02). Health del backend `200` y frontend `200`.

## Actualización BL-A03 (2026-12-17)

Se actualizó el backend de staging con el catálogo y la migración M02, sin crear recursos nuevos:

- Migración aplicada con `$env:GRADIA_ENV_FILE = '.env.staging.local'; npm run migrate:local`: `20261217000003_m02_catalog.sql`; el ledger remoto contiene M01, A02 y M02. Seed sintético remoto ejecutado con `npm run seed:local`: 8 ítems y 9 variantes (Alfa 5/6 en PEN, Beta 3/3 en USD).
- Imagen `backend:v3` publicada y desplegada en Cloud Run, revisión `gradia-chat-backend-00005-7l8` (misma configuración y secreto `database-url`).
- Verificación remota del contrato de catálogo usando la misma configuración TLS y rol runtime contra Supabase staging: `searchCatalog` devuelve solo ítems activos/públicos (Cuaderno ecológico A5, Muestra de papel reciclado, Plan de suministros de oficina), variantes con precios propios (`Plan Básico` 49.0000 PEN, `Plan Ampliado` 89.0000 PEN, `Plan Especializado` 129.0000 PEN con `public_label`, `Plan a Medida` con precio `null` sin fallback al base), Beta devuelve su catálogo en USD sin mezclar ítems, `getOffer` de variante/ítem Alpha funciona, referencias cruzadas Beta→Alpha y variante interna sin `public_label` devuelven `not_found`, y el payload no contiene UUIDs crudos, `visibility`, `tenantId` ni el nombre administrativo de la variante interna.
- Verificación HTTP/API posterior: A01 (auth, roles, aislamiento y `403` de superadmin/operador) y A02 (PUT/activación/restauración) siguieron pasando; frontend Pages `200` sin cambios (sin UI de catálogo en A03).
- Observación: la primera petición `/health` inmediatamente posterior al despliegue devolvió `503` con código `28P01`; seis reintentos posteriores y todas las verificaciones A01/A02/A03 devolvieron `200`. No se repitió el error en las ejecuciones siguientes.

## Actualización BL-A04 (2026-12-17)

Se actualizó el backend de staging con conocimiento, PgVector e indexación durable mínima, sin crear recursos nuevos:

- Migración aplicada con `$env:GRADIA_ENV_FILE = '.env.staging.local'; npm run migrate:local`: `20261217000004_m03_knowledge.sql`; el ledger remoto contiene M01, A02, M02 y M03.
- Provisión PgVector remota con `npm run provision:vectors`: tabla nativa `app_vectors.knowledge_chunks` (1536 dimensiones, coseno, HNSW) e índices de metadata; DML solo para `gradia_runtime`/`gradia_provisioner`, sin acceso de roles Data API.
- Seed remoto ejecutado con `npm run seed:local`: 5 documentos de conocimiento (4 activos) y 4 trabajos `index_document`.
- Indexación remota ejecutada con `$env:GRADIA_ENV_FILE = '.env.staging.local'; npm run index:local`: 4 documentos activos indexados (2 chunks por documento). Se registró un fallo transitorio de autenticación del pooler en el primer intento inmediatamente posterior a `ALTER ROLE` del migrador; el reintento y todas las verificaciones posteriores funcionaron.
- Imagen `backend:v4` publicada y desplegada en Cloud Run, revisión `gradia-chat-backend-00006-w6j` (misma configuración y secreto `database-url`).
- Verificación remota de recuperación con la misma configuración TLS/rol runtime: consultas paráfrasis en Alfa (`¿Cuál es el horario de atención?`, `¿En cuánto tiempo llega un envío a domicilio?`) recuperan los documentos/fragmentos correctos con revisión `1`; Beta recupera `Design process`/`Studio conditions`; una consulta ajena (`receta de cocina italiana`) devuelve `not_found`. El documento inactivo no aparece.
- Verificaciones HTTP/API A01/A02/A03 y health posteriores siguen respondiendo `200`; frontend Pages sin cambios (sin UI documental en A04).

## Actualización BL-A05 (2026-12-18)

Se actualizó el backend de staging a BL-A05 sin crear recursos nuevos ni aplicar la migración de BL-A06:

- Migraciones `20261217000005_m04_conversations.sql` y `20261217000006_m04_conversation_grants_fix.sql` aplicadas con `$env:GRADIA_ENV_FILE = '.env.staging.local'; npm run migrate:local`; en ese momento el ledger remoto contenía seis versiones: M01, A02, M02, M03, M04 y la corrección de grants de M04, sin `20261217000007_m04_commercial_control.sql` (añadida después en la actualización `v6`). `npm run provision:memory` creó las tablas nativas de Mastra Memory en `app_mastra` (presentes en remoto: `mastra_threads`, `mastra_messages`, `mastra_resources`, `mastra_thread_state`, entre otras).
- Imagen `backend:v5` publicada y desplegada en Cloud Run, revisión `gradia-chat-backend-00007-wfp` con 100 % del tráfico (misma configuración y secreto `database-url`).
- Verificación de health: `https://gradia-chat-backend-893518776041.us-east5.run.app/health` y `https://gradia-chat-backend-o2mmjv2tta-ul.a.run.app/health` respondieron `200 {"status":"ok"}`; frontend `https://gradia-chat-web.pages.dev/` respondió `200` sin cambios de UI.
- El frontend mantiene la vista mínima de A01 y la URL legacy del backend. La imagen `backend:v5` era anterior a la sesión correctiva A05/A06 del 2026-12-18 (M2 `readOnly`, historial de 50 recientes, revalidación de WM, referencias comunicadas y emparejamiento de precios) y quedó reemplazada por `backend:v6` en la actualización siguiente.

## Actualización BL-A05 correctiva y BL-A06 (2026-12-18)

Se actualizó el backend de staging con las correcciones de A05, el Control Plane comercial de A06 y la migración 07, sin crear recursos nuevos ni cambiar la UI:

- Migración `20261217000007_m04_commercial_control.sql` aplicada con `$env:GRADIA_ENV_FILE = '.env.staging.local'; npm run migrate:local` (`Migraciones aplicadas: 1`). El ledger remoto `app_internal.schema_migrations` contiene las siete versiones (M01, A02, M02, M03, M04, corrección de grants M04 y migración 07). No se volvió a ejecutar `provision:memory` porque `app_mastra` ya estaba provisionado en `v5`.
- Verificación remota de esquema y permisos:
  - presentes `app.commercial_state` y `app.commercial_actions`;
  - políticas RLS `commercial_state_runtime_select/insert/update`, `commercial_state_provisioner_all`, `commercial_actions_runtime_select/insert/update` y `commercial_actions_provisioner_all`;
  - `gradia_runtime` conserva `SELECT` de tabla y permisos por columna acotados (inserción de columnas fijas/estado y actualización solo de `status`, `reason_code`, `result_state_revision`, `completed_at`, `selected_item_id`, `selected_variant_id`, `preference_text`, `state_revision`); `has_column_privilege` de actualización es `false` para `commercial_state.conversation_id`, `commercial_actions.effect_key` y `commercial_actions.tenant_id`;
  - `anon`, `authenticated` y `service_role` no tienen privilegios en las tablas ni en el esquema `app`;
  - consulta con rol `gradia_runtime` sin `app.tenant_id`: `0` filas en `app.commercial_state` y `app.commercial_actions` (RLS default deny).
- Imagen `backend:v6` construida y publicada en Artifact Registry (`sha256:25359a12b0a1887f60c32a12efa7c345477b967b97eb435ff1cb885044461150`) y desplegada en Cloud Run como revisión `gradia-chat-backend-00008-789` con 100 % del tráfico (misma configuración: 1 vCPU, 512 MiB, min 0/max 2, concurrencia 5, timeout 120 s, cuenta `gradia-chat-run@gradia-chat-staging.iam.gserviceaccount.com`, secreto `DATABASE_URL=database-url:latest`, variables públicas existentes).
- Health: la primera petición a `https://gradia-chat-backend-893518776041.us-east5.run.app/health` inmediatamente después del despliegue devolvió `503`; cinco reintentos posteriores y la URL legacy `https://gradia-chat-backend-o2mmjv2tta-ul.a.run.app/health` respondieron `200 {"status":"ok"}`. Frontend `https://gradia-chat-web.pages.dev/` respondió `200` sin cambios de UI.
- Regresión HTTP/API con cuentas sintéticas de staging: sin token `401`; login inválido rechazado; `admin.alpha@gradia.test` con `/api/session`, `/api/tenant`, `/api/assistant` y `/api/connection` `200`, sin `credential` en la conexión y un `tenantId` manipulado sigue resolviendo su propio tenant; `operator.alpha@gradia.test` `403` en `/api/connection` y `/api/tenant/members`; `admin.beta@gradia.test` `200` con negocio Beta distinto; `superadmin@gradia.test` `200` con 2 tenants y `403` en `/api/tenant`, `/api/assistant` y `/api/connection`.
- No se ejecutó un turno conversacional sintético end-to-end contra staging ni Evals/LLM real; la verificación de A06 en remoto es de despliegue, health, esquema, RLS/grants, lectura runtime y regresión API existente.

## Actualización imagen v7 — corrección de precios (2026-12-18)

Se publicó una nueva imagen con la corrección de la guarda de precios (`cc46ad1`), sin migración ni cambios de esquema y sin recursos nuevos:

- Imagen `backend:v7` construida y publicada en Artifact Registry (`sha256:7a5a21f53e8836966e2ac3c996001e01326e728a7b6e571038208d06e223b6ac`) y desplegada en Cloud Run como revisión `gradia-chat-backend-00009-ntf` con 100 % del tráfico, manteniendo configuración, cuenta de servicio y secreto `database-url`.
- Health: `https://gradia-chat-backend-893518776041.us-east5.run.app/health` respondió `200 {"status":"ok"}` en cinco comprobaciones consecutivas y la URL legacy respondió `200`; frontend `https://gradia-chat-web.pages.dev/` respondió `200` sin cambios de UI.
- Regresión API en staging con cuentas sintéticas: mismo resultado que en `v6` (sin token `401`, login inválido rechazado, `admin.alpha` `200` sin credenciales expuestas y con tenant manipulado ignorado, `operator.alpha` `403` en rutas privadas, `admin.beta` con negocio distinto y `superadmin` con 2 tenants y `403` en rutas privadas).
- La corrección de precios está cubierta por pruebas unitarias e integración locales: acepta moneda pospuesta (`cuesta 49 soles`, `cuesta 49 PEN`) y notación `S/. 49`/`S/.49`, y bloquea `S/. 999`; no se ejecutó un turno conversacional end-to-end contra staging.

## Actualización imagen v8 — backend BL-A07 (2026-12-18)

Se publicó el backend de la bandeja mínima de BL-A07, sin migración ni recursos nuevos:

- Imagen `backend:v8` construida y publicada en Artifact Registry (`sha256:e2a3fe0b0de55106917b817059deeb99d5f0daed6123b40648142a529fcbe9c9`) y desplegada en Cloud Run como revisión `gradia-chat-backend-00010-95m` con 100 % del tráfico, misma configuración, cuenta de servicio y secreto `database-url`.
- Health: `https://gradia-chat-backend-893518776041.us-east5.run.app/health` respondió `200 {"status":"ok"}` en cinco comprobaciones consecutivas y la URL legacy respondió `200`; frontend `https://gradia-chat-web.pages.dev/` respondió `200`.
- Verificación API de staging con JWT sintético de `operator.alpha@gradia.test`: `GET /api/conversations` respondió `200` con `0` conversaciones (sin datos conversacionales en staging), sin campos internos (`tenantId`, `threadId`, `contactId`, `resourceId`, `mastra`) en la respuesta; `superadmin@gradia.test` recibió `403`; sin token `401`. La regresión API de `verify-staging.mjs` se mantuvo igual que en `v7`.
- El frontend de BL-A07 está en el repositorio y compila. Fue republicado en Cloudflare Pages el 2026-12-18 con deployment `https://d516c8eb.gradia-chat-web.pages.dev`; el alias `https://gradia-chat-web.pages.dev` sirve el bundle nuevo `assets/index-D-v2lw7T.js`. El build usó `VITE_SUPABASE_URL`/`VITE_SUPABASE_ANON_KEY` de staging y `VITE_API_BASE_URL=https://gradia-chat-backend-893518776041.us-east5.run.app` (valores no documentados). No se publicó todavía código de BL-A08.
- No se ejecutó E2E con navegador real de la bandeja ni un turno conversacional real contra staging.

## Actualización M05 e imagen v9 — primera fase BL-A08 (2026-12-18)

Se desplegó la primera fase de recepción durable Zernio, sin crear recursos nuevos:

- Migración `20261218000001_m05_channel_events_jobs.sql` aplicada en Supabase staging con `$env:GRADIA_ENV_FILE = '.env.staging.local'; npm run migrate:local` (`Migraciones aplicadas: 1`). Ledger remoto con **8 versiones**; verificados `app.channel_events`, columnas `conversation_id`/`turn_id`/`message_id` en `app.jobs` y función `app.resolve_zernio_connection(text)`. Roles Data API sin privilegios; `gradia_runtime` con permisos acotados y ejecución de la función de resolución.
- `backend:v9` publicada (digest `sha256:60446621293d174b36102d1bec93364b1e86ddb11978d77ff45217bd0d91a21f`) y desplegada como revisión `gradia-chat-backend-00011-pgw` con 100 % del tráfico, misma configuración y secreto `database-url`.
- Health: primera petición a la URL nueva `503`; reintentos posteriores `200 {"status":"ok"}`; URL legacy `200`. `GET /webhooks/zernio` respondió `200 ok`; `POST /webhooks/zernio` sin secreto configurado respondió `503 webhook_not_configured` (fail-closed esperado). Regresión API de `verify-staging.mjs` equivalente a versiones previas.
- **Configuración Zernio pendiente:** no se cargaron `ZERNIO_API_KEY` ni `ZERNIO_WEBHOOK_SECRET` en staging. Cuando se autorice la prueba real, los valores se cargan en Secret Manager/Cloud Run (no en `.tmp/cloudrun-env.yaml` ni en Git), y la conexión del tenant en `app.channel_connections` debe tener `external_account_id` de Zernio y `status='active'`. El webhook de Zernio debe apuntar a `https://gradia-chat-backend-893518776041.us-east5.run.app/webhooks/zernio` con evento `message.received` y el mismo secreto.
- **Límite de la fase:** el webhook persiste evento/contacto/conversación/mensaje/turno/job durable; todavía no existe ejecutor de `process_turn`, Send Gate ni envío de respuestas, por lo que configurar Zernio ahora solo dejaría mensajes entrantes en la bandeja, sin respuesta automática.

## Verificación ejecutada

- `GET /health` del backend: `200 {"status":"ok"}`.
- Frontend `https://gradia-chat-web.pages.dev`: `200`, título `gradIA chat`.
- Preflight CORS desde `https://gradia-chat-web.pages.dev`: `204` con `Access-Control-Allow-Origin` correcto.
- API remota con JWT real de Supabase staging:
  - sin token: `401`;
  - credenciales inválidas: rechazadas por Auth;
  - `admin.alpha@gradia.test`: negocio Alfa, conexión deshabilitada y sin `credential_ref` en la respuesta; un `tenantId` manipulado en query no cambia el tenant resuelto;
  - `operator.alpha@gradia.test`: `403` en `/api/connection` y `/api/tenant/members`;
  - `admin.beta@gradia.test`: negocio Beta, distinto de Alfa;
  - `superadmin@gradia.test`: `200` con 2 tenants de plataforma y `403` en `/api/tenant`, `/api/assistant` y `/api/connection`.
- Consulta directa con rol `gradia_runtime`: `rolsuper=false`, `rolbypassrls=false`; sin `app.tenant_id` ve 0 tenants; con Alfa ve 1 tenant y 2 miembros; con Beta ve 1 tenant y 2 miembros; `app_internal.schema_migrations` queda bloqueado con `42501`.
- Persistencia: tras desplegar una nueva revisión de Cloud Run (`gradia-chat-backend-00003-6px`), las cuentas, los dos negocios y los datos sintéticos siguieron disponibles y las mismas comprobaciones de API volvieron a pasar.
- Pruebas locales ejecutadas tras añadir los cambios de despliegue: `npm test` 23/23, `npm run typecheck`, `npm run build`, `npm run test:integration` 20/20 y `npm run test:val04` 11/11; `npm audit` 0 vulnerabilidades.

## Límites y costos

- Datos y cuentas exclusivamente sintéticos; no hay tráfico real ni Zernio/WhatsApp conectado.
- No se ejecutó E2E con navegador real (solo verificación HTTP/API y build del frontend); no se probó carga, caos ni concurrencia distribuida.
- Supabase: plan Free del proyecto staging. GCP: cuenta de facturación del responsable vinculada al proyecto `gradia-chat-staging`; Cloud Run escala a cero con máximo 2 instancias y Artifact Registry conserva las imágenes `v1` (A01), `v2` (A02), `v3` (A03), `v4` (A04), `v5` (A05 previo), `v6` (A05 corregido + A06), `v7` (A05/A06 + corrección de precios), `v8` (backend BL-A07) y `v9` (primera fase BL-A08). **No se configuraron alertas de presupuesto en esta sesión**; revisar consumo en la consola antes de agregar más servicios.
- No borrar ni modificar los recursos remotos sin autorización del responsable. `mastra-whatsapp-poc` y sus recursos no se modificaron.
