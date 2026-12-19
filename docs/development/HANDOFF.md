# Handoff de desarrollo — gradIA chat

- **Actualizado:** 2026-12-19
- **Agente / sesión:** Codex — BL-A08, integración real de D-03 en staging (VAL-07).
- **Etapa / BL actual:** BL-A08 `En curso`. Tasks y Scheduler activos en staging con entrada sintética y salida simulada.
- **Rama y último commit relevante:** `main`, D-03 en `42b6772` (ejecución), `35eec01` (Google/OIDC) y `7513cba` (integración de staging).
- **Estado del working tree:** desarrollo D-03 versionado por propósito. El responsable autorizó publicación, prueba de recuperación y concurrencia acotada, revisión de A08 e inicio de A09.
- **Estado del trabajo:** BL-A01 `Aceptado`; D-01 aprobada como M2 e implementada/corregida en A05 (`readOnly:true`); BL-A02/A03/A04 `Pendiente de validación`; BL-A05/BL-A06 `Pendiente de validación` (staging `v10`; faltan revisión, LLM real y Evals); BL-A07 `Pendiente de validación` (backend `v10` y frontend Pages A07 desplegados; falta E2E navegador); BL-A08 `En curso` (recepción durable Zernio en staging `v10`, ejecutor, Send Gate y recuperación con Google verificados en staging, pendientes carga, aislamiento y E2E real); BL-A09 no iniciado

## D-03 desplegada en staging (2026-12-19)

El responsable autorizó la integración de infraestructura real de A08. [Inventario, evidencia y reversión](../operations/STAGING_A08.md). Migración 09 aplicada, nueve versiones en staging. Revisión `gradia-chat-backend-00013-gij` al 100 %. Cloud Tasks y Scheduler activos en us-east4 con OIDC y cuentas separadas. Dos entradas de prueba, cuatro trabajos completados una vez, incluida recuperación automática tras fallo de publicación inducido. El historial devolvió 200 a Alfa y 404 a Beta. Cuenta y asistente sintéticos restituidos a desactivados. Modelos deterministas y salida simulada. No hubo mensajes reales ni Evals pagadas. Las tareas programadas siguen activas y pueden generar cargos. Pasaron 64 pruebas unitarias/contrato, 79 de integración/seguridad, typecheck, build y regresión API. La infraestructura se desplegó con la autorización posterior a la fase local.

## D-03 aprobada e implementada en local (2026-12-19)

El responsable aprobó [Cloud Tasks y Cloud Scheduler](../decisions/D-03-ejecucion-durable.md) y autorizó iniciar solo la fase local. Quedaron conectados webhook, ejecutor compartido y recuperación por destino bajo RLS. [Evidencia y límites](../validation/BL-A08_LOCAL.md). El transporte y la autenticación de Google están simulados por inyección en pruebas. El servidor normal mantiene deshabilitadas las rutas internas. Pasaron `npm run test:d03`, 62/62 pruebas unitarias y de contrato, 79/79 de integración y seguridad, typecheck y build. Sin cambios de esquema ni staging.

## Migración 09 del Send Gate (2026-12-19)

El responsable autorizó migración y pruebas solo en local. Se aplicó `20261219000001_m05_dispatch_revision.sql` y se verificó el ledger con nueve versiones. La revisión de fuentes se captura al reclamar o recuperar un turno. Reemplaza los filtros por fecha y la coordinación provisional de conocimiento. Se comprobó el bloqueo de SQL directo durante HTTP simulado y el rechazo de candidatos sin revisión. [Evidencia y límites](../validation/BL-A08_LOCAL.md). Pasaron 62/62 pruebas unitarias y de contrato, 78/78 de integración y seguridad, typecheck y build. Staging conserva las ocho migraciones anteriores, sin cambios en esta sesión.

## Send Gate antes de la migración 09 (2026-12-19)

Se reforzaron la propiedad del trabajo y las comprobaciones tras esperas. Las escrituras del servicio de conocimiento se coordinan por negocio con el envío. La publicación o retirada de una revisión lista invalida respuestas pendientes mediante la revisión del asistente. La prueba local confirmó cancelaciones sin HTTP, expiración del lease en espera, conciliación sin reenvío y acceso independiente de Beta. Pasaron 62/62 pruebas unitarias y de contrato, 77/77 de integración y seguridad, typecheck y build. [Evidencia, ajuste de la prueba de búsqueda y límites](../validation/BL-A08_LOCAL.md). Se reprodujo que SQL administrativo sin coordinación puede modificar fuentes durante el envío. No se cambió el esquema ni se ejecutó HTTP externo.

## Fencing nativo de Working Memory (2026-12-19)

Se reprodujo la escritura de un ejecutor sustituido tras perder la conexión que bloqueaba la conversación. Se corrigió con RunFence nativo por hilo al reclamar el turno y comprobación atómica en la creación y modificación de metadatos de Mastra. [Prueba, límites y reproducción](../validation/BL-A08_LOCAL.md). Pruebas focalizadas 2/2, unitarias y contrato 62/62, integración y seguridad 76/76, typecheck y build correctos. En una corrida intermedia falló una aserción de búsqueda con token aleatorio que recuperó una FAQ ajena al caso. Se fijó el token de prueba y se agregó una verificación directa de ausencia de vectores del documento fallido. Sin cambios en esquema, roles ni staging.

## Aislamiento provisional (2026-12-19)

El responsable aprobó conservar RLS en tablas propias y aplazar su adopción en Mastra/PgVector. Se reforzaron la propiedad del hilo y el recurso, la validación de turno y la comprobación del texto recuperado contra el documento bajo RLS. [Decisión, límites y evidencia](../decisions/BL-A08-aislamiento-nativo.md). Pasaron 62 pruebas unitarias y de contrato, 74 de integración y seguridad y la compilación. No se modificaron permisos, esquemas ni staging. Queda pendiente demostrar la equivalencia ante acceso directo, medir carga y revisar antes de datos reales.

## Prueba de RLS en conexiones nativas (2026-12-19)

El responsable autorizó publicar los cambios existentes y explorar localmente la compatibilidad, sin adoptar RLS todavía. [Evidencia y comandos](../validation/BL-A08_RLS_SPIKE.md). Contexto fijo por pool verificado con los dos adaptadores. La transacción de dominio no transmite su tenant a otros pools. Se retiró el esquema de prueba y no se cambió el producto. Se conserva la prueba para comparar costos y compatibilidad con el pooler en la revisión definitiva. Continúan pendientes VAL-02 y el resto de condiciones de A08.

## Ejecución local A08 (2026-12-19)

Objetivo cumplido en local desde webhook firmado sintético hasta respuesta persistida, despacho simulado y conciliación. Ver [evidencia y límites](../validation/BL-A08_LOCAL.md). El módulo `application/channel-worker.ts` se compila por separado y ejecuta un trabajo por llamada, sin activar envíos en el servidor HTTP. Se probaron dos instancias, recuperación de lease, timeout sin reenvío, referencias de ofertas aceptadas y barrera de desactivación.

El responsable aplazó la prueba manual con Zernio o herramienta de desarrollo hasta después de las Evals. Esperar su indicación para iniciar A09, preparar el dataset sintético inspirado en Senses y evaluar conversaciones de varios turnos. No se creó una API de prueba ni se usaron proveedores de pago.

## Acceso A07 (2026-12-19)

Objetivo: investigar network_error en el dominio estable. Node 24.22.1 con Chrome 158.0.8127.108 (headless, perfil temporal, CDP) en https://gradia-chat-web.pages.dev, staging v9. Para reproducir, iniciar sesión con el administrador sintético Alfa de staging y comprobar rol y bandeja. Supabase Auth y GET /api/session, /api/tenant, /api/assistant, /api/connection y /api/conversations respondieron 200. Se mostraron Administrador del negocio y Conversaciones. El fallo original no se reprodujo. Si reaparece, identificar ruta y error del navegador sin capturar tokens. El dominio alternativo de despliegue carece de permiso CORS y no fue el utilizado.

Prueba parcial. Faltan detalle, paginación y estados de entrega en navegador. Sin repetir suites ni desplegar.

El responsable confirmó acceso al panel y autorizó usar una selección de información de negocio de senses_bot_db para crear datos sintéticos. Wrangler d1 list y d1 execute (solo esquema) identificaron kb_docs, commercial_offers y settings como candidatas. Verificar campos y seleccionar únicamente contenido comercial público, sin datos personales, secretos, conversaciones ni registros de clientes. No se importó contenido. Posponer consumo de IA de pago hasta completar la implementación local A08 y concretar proveedor, límites y momento de prueba. No se autorizó envío real ni nueva infraestructura.

## Objetivo de la sesión anterior (2026-12-18)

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

- **BL-A08 continúa En curso.** Falta validar y aprobar la equivalencia definitiva para Mastra/PgVector, repetir la validación de fencing en staging y medir la contención por negocio bajo escrituras masivas. Queda aplazado el E2E real. Staging no envía WhatsApp.
- **Secretos Zernio vinculados (2026-12-19):** gcloud secrets list y run services describe confirmaron ambas referencias en Cloud Run, ya presentes en la revisión anterior gradia-chat-backend-00012-pzf. En v10 se verificó firma sintética sin envío al proveedor. Para CLI local/staging van en `.env.local`/`.env.staging.local`. La conexión de cada tenant en `app.channel_connections` necesita `external_account_id` de Zernio y `status='active'`. El webhook de Zernio debe usar `https://gradia-chat-backend-893518776041.us-east5.run.app/webhooks/zernio`, evento `message.received` y el mismo secreto.
- **Ejecución durable (VAL-07/D-03):** circuito local y recuperación por Scheduler comprobados. Faltan reinicio real, contención y medición de costos.
- **BL-A07:** falta E2E con navegador real de la bandeja.
- **Aceptación/LLM/Evals:** BL-A05/A06/A07/A08 pendientes de revisión; LLM real/Evals y D-05 real de embeddings siguen pendientes antes de A09/piloto.
- **Otros:** VAL-01–VAL-11 siguen `Pendiente`; no se ejecutaron carga, backup/restore ni producción.

## Evidencia de la primera fase (2026-12-18)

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

Siguiente paso de VAL-07/08. Versionar los cambios de v10 cuando se autorice. Planificar prueba de reinicio y carga acotada con seguimiento de conexiones y costos. Mantener abiertas VAL-02/07/08. No cambiar esquema, roles, infraestructura ni staging sin autorización. A09 espera indicación explícita del responsable. El E2E remoto aplazado impide aceptar A08 y cerrar la puerta A aunque se puedan preparar las pruebas de A09 cuando se autoricen.

## Referencias y autorizaciones

- Referencia técnica Zernio (solo lectura, sin modificar): `D:\git\ai\02_clients\sensespsicologos\senses-agente-ia` (`src/channels/zernio.ts`, `src/index.ts`, `docs/tutorial-deploy-bot.md`, `docs/traslado-numero-zernio-20261206.md`).
- `docs/product/MVP_BACKLOG.md` BL-A07/BL-A08; `docs/design/IMPLEMENTATION_PLAN.md` A07–A08; `docs/operations/STAGING_A01.md`; `docs/decisions/D-01-historial-efectivo-m2.md`; `docs/validation/TECHNICAL_REVIEW.md`.
- **Autorización de la sesión anterior (2026-12-18):** el responsable autorizó desplegar BL-A07 en staging, iniciar BL-A08 con la referencia Zernio, commit/push de esta primera fase, aplicar la migración 08 en staging y desplegar la imagen. **No** se autorizó configurar secretos/mensajes reales Zernio, implementar aún Cloud Tasks/Scheduler, LLM/Evals pagadas, datos reales, GitHub Actions, BL-A09, producción ni modificar la referencia.
