# Handoff de desarrollo — gradIA chat

- **Actualizado:** 2026-12-18
- **Agente / sesión:** OpenCode — despliegue del frontend A07 en Cloudflare Pages e inicio local de BL-A08 (recepción Zernio durable)
- **Etapa / BL actual:** BL-A07 `Pendiente de validación` (backend `v8` y frontend Pages desplegados; falta E2E navegador); BL-A08 `En curso` en local (primera fase: contrato Zernio, webhook autenticado, persistencia idempotente y jobs durables); BL-A08 sin commit/push/despliegue
- **Rama y último commit relevante:** `main` · publicados en `origin/main` hasta `417e44d` (`docs(a07): registra commits, despliegue v8 y verificación de bandeja`); los cambios de BL-A08 y la documentación de esta sesión están en el working tree sin commit
- **Estado del working tree:** no limpio; cambios locales de BL-A08 (migración M05 local, config Zernio, adaptador, webhook, servicio, tests y docs) sin commit ni push
- **Estado del trabajo:** BL-A01 `Aceptado`; D-01 aprobada como M2 e implementada/corregida en A05 (`readOnly:true`); BL-A02/A03/A04 `Pendiente de validación`; BL-A05/BL-A06 `Pendiente de validación` (staging backend `v8`; faltan revisión, LLM real y Evals); **BL-A07 `Pendiente de validación`** (backend `v8` y frontend Pages `d516c8eb` desplegados; falta E2E navegador); **BL-A08 `En curso`** (solo primera fase local; faltan ejecutor de turnos, Send Gate, envío/reconciliación, migración 08 en remoto y prueba real Zernio); BL-A09 no iniciado

## Objetivo de la sesión

- Desplegar el frontend de BL-A07 en Cloudflare Pages para que la bandeja mínima quede visible en staging.
- Iniciar BL-A08 tomando como referencia técnica el contrato Zernio observado en `D:\git\ai\02_clients\sensespsicologos\senses-agente-ia`, evaluando su valor para la arquitectura actual.
- Dejar documentado dónde se ingresan los valores de configuración de Zernio.

No se ejecutaron mensajes reales Zernio, LLM reales, Evals pagadas ni datos reales; no se implementaron GitHub Actions ni BL-A09.

## Completado y estado verificable

- **Frontend BL-A07 en staging:** build con `VITE_SUPABASE_URL`/`VITE_SUPABASE_ANON_KEY` de staging y `VITE_API_BASE_URL=https://gradia-chat-backend-893518776041.us-east5.run.app`; publicado en Cloudflare Pages deployment `https://d516c8eb.gradia-chat-web.pages.dev` y alias `https://gradia-chat-web.pages.dev` sirviendo `assets/index-D-v2lw7T.js`. Backend staging sigue `backend:v8`, revisión `gradia-chat-backend-00010-95m`.
- **Evaluación de la referencia Zernio:** aporta valor como contrato técnico (no como arquitectura a copiar):
  - Útil y adaptado: path de envío `POST {base}/v1/inbox/conversations/{conversationId}/messages` con `Authorization: Bearer`, cuerpo `{message,text,accountId?}`; verificación HMAC-SHA256 sobre el cuerpo crudo con encabezados `x-zernio-signature`/`x-signature`/`x-hub-signature-256` y prefijo opcional `sha256=`; evento `message.received` y alias; campos de `accountId`, `conversationId`, texto y remitente; separación cuenta/conversación; advertencia de `User-Agent` para evitar 400 vacío de WAF; idea de ventana WhatsApp de 24h.
  - No copiado: Cloudflare Workers/Durable Objects, arquitectura multichannel (Telegram/Twilio/ManyChat/Meta), IA/panel/reglas Senses, adjuntos de audio/imagen (B03), seguimiento comercial y crons. En particular, la referencia omite verificación de firma si falta el secreto; nuestro adaptador es **fail-closed**.
- **BL-A08 primera fase local (sin commit/push/despliegue):**
  - Migración local `supabase/migrations/20261218000001_m05_channel_events_jobs.sql` aplicada solo en local: tabla `app.channel_events` con RLS/grants y revocación de roles Data API; `app.jobs` extendido para `process_turn`/`send_message` con referencias a conversación/turno/mensaje y checks; función `app.resolve_zernio_connection(account_id)` con ejecución otorgada solo a `gradia_runtime`.
  - `modules/channels/zernio-adapter.ts`: firma HMAC fail-closed con comparación en tiempo constante; parser normalizado de `message.received` (formas planas/anidadas de la referencia); `sendZernioTextMessage` con `User-Agent` y contrato de envío.
  - `modules/channels/zernio-webhook-service.ts`: resuelve la conexión activa Zernio por `external_account_id`; dentro de una transacción con contexto de tenant y RLS registra `channel_events`, contacto/conversación, mensaje inbound `received`, turno `pending` y job durable `process_turn:<turnId>`; deduplica reintentos por `(tenant_id, connection_id, event_key)`; ignora eventos no-mensaje, cuentas desconocidas o conexiones inactivas; no persiste nada si falla la transacción.
  - `http/webhooks/zernio-routes.ts` y `http/app.ts`/`bootstrap.ts`: `GET /webhooks/zernio` responde `ok`; `POST /webhooks/zernio` valida firma antes de parsear, responde `200` tras commit durable/duplicado/ignorado, `403` firma inválida, `400` JSON inválido y `503` si falta `ZERNIO_WEBHOOK_SECRET`. Montado fuera de `/api/*` (sin JWT de usuario).
  - `config/config.ts`: configuración opcional `ZERNIO_API_KEY`, `ZERNIO_WEBHOOK_SECRET`, `ZERNIO_API_BASE_URL` (default `https://zernio.com/api`; https obligatorio salvo local).
  - `conversation-repository.ts`: `getOrCreateContactRepository` acepta y conserva `display_name` y `phone_e164` validado del remitente Zernio.
  - Pruebas: `zernio-adapter.test.ts` (firma, parseo, envío), `config.test.ts` (configuración Zernio) y `zernio-webhook.integration.test.ts` (firma/JSON/eventos ignorados/config ausente; persistencia evento/contacto/conversación/mensaje/turno/job; duplicado sin cambios; dos mensajes con orden local; cuenta desconocida y conexión inactiva sin escribir).

## Pendiente / bloqueos / riesgos

- **BL-A08 primera fase sin commit/push/despliegue:** la migración `20261218000001` solo está aplicada en local; staging sigue en 7 migraciones y backend `v8` sin `/webhooks/zernio`. No ejecutar migración remota ni desplegar `v9` sin autorización explícita.
- **BL-A08 aún no completa el recorrido:** falta implementar/decidir ejecutor durable de `process_turn`, integración del `ConversationEngine` en runtime (hoy no está conectado al servidor HTTP y no hay proveedor LLM real configurado), Send Gate, envío/reintentos/reconciliación con Zernio, estados `accepted/failed/uncertain`, actualización de `recentOfferRefs` solo con `accepted`, y cierre de las condiciones A08 de fencing/lease y aislamiento nativo. La prueba real con Zernio requiere esas piezas y autorización de credenciales/numero/destinatario.
- **Decisión de ejecución durable:** VAL-07/D-03 sigue pendiente; no se creó Cloud Tasks/Scheduler ni worker persistente. El webhook solo encola `process_turn` durablemente.
- **BL-A07:** falta E2E con navegador real de la bandeja; backend/frontend desplegados y API verificada.
- **Zernio configuración:** valores en `.env.local`/`.env.staging.local` para CLI local y en Secret Manager/Cloud Run para staging; el `external_account_id` de la conexión de cada tenant vive en `app.channel_connections` (Supabase), no en `.env` global. No hay formulario C06.
- **Aceptación/LLM/Evals:** BL-A05/A06/A07/A08 pendientes de revisión; LLM real/Evals y D-05 real de embeddings siguen pendientes antes de A09/piloto.
- **Otros:** VAL-01–VAL-11 siguen `Pendiente`; no se ejecutaron carga, backup/restore ni producción.

## Pruebas y evidencia

Entorno local: Node `v24.22.1`, npm `11.19.1`, PostgreSQL local `17.12`, Supabase local, pgvector `0.8.2`; sin llamadas externas.

- `npm run migrate:local` — aplicada `20261218000001_m05_channel_events_jobs.sql` en local (8 migraciones en ledger local); no aplicada en staging.
- `npm test` — **60/60** pruebas unitarias/contrato en 11 archivos.
- `npm run typecheck` — backend y frontend correctos.
- `npm run test:integration` — **66/66** pruebas en 8 archivos (incluye 3 de `zernio-webhook.integration.test.ts`); `--no-file-parallelism`.
- `npm run test:val04` — **11/11**.
- `npm run build` — backend y frontend correctos.
- `npm audit --audit-level=moderate` — **0 vulnerabilidades**.
- Staging frontend: `https://gradia-chat-web.pages.dev/` `200` sirviendo `assets/index-D-v2lw7T.js`; backend `v8` health `200`; API A07 verificada; sin A08 desplegado.
- Pruebas omitidas: E2E navegador A07, webhook/firma Zernio real, envío real, Evals/LLM real, carga y concurrencia distribuida, backup/restore y producción.

## Siguiente acción concreta

Revisar y autorizar: (1) commit/push de la primera fase A08 y/o su despliegue en staging con migración 08 e imagen siguiente; (2) implementación del ejecutor de turnos + Send Gate + envío Zernio (y decisión sobre mecanismo durable si se requiere Cloud Tasks/Scheduler); (3) E2E de navegador de A07. Para la prueba real Zernio se requieren credenciales en Secret Manager/`.env.staging.local`, conexión `app.channel_connections` con `external_account_id` y estado `active`, webhook configurado en Zernio y número/destinatario de prueba autorizados.

## Referencias y autorizaciones

- Referencia técnica Zernio: `D:\git\ai\02_clients\sensespsicologos\senses-agente-ia` (`src/channels/zernio.ts`, `src/index.ts`, `docs/tutorial-deploy-bot.md`, `docs/traslado-numero-zernio-20261206.md`), solo lectura; no se modificó.
- `docs/product/MVP_BACKLOG.md` BL-A07/BL-A08; `docs/design/IMPLEMENTATION_PLAN.md` A07–A08; `docs/operations/STAGING_A01.md`; `docs/decisions/D-01-historial-efectivo-m2.md`; `docs/validation/TECHNICAL_REVIEW.md`.
- **Autorización vigente:** el responsable autorizó desplegar BL-A07 en staging (frontend Pages) e iniciar BL-A08 en local usando la referencia Zernio; no se autorizó commit/push de A08, migración 08 en staging, despliegue de backend A08, mensajes reales Zernio, LLM/Evals pagadas, datos reales, GitHub Actions, BL-A09, recursos nuevos ni producción.
