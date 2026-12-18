# Handoff de desarrollo — gradIA chat

- **Actualizado:** 2026-12-18
- **Agente / sesión:** OpenCode — cierre de correcciones A05/A06, corrección de precios, despliegue en staging (`v7`) y verificación remota
- **Etapa / BL actual:** BL-A05 (correcciones M2/historial/fencing parcial de Working Memory y guarda de precios) y BL-A06 (Control Plane comercial básico y durable), ambos en staging `v7`; pendientes de revisión y validación con LLM real/Evals
- **Rama y último commit relevante:** `main` · commits publicados en `origin/main`: `dee67ad` (corrección A05), `b677db3` (persistencia/servicio A06), `72aa8fb` (integración A06 y correcciones del motor), `1b50c45` (documentación y condiciones A08), `c654b30` (registro del push), `5eef985` (documentación de staging `v6`) y `cc46ad1` (corrección de la guarda de precios); esta actualización de estado se publica en el commit de documentación que contiene este handoff
- **Estado del working tree:** limpio tras el commit de documentación de esta sesión; staging actualizado a `backend:v7` con la migración 07 aplicada, la corrección de precios desplegada y verificada
- **Estado del trabajo:** BL-A01 `Aceptado`; D-01 aprobada como M2 e implementada y corregida en A05 (`readOnly:true`); BL-A02/A03/A04 `Pendiente de validación` (backends en staging; efectos con A05/A06/A08 pendientes de validar); BL-A05 `Pendiente de validación` (correcciones y precio publicados y desplegados en staging `v7`; faltan revisión del responsable, LLM real y Evals); BL-A06 `Pendiente de validación` (publicado, migración 07 aplicada en staging y `v7` verificado; faltan revisión del responsable, LLM real y Evals); BL-A07 no iniciado

## Objetivo de la sesión

Cerrar la sesión correctiva de BL-A05/A06 y actualizar staging con la migración 07, la imagen `v6` y la corrección de precios en `v7`, sin crear recursos nuevos ni ampliar el alcance del MVP. Se ejecutó y verificó:

1. `readOnly: true` en Mastra Memory (D-01) para no autopersistir candidatos.
2. Recuperación de los 50 mensajes efectivos más recientes en orden ascendente.
3. Revalidación de turno/fence/lease antes de escribir Working Memory, con las condiciones de cierre de fencing completo documentadas para A08.
4. `recentOfferRefs` solo con ofertas efectivamente comunicadas y en su orden.
5. Validación de correspondencia oferta/importe/moneda en la guarda de precios.

No se implementaron GitHub Actions, no se inició BL-A07, no se modificó `mastra-whatsapp-poc` y no se ejecutaron Evals pagadas, LLM reales ni datos reales.

## Completado y estado verificable

- **Git:** los cambios de código, migración y documentación están publicados en `origin/main` (`dee67ad`, `b677db3`, `72aa8fb`, `1b50c45`, `c654b30`). El commit de documentación de staging que contiene este handoff también queda en `main`; el push se realizó según autorización.
- **Migración A06 aplicada en local y en staging:** `supabase/migrations/20261217000007_m04_commercial_control.sql` creó `app.commercial_state` y `app.commercial_actions` en staging mediante `$env:GRADIA_ENV_FILE = '.env.staging.local'; npm run migrate:local` (`Migraciones aplicadas: 1`). El ledger remoto contiene las siete versiones. No se editó ninguna migración aplicada.
- **Verificación remota de esquema/permisos A06:** tablas `app.commercial_state` y `app.commercial_actions` presentes; políticas RLS runtime `select/insert/update` y provisioner `all`; `gradia_runtime` con `SELECT` de tabla y permisos por columna acotados (inserta columnas permitidas y actualiza solo `status`, `reason_code`, `result_state_revision`, `completed_at`, `selected_item_id`, `selected_variant_id`, `preference_text`, `state_revision`); `has_column_privilege` de actualización `false` para `conversation_id`, `effect_key` y `tenant_id`; roles Data API `anon`, `authenticated` y `service_role` sin privilegios; consulta runtime sin `app.tenant_id` devuelve 0 filas (RLS default deny).
- **Imagen y Cloud Run `v6`:** imagen `backend:v6` publicada en `us-east5-docker.pkg.dev/gradia-chat-staging/gradia-chat/backend:v6` (digest `sha256:25359a12b0a1887f60c32a12efa7c345477b967b97eb435ff1cb885044461150`) y desplegada como revisión `gradia-chat-backend-00008-789` con 100 % del tráfico. Se conservaron recurso, configuración (1 vCPU, 512 MiB, min 0/max 2, concurrencia 5, timeout 120 s), cuenta de servicio `gradia-chat-run@gradia-chat-staging.iam.gserviceaccount.com`, secreto `DATABASE_URL=database-url:latest` y variables públicas existentes; no se crearon recursos nuevos.
- **Imagen y Cloud Run `v7` (corrección de precios):** imagen `backend:v7` publicada (digest `sha256:7a5a21f53e8836966e2ac3c996001e01326e728a7b6e571038208d06e223b6ac`) y desplegada como revisión `gradia-chat-backend-00009-ntf` con 100 % del tráfico, misma configuración y secreto; sin migración ni recursos nuevos. Health URL nueva `200` en cinco comprobaciones consecutivas, legacy `200`, frontend `200`; regresión API de staging equivalente a `v6`.
- **Health y frontend:** la primera petición a `https://gradia-chat-backend-893518776041.us-east5.run.app/health` tras el despliegue devolvió `503`; cinco reintentos posteriores y la URL legacy `https://gradia-chat-backend-o2mmjv2tta-ul.a.run.app/health` respondieron `200 {"status":"ok"}`. Frontend `https://gradia-chat-web.pages.dev/` respondió `200` sin cambios de UI.
- **Regresión API en staging (cuentas sintéticas):** sin token `401`; login inválido rechazado; `admin.alpha@gradia.test` con `/api/session`, `/api/tenant`, `/api/assistant` y `/api/connection` `200`, sin `credential` en la conexión y con `tenantId` manipulado resolviendo su propio tenant; `operator.alpha@gradia.test` `403` en `/api/connection` y `/api/tenant/members`; `admin.beta@gradia.test` con negocio Beta distinto; `superadmin@gradia.test` con 2 tenants y `403` en rutas privadas.
- **Correcciones de código A05/A06 verificadas en local:**
  - `native-memory.ts` con `readOnly:true`; prueba de integración confirma `0` mensajes en `app_mastra.mastra_messages`.
  - `getEffectiveHistoryRepository` devuelve los 50 más recientes en orden ascendente (prueba con 56 previos: `7..56`).
  - `updateWorkingMemoryLocked` revalida turno/fence/lease/modo/suspensión/epochs/configuración antes de releer/escribir WM; lease expirada no muta WM ni crea salida.
  - `deriveCommunicatedOfferRefs` guarda solo ofertas comunicadas en orden; `output-guard.ts` valida oferta–importe–moneda por segmento. La corrección `cc46ad1` añade moneda pospuesta tras verbos (`cuesta 49 soles`, `cuesta 49 PEN`) y notación `S/. 49`/`S/.49` sin confundir el punto con fin de oración; bloquea `S/. 999` y acepta formas naturales correctas, con pruebas unitarias e integración (`55/55` unitarias, `59/59` integración, 21 de A05/A06).
- **Documentación actualizada:** `docs/operations/STAGING_A01.md` con las secciones de despliegue/verificación `v6` y `v7`; este `HANDOFF.md`; `docs/product/MVP_BACKLOG.md`, `docs/validation/TECHNICAL_REVIEW.md`, `README.md` y `AGENTS.md` reflejan el estado de A05/A06 y staging `v7`.

## Pendiente / bloqueos / riesgos

- **Aceptación de BL-A05 y BL-A06:** ninguna se declara `Aceptado`. Ambas esperan revisión del responsable y validación con proveedor LLM real y Evals. Las pruebas locales usan `MastraLanguageModelV2Mock` y embeddings deterministas: no acreditan calidad conversacional real. No se ejecutó un turno conversacional sintético end-to-end contra staging ni Evals.
- **Alcance de A06:** solo selección/preferencia autorizadas y ledger durable. No hay tickets, derivación efectiva, correo, compra, pago, reserva, cita ni notificación; las confirmaciones de esos efectos se bloquean.
- **Fencing completo — pendiente dependiente de A08 (condición de cierre):** la corrección actual rechaza al escritor cuyo lease ya expiró al llegar a la escritura de WM, pero la escritura nativa de Mastra ocurre en una conexión separada y no existe todavía una escritura condicional/CAS atómica con el fence; además `savePendingResponse`/`finishTurnRepository` no están protegidos por fence/lease en todos los caminos. **Condición de cierre A08:** demostrar con dos instancias/pools y reclamación de lease que un worker vencido no puede escribir Working Memory, insertar respuesta ni finalizar/despachar un turno tras ser reemplazado; resolver la carrera entre validación y escritura nativa (fence/CAS compatible, cancelación efectiva o reconciliación validada) y definir el comportamiento de lease renovado/recuperado. **Pruebas necesarias:** integrar dos workers/pools concurrentes, expirar lease, reclamar el turno con un worker nuevo, intentar escritura/finalización desde el worker viejo y verificar que no sobrescribe WM ni duplica salida; probar reintento tras fallo, turno recuperado y ausencia de deadlocks; ejecutar `test:integration` y una prueba desplegada equivalente. Referencias: D-01, CE fencing, VAL-04 y VAL-07.
- **Aislamiento nativo — pendiente dependiente de A08/producción:** `app_vectors` y `app_mastra` no tienen RLS propia porque los pools nativos no propagan `app.tenant_id`; se compensan con filtro de tenant, revalidación relacional y roles Data API sin acceso. **Condición de cierre A08:** definir y verificar un mecanismo soportado de aislamiento por tenant o una compensación equivalente aprobada, con pruebas de lectura/escritura cruzada entre dos tenants y roles sin acceso directo. Referencias: VAL-02, V-03, MD-V02.
- **Referencias contextuales y aceptación del envío — pendiente dependiente de A08 (condición de cierre):** en A05/A06 `recentOfferRefs` se actualiza tras pasar la guarda de salida y antes de que `savePendingResponse` cree el mensaje `pending`/`awaiting_dispatch`; la aceptación real del proveedor ocurre en A08. **Condición de cierre A08:** `recentOfferRefs` y cualquier referencia a opciones comunicadas solo deben reflejar ofertas de mensajes outbound con `delivery_status = 'accepted'`; mensajes `pending`, `failed`, `cancelled` o `uncertain` no deben actualizarlas, y una aceptación tardía o fuera de orden debe reconciliarse. **Pruebas necesarias:** turno con mensaje pendiente no actualiza WM; envío aceptado sí la actualiza; fallo/cancelación/incertidumbre no la actualizan; aceptación tardía reconcilia orden; «el segundo» tras un envío fallido no resuelve a una oferta no comunicada; replay/reintento no duplica referencias. Alternativa a evaluar: derivar las referencias de los mensajes outbound `accepted` del historial vigente en lugar de escribirlas durante la generación.
- **Grounding de precios:** la guarda determinista verifica oferta/importe/moneda en patrones cubiertos; siguen pendientes validación con LLM real/Evals, frases ambiguas/múltiples precios por segmento y recomposición. VAL-05 sigue `Pendiente`.
- **D-05 real:** proveedor/modelo/dimensión de embeddings reales y calibración semántica siguen pendientes antes de A09/piloto.
- **Otros pendientes:** A02/A03/A04 siguen pendientes de validar efectos con A05/A06/A08; VAL-01/02/03/04/05/06/07/08/09/10/11 permanecen `Pendiente` en sus puertas; no se ejecutaron Evals pagadas, LLM real, E2E de navegador, carga, Zernio/WhatsApp real ni backup/restore. No hay producción desplegada.
- **Laboratorio:** `mastra-whatsapp-poc` no fue modificado por esta sesión.

## Pruebas y evidencia

Entorno local: Node `v24.22.1`, npm `11.19.1`, PostgreSQL local `17.12`, Supabase local, pgvector `0.8.2`; modelos semántico/comercial deterministas sin red; costo de APIs: 0.

- `npm test` — **55/55** pruebas unitarias/contrato aprobadas en 10 archivos.
- `npm run typecheck` — backend y frontend correctos.
- `npm run test:integration` — **59/59** pruebas aprobadas en 6 archivos (A05/A06: 21); `--no-file-parallelism`.
- `npm run test:val04` — **11/11** aprobadas.
- `npm run build` — backend y frontend aprobados.
- `npm audit --audit-level=moderate` — **0 vulnerabilidades**.
- `docker build -f apps/backend/Dockerfile -t gradia-chat-backend:a06-corrective-check .` — build local aprobado; el mismo código se construyó y publicó como `backend:v6` para staging.
- `docker build ... backend:v6` + `docker push ... backend:v6` — imagen publicada con digest `sha256:25359a12b0a1887f60c32a12efa7c345477b967b97eb435ff1cb885044461150`.
- `$env:GRADIA_ENV_FILE = '.env.staging.local'; npm run migrate:local` — aplicada `20261217000007_m04_commercial_control.sql` en staging; ledger remoto con 7 versiones.
- `gcloud run services describe gradia-chat-backend` — imagen `backend:v6`, revisión `gradia-chat-backend-00008-789`, tráfico 100 %, configuración y secreto `database-url` conservados.
- `docker build ... backend:v7` + `docker push ... backend:v7` — imagen publicada con digest `sha256:7a5a21f53e8836966e2ac3c996001e01326e728a7b6e571038208d06e223b6ac`.
- `gcloud run services describe gradia-chat-backend` — imagen `backend:v7`, revisión `gradia-chat-backend-00009-ntf`, tráfico 100 %, configuración y secreto `database-url` conservados; health nueva `200` (5/5), legacy `200`, frontend `200` y regresión API equivalente a `v6`.
- Verificación remota de health/frontend/API y de RLS/grants/columnas descrita en `docs/operations/STAGING_A01.md`.
- Pruebas omitidas: Evals con LLM/juez real pagado, calidad conversacional/grounding con proveedor real, turno conversacional end-to-end contra staging, E2E con navegador, carga y concurrencia multiproceso desplegada, Zernio/WhatsApp real, retención/borrado/backup-restore y producción.

## Siguiente acción concreta

Revisar el estado y la evidencia de BL-A05/BL-A06 en staging `v7`; decidir la autorización del proveedor LLM real y de Evals pagadas para validar calidad antes de A09, y resolver las condiciones de cierre de A08 cuando corresponda. No implementar GitHub Actions ni desplegar a producción sin autorización explícita.

## Referencias y autorizaciones

- `docs/product/MVP_BACKLOG.md` BL-A05/BL-A06/BL-A08; `docs/product/FUNCTIONAL_REQUIREMENTS.md` RF-ENG-01–11, RF-COM-01–04; `docs/design/DATA_MODEL.md` §9.4 y M04; `docs/design/CONVERSATION_ENGINE_DESIGN.md` §§10–13; `docs/design/PROJECT_STRUCTURE.md` módulos `commercial-control`/`conversation-engine`.
- `docs/decisions/D-01-historial-efectivo-m2.md`; `docs/validation/TECHNICAL_REVIEW.md`; `docs/operations/STAGING_A01.md`.
- **Autorización vigente:** el responsable autorizó la sesión correctiva local de BL-A05/A06, su separación en commits, el push a `origin/main`, la actualización de staging con la migración 07, imagen `v6`, despliegue y verificación, y la corrección de precios con imagen `v7`; autorizó además proceder con BL-A07 en local y nada más. **No** se autorizó LLM/APIs pagadas, Evals pagadas, datos reales, GitHub Actions, recursos nuevos, producción ni modificación de `mastra-whatsapp-poc`.
- **Puerta siguiente:** revisión de BL-A05/BL-A06 y autorización de LLM real/Evals; más adelante, condiciones de cierre A08 y BL-A07 bajo autorización explícita.
