# Handoff de desarrollo — gradIA chat

- **Actualizado:** 2026-12-20
- **Agente / sesión:** Codex, BL-A09 publicación por propósito y verificación GC45 R16.
- **Etapa / BL actual:** A09 y A08 en curso. A01 aceptado. A02–A07 pendientes de validación. Puerta A abierta.
- **Rama y último commit relevante:** `main`, último commit técnico `8e126ce`. Base A09 publicada en cinco commits de propósito hasta `776d373`. Memoria `edb9acb`, tono `962bc19`, adaptador `3991d42` y prueba local D-05 `711829f`. Base remota anterior A08 `4c465c1`.
- **Estado del working tree:** Golden 04 y 05 publicados hasta `0004474`. Prueba R16 y cierre documental en commits separados, sin cambios locales pendientes al publicar. Sin despliegue, cambios en staging ni WhatsApp real.

## Continuación para el siguiente agente · 2026-12-20

- El responsable autorizó publicar por propósito y comprobar GC45 con LLM real. Se publicaron guarda `39a180b`, instrucciones v8 `2c9711d`, motor `067350f`, regresiones `4b39e70`, evaluaciones `406606d` e informes `0004474`. Ejecutor GC45 `8e126ce`.
- [R16 individual](../validation/BL-A09_GOLDEN_05_GC45.md) pasó 4/4. El intérprete devolvió recomendación y preferencia en vez de selección. El servidor validó la declaración explícita y Mastra aplicó la elección. Se corrigieron modalidad y servicio. Al recrear servicios se conservaron Consulta regular, 85 PEN y presencial sin otra mutación. Una pasada, canal simulado, sin consultas RAG en estos turnos. [Matriz AI-01–06](../validation/BL-A09_AI_01_06.md). Sigue pendiente el reinicio integral del backend con LLM real.
- R16 costó USD 0,003037850 por 15 llamadas. Acumulado USD 0,145789795 de 2, con USD 0,000054260 de embeddings. Saldo USD 1,854210205. Sin inferencias pendientes. No reutilizar el número de ronda ni borrar los bloqueos. Conservar el registro temporal local de Golden 05. `node evaluations/runners/a09-report.mjs 05-gc45` reproduce el informe sin inferencia.
- Pruebas locales `npm test` 76/76, `npm run test:integration` 88 aprobadas y una omitida por diseño. `npm run typecheck` correcto. Ocho informes reproducibles offline. Se verificaron cero vectores de D-05 y cero negocios Horizonte tras la prueba. Sin despliegue ni cambios en el laboratorio.

## Golden 05 · 2026-12-20

- Autorizadas las cinco recomendaciones. Evaluación local con a09.v8, Mastra, OpenRouter y PgVector. [R12–14](../validation/BL-A09_GOLDEN_05.md) con 39 respuestas, un rechazo y tres omisiones. [R15](../validation/BL-A09_GOLDEN_05_CHECK.md) con 11 respuestas, GC07 y GC06 correctos, GC45 con dos alertas. Se corrigieron la restricción declarada de GC12, la consulta de dos ofertas, una asociación de precio y el control de videollamada. La selección literal ajustada tras R15 solo se validó con regresiones deterministas. Ver [análisis](../validation/BL-A09_LOCAL.md).
- [AI-01 a AI-06](../validation/BL-A09_AI_01_06.md). El responsable valoró favorablemente GC12-3 y GC32-1 y confirmó media mínima 4/5 por dimensión y revisión de notas ≤2. R12–14 naturalidad 3,43 y estilo 3,14 en siete dictámenes válidos. GC32 tuvo dictamen dividido. A09 continúa en curso.
- USD 0,032794700 en 152 llamadas, USD 0,142751945 acumulados de 2. Lote terminado, sin inferencias pendientes. Índice D-05 y tenants sintéticos Horizonte vacíos tras la prueba. Sin WhatsApp real, despliegue ni cambios del laboratorio.
- Pruebas locales `npm test` 76/76, `npm run test:integration` 88 aprobadas y una omitida por diseño. Lectura de selección y preferencia desde proceso Node independiente, prueba de vigencia completa de un mismo documento. `npm run typecheck` y `npm run build` correctos y siete informes reproducibles offline.

## Golden 04 · 2026-12-20

- Lote autorizado por el responsable, ejecutado una vez en local. [Informe por turno](../validation/BL-A09_GOLDEN_04.md) y [análisis](../validation/BL-A09_LOCAL.md). Cuatro documentos sintéticos y catálogo Horizonte. Canal simulado. Verificados cero vectores en el índice D-05 y cero tenants Centro Horizonte tras la limpieza.
- 43/43 respuestas. R9 falló controles en GC07-2 (sinónimo válido) y GC12-3 (restricción sin persistir). R10 y R11 pasaron, incluidos dos diálogos originales de ocho turnos. Revisar la recuperación parcial de GC06 y naturalidad de GC32. Nueve dictámenes. 126 llamadas, USD 0,027650365 adicionales y USD 0,109957245 acumulados de USD 2. Ninguna llamada pendiente ni programada.
- `npm test` 73/73, `npm run test:integration` 86 aprobadas y una omitida por diseño, `npm run typecheck` y `npm run build` correctos. Los cuatro informes históricos se reproducen offline. La evidencia pagada es independiente de la suite determinista.

## Memoria, instrucciones y embeddings reales (2026-12-20)

- Se filtra evidencia antes de escribir Working Memory y estado comercial. La regresión GC12/GC27 conserva una restricción de domingo por la mañana tras recrear servicios y evita que una comparación la sobrescriba. La resolución de día se limita al mensaje de usuario previo con un día único. El prompt `a09.v7` distingue explorar y elegir, evita reiteraciones y orienta la respuesta ante datos ausentes. No se volvió a puntuar con juez.
- [D-05 local](../decisions/D-05-embeddings-openrouter-a09.md) aprobada expresamente para `openai/text-embedding-3-small` y USD 0,10 dentro de los USD 2. [Prueba y costos](../validation/D-05_LOCAL.md). Corpus sintético basado en conceptos de tres documentos de Senses, índice separado de 1536 dimensiones, corte provisional 0,45. La prueba con 0,36 produjo una respuesta irrelevante tras desactivación. Con 0,45 pasaron los tres turnos. Se excluyó una consulta válida en el análisis de 18 consultas. El generador fue determinista. Sin cambio de entorno predeterminado. USD 0,00001530 adicionales, total USD 0,08230688. Lote concluido.
- `npm test` 73/73, `npm run test:integration` 86 aprobadas con una prueba de pago omitida por diseño, `npm run typecheck` y `npm run build` correctos. Las pruebas facturables se ejecutaron por separado. Detalles en [A09 local](../validation/BL-A09_LOCAL.md).

## Revisión A09 (2026-12-20)

Verificados registros de consumo y cuatro informes reproducibles sin inferencia. Corregida la atribución del precio de una oferta activa a una opción no autorizada tras punto y coma. Las 27 respuestas guardadas de R7/R8 superan la guarda actual en revisión offline. [Evidencia y límites](../validation/BL-A09_LOCAL.md). Cambios locales sin commit. Sin despliegue ni gasto adicional.

## Continuación A09 (2026-12-19)

- **Objetivo:** corregir autorización de selección, ejecución de tools/pasos, falsos positivos de precios, instrucciones/naturalidad; repetir las cinco Golden y ampliar cobertura con GC06/GC22/GC25/GC32.
- **Completado verificable:** selección limitada a la oferta elegida con tool vinculada por servidor y segundo paso reservado a texto; resolución de referencia contextual con oferta única en foco; guardas con limpieza de marcadores de énfasis, continuidad tras `;` y sujeto previo único sin relajar oferta–importe–moneda; prompt `a09.v6` en texto plano. Pruebas deterministas: `npm test` 67/67, `npm run test:integration` 85/85, `npm run test:a09` 1/1, `npm run typecheck` y `npm run build` correctos.
- **Evidencia pagada y límites:** [Golden 02](../validation/BL-A09_GOLDEN_02.md) rondas 1–5 (79 intentados, 76 respuestas, 3 fallos, 6 omitidos; USD 0,045157640), [extra](../validation/BL-A09_GOLDEN_EXTRA.md) R6 con fallo de guarda en GC06-1 y R8 10/10 sin fallos, y [Golden 03](../validation/BL-A09_GOLDEN_03.md) R7 17/17 sin fallos. Detalle, dictámenes y correcciones en [BL-A09_LOCAL.md](../validation/BL-A09_LOCAL.md). Acumulado Golden 01+02/extra/03: USD 0,082291580 de tope USD 2; 327 llamadas. Sin llamadas pendientes ni programadas. Los informes se generaron offline; no se repitieron llamadas para reportes.
- **Pendientes/riesgos:** A09 sigue `En curso` y no cierra puerta A. Persisten debilidades de naturalidad/continuidad (p. ej. GC12-3 malinterpreta «Solo puedo ese día»; respuestas escuetas o repetitivas; GC27-3 guardó una preferencia desde una pregunta). AI-05 solo tiene evidencia parcial; AI-01–06 sin cierre integral; D-05 y E2E remoto siguen pendientes. No se modificó staging, laboratorio, WhatsApp real ni datos reales.

## Resultado Golden 01 (2026-12-19)

- **A09 Golden 01 ejecutado.** El responsable autorizó este lote con tope USD 2 y Golden del laboratorio como fuente oficial. [Resultados y límites](../validation/BL-A09_LOCAL.md) y [diálogos por turno](../validation/BL-A09_GOLDEN_01.md). 15 hilos, 40 turnos intentados, 34 respuestas, seis fallos y 11 omitidos. 73 llamadas GPT-6 Luna y dos juicios Haiku 5.5. USD 0,0161291 según OpenRouter. R1 con 14 aclaraciones genéricas. R2 y R3 con instrucciones de búsqueda ajustadas. Selección sin consentimiento en consultas, agotamiento de pasos de herramientas, precios correctos bloqueados y respuesta de crisis repetida. No cerrar A09. Regresión local 64/64 unitarias y contrato, 81/81 integración y seguridad. Sin cambios en staging ni en el laboratorio.

- **A08.** [Prueba y revisión](../operations/STAGING_A08.md). Staging v12, `gradia-chat-backend-00017-duy` al 100 %. Caída del proceso de prueba tras reclamar el trabajo, recuperación automática, cuatro turnos con una respuesta simulada cada uno y ocho trabajos completados. Máximo observado de tres conexiones runtime en 107 muestras. Se corrigieron paginación numérica y eventos distintos para un mismo mensaje. Verificación final de health y GET webhook 200, dos rutas internas con token inválido 403 y cuatro barridos consecutivos sin fallos. Canal y asistente de prueba desactivados. Tasks y Scheduler siguen activos con posibles cargos. Faltan carga sostenida, presupuesto medido, validación remota de escritor vencido, decisión de aislamiento nativo y E2E real de canal.
- **A09.** [Caso Horizonte](../validation/BL-A09_LOCAL.md). Siete turnos locales, datos sintéticos inspirados en Senses, Mastra y PgVector reales con modelos y embeddings deterministas. `npm run test:a09` pasó con diálogo inspeccionado. `npm test` 64/64 y `npm run test:integration` 81/81. `npm run typecheck` correcto en backend y frontend. La regresión Horizonte no usa inferencia pagada ni WhatsApp real. El cambio de redacción del modelo determinista solo existe en local.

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

El responsable aplazó la prueba manual con Zernio o herramienta de desarrollo hasta después de las Evals. Posteriormente se autorizó iniciar A09 con un dataset sintético inspirado en Senses. No se creó una API de prueba ni se usaron proveedores de pago.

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

Proponer al responsable el trabajo de naturalidad y estilo antes de Golden 06. Revisar L01 («Perfecto» repetido), GC32 (límite y orientación) y GC45 R16 (tono administrativo). Mantener el criterio ratificado de media ≥4/5 en cada dimensión y revisión de todo valor ≤2. La valoración humana cubrió solo GC12-3 y GC32-1. Preparar una valoración única del juez por conversación y repeticiones de casos críticos con presupuesto acumulado. Golden 06 y nuevas llamadas facturables requieren autorización. Mantener abiertas AI-01–06 y las verificaciones de A08. Para staging hacen falta un plan de reindexación y reversión y autorización del despliegue. Para datos reales falta revisar privacidad y condiciones del proveedor.

## Referencias y autorizaciones

- Referencia técnica Zernio (solo lectura, sin modificar): `D:\git\ai\02_clients\sensespsicologos\senses-agente-ia` (`src/channels/zernio.ts`, `src/index.ts`, `docs/tutorial-deploy-bot.md`, `docs/traslado-numero-zernio-20261206.md`).
- `docs/product/MVP_BACKLOG.md` BL-A07/BL-A08/BL-A09; `docs/design/IMPLEMENTATION_PLAN.md` A07–A09; `docs/operations/STAGING_A01.md`; `docs/decisions/D-01-historial-efectivo-m2.md`; `docs/validation/TECHNICAL_REVIEW.md`; `docs/validation/BL-A09_LOCAL.md`, `BL-A09_GOLDEN_01.md`, `BL-A09_GOLDEN_02.md`, `BL-A09_GOLDEN_EXTRA.md`, `BL-A09_GOLDEN_03.md`.
- **Autorización de la continuación A09 (2026-12-19):** el responsable indicó proceder con los seis puntos de la recomendación (autorización de selección, tools/pasos, guardas de precios, instrucciones/naturalidad, repetición de Golden y ampliación GC06/GC22/GC25/GC32), manteniendo el tope acumulado de USD 2 y sin commit, despliegue, staging, datos reales ni WhatsApp real. Fuente oficial de escenarios: `GOLDEN_CONVERSATIONS.md` del laboratorio en solo lectura.
- **Autorización de la sesión anterior (2026-12-18):** el responsable autorizó desplegar BL-A07 en staging, iniciar BL-A08 con la referencia Zernio, commit/push de esta primera fase, aplicar la migración 08 en staging y desplegar la imagen. **No** se autorizó configurar secretos/mensajes reales Zernio, implementar aún Cloud Tasks/Scheduler, LLM/Evals pagadas, datos reales, GitHub Actions, BL-A09, producción ni modificar la referencia.
