# Handoff de desarrollo — gradIA chat

- **Actualizado:** 2026-12-17
- **Agente / sesión:** OpenCode — implementación de BL-A04 (conocimiento textual, indexación PgVector y recuperación) y actualización de staging
- **Etapa / BL actual:** BL-A04 — Base de conocimiento y RAG
- **Rama y último commit relevante:** `main` · `1bdb92f` (`feat(a03): añade catálogo relacional y contrato de consulta`) y commit de BL-A04 que contiene este handoff; push a `origin/main` ejecutado al cierre
- **Estado del working tree:** limpio tras el commit de BL-A04; artefactos locales (`.env*`, `.tmp`, `node_modules`, `dist`) ignorados por Git
- **Estado del trabajo:** BL-A01 `Aceptado`; D-01 aprobada como M2; BL-A02 `Pendiente de validación` (local + staging backend; efectos A05/A06/A08 pendientes); BL-A03 `Pendiente de validación` (local + staging backend A03; efectos A05/A06 pendientes); BL-A04 `Pendiente de validación` (local y backend desplegado/verificado en staging con embeddings deterministas autorizados; revisión, efectos A05/A06 y D-05 real pendientes); BL-A05 no iniciado

## Objetivo de la sesión

Implementar BL-A04 en local con datos sintéticos y sin costo de APIs: documentos textuales por tenant, fragmentación con encabezados/FAQ, índice nativo PgVector de 1536 dimensiones provisionado con `@mastra/pg`, embeddings deterministas locales como adaptador provisional de D-05, trabajos durables mínimos `index_document`, publicación por revisión, desactivación/actualización, recuperación con filtro de tenant y revalidación relacional, y pruebas de fallos y aislamiento. No construir UI de administración (C04) ni usar proveedores pagados.

## Completado y estado verificable

- **D-05 parcial:** decisión autorizada en `docs/decisions/D-05-embeddings-locales-a04.md`: embeddings deterministas locales (`deterministic-local-v1`, 1536 dimensiones) para BL-A04 sin red/costo; proveedor/modelo/dimensión reales y calibración semántica quedan pendientes antes de A09/piloto.
- **Migración M03 aplicada en local:** `supabase/migrations/20261217000004_m03_knowledge.sql` crea la extensión `vector` en `extensions`, el esquema `app_vectors`, `app.knowledge_documents` (título, un único `content`, `active`, `content_revision`, `indexed_revision`, `index_status`, error saneado, RLS y grants) y `app.jobs` (cola lógica `index_document` con `dedupe_key`, `document_revision`, lease/fence, estados y RLS/grants). Aplicada solo en local; **no aplicada en staging**.
- **Provisión PgVector:** `scripts/check/provision-knowledge-vectors.ts` (`npm run provision:vectors`) inicializa mediante `@mastra/pg` la tabla nativa `app_vectors.knowledge_chunks` con índice HNSW coseno de 1536 dimensiones e índices de metadata `tenantId`/`documentId`/`revision`; concede DML a `gradia_runtime`/`gradia_provisioner` y revoca roles de Data API. Ejecutado en local. **Limitación registrada:** la tabla nativa de PgVector no tiene RLS propia porque su pool no propaga `app.tenant_id`; la protección es filtro obligatorio + postvalidación relacional y roles sin acceso Data API (revisar V-03/MD-V02 antes de producción).
- **Dependencias:** `@mastra/core@1.89.0` y `@mastra/pg@1.40.1` pasan de `devDependencies` a `dependencies` del backend para que la imagen de producción pueda usar PgVector; `package-lock.json` actualizado, mismas versiones fijadas y `npm audit` en 0. Docker build local de producción verificado.
- **Módulo `knowledge` + `jobs`:**
  - `knowledge-contracts.ts`: contratos Zod estrictos de documento y consulta (`topK` 1–10, `minScore` configurable), estados y resultados discriminados (`found`/`not_found`/`unavailable`).
  - `knowledge-embeddings.ts`: proveedor determinista sin red, 1536 dimensiones, vectores normalizados y estables.
  - `knowledge-chunking.ts`: fragmentación por encabezados Markdown y párrafos, conserva pares FAQ juntos cuando caben, límites y solapamiento acotado.
  - `knowledge-vector-store.ts`: adaptador de `PgVector` con namespace `knowledge`, filtro de tenant y DML de limpieza por documento/revisión.
  - `jobs/job-repository.ts`: encolado idempotente, reclamación con `FOR UPDATE SKIP LOCKED`, lease/fence y finalización de trabajos.
  - `knowledge-repository.ts` y `knowledge-service.ts`: crear/actualizar/desactivar/reactivar documentos con `content_revision` creciente, invalidación inmediata de la revisión anterior, publicación solo tras indexación correcta, cancelación de jobs obsoletos/inactivos, fallo saneado de indexación y recuperación con embeddings de consulta + filtro PgVector + revalidación de documento activo y `indexed_revision = content_revision = revisión del hit`. `unavailable` distingue fallo de embeddings, vector store o validación documental.
- **Seed sintético actualizado:** 5 documentos de conocimiento (Alfa: 2 activos + 1 inactivo; Beta: 2 activos en inglés) con dominios distintos; encola `index_document` para los 4 activos. `npm run index:local` procesó los trabajos locales y dejó los 4 documentos activos indexados con chunks en `app_vectors.knowledge_chunks`.
- **Pruebas añadidas:** `apps/backend/src/tests/unit/knowledge.test.ts` (chunking, embeddings deterministas, contratos) y `apps/backend/src/tests/integration/knowledge.integration.test.ts` (indexación y paráfrasis, aislamiento Alfa/Beta, actualización/revisión/job obsoleto/limpieza de vectores viejos, desactivación/reactivación, fallo de embeddings/vector store, RLS y privilegios de Data API sobre documentos/jobs/tabla nativa).
- **Staging actualizado a backend A04 (2026-12-17, autorizado por el responsable):** migración M03 aplicada en remoto (ledger M01, A02, M02, M03); PgVector provisionado (`app_vectors.knowledge_chunks`, 1536 dims, cosine, HNSW); seed remoto con 5 documentos (4 activos); `index:local` remoto indexó los 4 documentos activos; imagen `us-east5-docker.pkg.dev/gradia-chat-staging/gradia-chat/backend:v4` desplegada en Cloud Run revisión `gradia-chat-backend-00006-w6j` (mismos recursos, sin costos nuevos). Verificación remota: consultas paráfrasis en Alfa recuperan horario/envíos con revisión 1, Beta recupera design process/studio hours, consulta ajena devuelve `not_found`; A01/A02/A03 y health siguen `200`; frontend sin cambios. Se observó un fallo transitorio de autenticación del pooler en el primer `index:local` tras el `ALTER ROLE` del migrador; el reintento y las verificaciones posteriores funcionaron.
- **Documentación actualizada:** `docs/decisions/D-05-embeddings-locales-a04.md`, `docs/product/MVP_BACKLOG.md`, `docs/validation/TECHNICAL_REVIEW.md`, `AGENTS.md` §1 y `README.md`.

## Pendiente / bloqueos / riesgos

- **Aceptación de BL-A04:** no se declara `Aceptado`. Falta revisión del responsable y validar sus efectos con BL-A05/A06 (recuperación desde el motor, grounding, respuestas sin evidencia y que el conocimiento no sustituya catálogo/políticas; AI-01/AI-03/AI-06); la UI documental es C04.
- **D-05:** el proveedor/modelo/dimensión reales y la calibración de fragmentación/topK/umbral siguen pendientes antes de A09/piloto; las pruebas locales usan embeddings deterministas y no acreditan calidad semántica real. Cualquier API pagada requiere autorización específica.
- **Staging:** backend actualizado a A04 con M03, provisión PgVector, seed documental, indexación y imagen `v4`, sin nuevos recursos; el frontend Pages mantiene la UI mínima de A01. Cualquier cambio futuro en staging requiere nueva verificación y no crear recursos adicionales.
- **PgVector nativo:** tabla sin RLS propia por limitación del pool de `@mastra/pg`; aislamiento garantizado por filtro y revalidación de servicio, con roles de Data API sin acceso. Registrar como límite de V-03/MD-V02 a revisar antes de producción.
- **Git:** cambios de BL-A04 incluidos en el commit de entrega y push a `origin/main` ejecutado al cierre; sin cambios pendientes.
- **Otros pendientes:** BL-A02/A03 siguen pendientes de validar efectos con A05/A06/A08; D-01 M2 tiene pendiente la exclusión concurrente de WM; VAL-01/02/03/05/06/07/08/09/10/11 permanecen `Pendiente` en sus puertas; no se ejecutaron Evals pagadas, E2E, carga, Zernio/WhatsApp real ni backup/restore.
- **Laboratorio intacto:** `mastra-whatsapp-poc` no fue modificado por esta sesión; working tree limpio en `main`, HEAD actual `bc8d65ab20a0e8dddc98168567e050f87639f1af` (`docs: record smoke infrastructure cleanup and preserved resources`, cambio externo a esta sesión respecto del SHA `263c67f...` de la revisión técnica).

## Pruebas y evidencia

Entorno: Node `v24.22.1`, npm `11.19.1`, PostgreSQL local `17.12`, Supabase local, pgvector `0.8.2` local; sin llamadas pagadas.

- `npm run migrate:local` — aplicada `20261217000004_m03_knowledge.sql` en local; ledger local con M01/A02/M02/M03.
- `npm run provision:vectors` — PgVector local provisionado: `app_vectors.knowledge_chunks` (1536 dims, cosine).
- `npm run seed:local` — 8 ítems de catálogo, 9 variantes y 5 documentos de conocimiento (4 activos); trabajos `index_document` encolados.
- `npm run index:local` — 4 documentos activos indexados (Alfa 2, Beta 2); búsquedas locales de paráfrasis devuelven evidencia y consultas ajenas devuelven `not_found` (con adaptador determinista).
- `npm test` — 8 archivos, **43/43** pruebas unitarias/contrato aprobadas.
- `npm run typecheck` — backend y frontend aprobados.
- `npm run build` — backend y frontend aprobados.
- `npm run test:integration` — 5 archivos, **38/38** pruebas aprobadas: 9 A01 + 11 VAL-04 + 6 A02 + 5 A03 + 7 A04.
- `npm run test:val04` — **11/11** aprobadas.
- `npm audit` — 0 vulnerabilidades.
- `docker build -f apps/backend/Dockerfile -t gradia-chat-backend:a04-check .` — build local de producción con `@mastra/core`/`@mastra/pg` como dependencias aprobado.
- **Staging A04:** `migrate:local` remoto aplicó M03; `provision:vectors` remoto creó `app_vectors.knowledge_chunks`; `seed:local` remoto insertó 5 documentos (4 activos); `index:local` remoto indexó 4 documentos (2 chunks cada uno); `docker build/push` de `backend:v4` y `gcloud run deploy` revisión `gradia-chat-backend-00006-w6j`; health `200`; búsquedas remotas paráfrasis en Alfa/Beta devuelven fragmentos vigentes y consulta ajena `not_found`; API A01/A02/A03 `200`; frontend `200`.
- Evidencia: `apps/backend/src/modules/knowledge/`, `apps/backend/src/modules/jobs/job-repository.ts`, `apps/backend/src/tests/unit/knowledge.test.ts`, `apps/backend/src/tests/integration/knowledge.integration.test.ts`, `supabase/migrations/20261217000004_m03_knowledge.sql`, `scripts/check/provision-knowledge-vectors.ts`, `scripts/seed/index-knowledge-local.ts`, `docs/decisions/D-05-embeddings-locales-a04.md`, `docs/operations/STAGING_A01.md`.
- Pruebas omitidas: Evals con LLM, calidad semántica con proveedor real, E2E de navegador, carga/concurrencia multiproceso desplegada, Zernio/WhatsApp real, retención/borrado/backup-restore y staging de A04.

## Siguiente acción concreta

Revisar y aceptar BL-A04 (local y staging). Para D-05 real, definir proveedor/modelo/dimensión antes de A09/piloto. No iniciar BL-A05 ni provisionar recursos nuevos sin autorización explícita.

## Referencias y autorizaciones

- `docs/product/MVP_BACKLOG.md` BL-A04; `docs/product/FUNCTIONAL_REQUIREMENTS.md` RF-KNO-01–07; `docs/product/BUSINESS_FLOWS.md` BF-05/BF-10; `docs/design/DATA_MODEL.md` §7 y M03; `docs/design/ARCHITECTURE.md` AR-09; `docs/design/CONVERSATION_ENGINE_DESIGN.md` §11.2; `docs/design/PROJECT_STRUCTURE.md` módulos `knowledge`/`jobs`.
- `docs/decisions/D-01-historial-efectivo-m2.md`, `docs/decisions/D-05-embeddings-locales-a04.md`; `docs/validation/TECHNICAL_REVIEW.md`; `docs/operations/STAGING_A01.md`.
- **Autorización vigente de esta sesión:** el responsable autorizó BL-A04, eligió avanzar sin costo con embeddings deterministas locales, y autorizó commit/push, actualización de staging con A04 y proceder con BL-A05. No se autorizó Evals pagadas, APIs de embeddings pagadas, datos reales, contratación de servicios nuevos ni modificación de `mastra-whatsapp-poc`.
- **Puerta siguiente:** revisión/aceptación de BL-A04 y avance de BL-A05 en local.
