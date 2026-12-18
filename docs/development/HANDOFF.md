# Handoff de desarrollo — gradIA chat

- **Actualizado:** 2026-12-17
- **Agente / sesión:** OpenCode — implementación de BL-A03 (catálogo comercial y contrato de consulta) y actualización de staging
- **Etapa / BL actual:** BL-A03 — Catálogo comercial básico y herramienta de consulta
- **Rama y último commit relevante:** `main` · `1fe335c` (`feat(a02): añade configuración persistente del asistente`) y commit de BL-A03 que contiene este handoff; push a `origin/main` ejecutado al cierre
- **Estado del working tree:** limpio tras el commit de BL-A03; artefactos locales (`.env*`, `.tmp`, `node_modules`, `dist`) ignorados por Git
- **Estado del trabajo:** BL-A01 `Aceptado`; D-01 aprobada como M2; BL-A02 `Pendiente de validación` (implementación local y staging backend completados; efectos con A05/A06/A08 pendientes); BL-A03 `Pendiente de validación` (implementación local y backend desplegado/verificado en staging; revisión y efectos con A05/A06 pendientes); BL-A04 autorizado pero no iniciado, pendiente de decisión D-05

## Objetivo de la sesión

Implementar BL-A03 en local con datos sintéticos: catálogo relacional genérico de productos/servicios y variantes, servicio de oferta pública independiente del almacenamiento (`searchCatalog`/`getOffer`), precios y monedas oficiales, reglas de estado/visibilidad, seed sintético con dos negocios de dominios distintos y pruebas de aislamiento, sin UI de administración (C03) ni funcionalidades futuras.

## Completado y estado verificable

- **Decisiones previas vigentes:** BL-A01 `Aceptado` y D-01 (M2) aprobada en `docs/decisions/D-01-historial-efectivo-m2.md`. BL-A02 sigue pendiente de validar sus efectos con A05/A06/A08.
- **Migración M02:** `supabase/migrations/20261217000003_m02_catalog.sql` crea `app.catalog_items` y `app.catalog_variants` con `tenant_id`, claves compuestas por tenant, `numeric(14,4)` para importes (null = no informado, no cero), moneda `char(3)` validada, condiciones, `active`, `visibility` (`public`/`internal`), índices `(tenant_id, active, kind)` y `(tenant_id, item_id, active)`, triggers `updated_at`, RLS de lectura para `gradia_runtime`, provisión para `gradia_provisioner` y revocación de acceso a roles de Data API. Aplicada en local y en staging remoto; el ledger remoto contiene M01, A02 y M02.
- **Módulo `catalog`:**
  - `catalog-contracts.ts`: tipos públicos del contrato, validación Zod estricta de consulta (`query` máx. 200, `kind`, `limit` 1–20, default 10) y referencias internas opacas (`offerRef` base64url, sin exponer UUIDs crudos al cliente/modelo).
  - `catalog-repository.ts`: `searchCatalogRepository` y `getEligibleOfferRepository` filtran por tenant y solo ofrecen ítems activos y públicos. Un ítem con variantes devuelve únicamente variantes activas elegibles; nunca usa el precio base como sustituto de una variante sin precio ni cuando todas las variantes están inactivas/internas sin proyección. Variante interna solo se proyecta si tiene `public_label` autorizado; nunca se expone su `name` administrativo, `visibility` ni `tenant_id`.
  - `catalog-service.ts`: `createCatalogService(db)` expone `searchCatalog(tenantId, query)` y `getOffer(tenantId, offerRef)` usando `withTenant` y RLS; el tenant lo resuelve el servidor, no el LLM. `getOffer` devuelve `found`/`not_found`, conserva precio nulo sin fallback, distingue precio cero de nulo y rechaza referencias malformadas, inactivas, internas sin proyección o de otro tenant.
  - Sin ruta HTTP ni UI en A03: el contrato queda listo para que A05/A06 lo consuman mediante tools autorizadas.
- **Seed sintético actualizado:** `scripts/seed/seed-local.ts` carga dos catálogos distintos (Alfa: productos/servicios de oficina, moneda `PEN`, 5 ítems y 6 variantes; Beta: estudio de diseño, moneda `USD`, 3 ítems y 3 variantes), incluyendo ítems inactivos/internos, variantes inactivas, variante interna con `public_label` y sin él, variante con precio nulo, producto con precio cero y variantes con precios distintos. Ejecutado dos veces en local y una en staging con resultado idempotente: 8 ítems y 9 variantes totales.
- **Staging actualizado a backend A03 (2026-12-17, autorizado por el responsable):** imagen `us-east5-docker.pkg.dev/gradia-chat-staging/gradia-chat/backend:v3` publicada; Cloud Run `gradia-chat-backend` desplegada en revisión `gradia-chat-backend-00005-7l8` sobre los mismos recursos (sin nuevos servicios ni costos). Verificación remota del catálogo contra Supabase staging: solo ítems activos/públicos, variantes con precios propios, variante interna con proyección pública, precio `null` sin fallback, precio cero preservado, aislamiento Alfa/Beta, `getOffer` Alpha y referencias cruzadas/internas sin proyección devuelven `not_found`, sin UUIDs crudos ni `visibility`/`tenantId` en el payload. Verificaciones HTTP A01/A02 posteriores pasaron; frontend Pages sin cambios (sin UI de catálogo). Se observó un `503/28P01` transitorio en el primer health tras el despliegue; los seis reintentos posteriores y todas las verificaciones devolvieron `200`.
- **Pruebas añadidas:** `apps/backend/src/tests/unit/catalog-contracts.test.ts` (validación de consulta y referencias opacas) y `apps/backend/src/tests/integration/catalog.integration.test.ts` (oferta pública, variantes/precios, filtros, aislamiento Alfa/Beta, cambios de precio/desactivación, RLS/grants directos). Se preserva la cobertura previa de A01, A02 y VAL-04.
- **Documentación actualizada:** `docs/product/MVP_BACKLOG.md` (BL-A03 `Pendiente de validación` y resumen), `docs/validation/TECHNICAL_REVIEW.md` (VAL-03), `AGENTS.md` §1 y `README.md`.

## Pendiente / bloqueos / riesgos

- **Aceptación de BL-A03:** no se declara `Aceptado`. Falta revisión del responsable y validar sus efectos al integrarse con BL-A05 (consultas desde el motor, grounding de precio/variante, AI-01/AI-03/AI-05) y BL-A06 (que condiciones descriptivas no concedan permisos). La UI de administración de catálogo corresponde a C03.
- **Staging:** backend actualizado a A03 con la migración M02 y la imagen `v3`, sin nuevos recursos; el frontend Pages mantiene la UI mínima de A01. Cualquier cambio futuro en staging requiere nueva verificación y no crear recursos adicionales.
- **BL-A04:** el responsable autorizó proceduralmente BL-A04, pero no se ha iniciado: antes de implementar la recuperación semántica debe decidirse D-05 (proveedor/modelo/dimensión de embeddings, fragmentación y política de vigencia) y confirmarse que las pruebas locales usan embeddings deterministas sin llamadas pagadas. No elegir proveedor ni dimensión en silencio.
- **BL-A02:** sus efectos siguen pendientes de validación con A05/A06/A08 según el plan; D-01 (M2) ya está aprobada pero la exclusión concurrente de Working Memory y la verificación con proveedor real siguen pendientes antes de A05/A08.
- **Git:** cambios de BL-A03 incluidos en el commit de entrega y push a `origin/main` ejecutado al cierre; sin cambios pendientes.
- **Dependencias y costos:** `npm audit` sigue en 0 vulnerabilidades; no se crearon recursos ni costos nuevos en esta sesión.
- **Otros pendientes fuera de alcance:** VAL-01/02/03/05/06/07/08/09/10/11 permanecen `Pendiente` en sus puertas; no se ejecutaron Evals pagadas, E2E de navegador, carga, Zernio/WhatsApp real ni pruebas de retención/backup.
- **Laboratorio intacto:** `mastra-whatsapp-poc` sigue limpio en `main`, SHA `263c67f4fd58b88629ac939e9c2dc6e69c8f87de`.

## Pruebas y evidencia

Entorno: Node `v24.22.1`, npm `11.19.1`, PostgreSQL local `17.12`, Supabase local; sin llamadas pagadas.

- `npm run migrate:local` — aplicada `20261217000003_m02_catalog.sql` en local y en staging remoto (`GRADIA_ENV_FILE=.env.staging.local`); ledger local/remoto con M01, A02 y M02.
- `npm run seed:local` — ejecutado dos veces en local y una en staging con resultado idempotente: 8 ítems, 9 variantes (Alfa 5/6, Beta 3/3).
- `npm test` — 7 archivos, **36/36** pruebas unitarias/contrato aprobadas (incluye 4 de contrato de catálogo).
- `npm run typecheck` — backend y frontend aprobados.
- `npm run build` — backend y frontend aprobados.
- `npm run test:integration` — 4 archivos, **31/31** pruebas aprobadas: 9 de seguridad A01 + 11 de VAL-04 + 6 de A02 + 5 de catálogo A03, contra PostgreSQL/Supabase local real.
- `npm run test:val04` — 1 archivo, **11/11** aprobadas.
- `npm audit` — 0 vulnerabilidades.
- **Staging A03:** `docker build/push` de `backend:v3`, `gcloud run deploy` revisión `gradia-chat-backend-00005-7l8`; health estable `200`; verificación remota del catálogo con la misma configuración TLS/rol runtime: Alfa/PEN y Beta/USD aislados, variantes con precios propios, `Plan a Medida` precio `null`, `Plan Especializado` con `public_label`, `getOffer` Alpha correcto y referencias cruzadas/internas sin proyección `not_found`, sin UUIDs/`visibility`/`tenantId` en payload; verificaciones A01/A02 posteriores `200`; frontend `200`.
- Evidencia: `apps/backend/src/modules/catalog/`, `apps/backend/src/tests/unit/catalog-contracts.test.ts`, `apps/backend/src/tests/integration/catalog.integration.test.ts`, `supabase/migrations/20261217000003_m02_catalog.sql`, `scripts/seed/seed-local.ts`, `docs/operations/STAGING_A01.md`.
- Pruebas omitidas: Evals con LLM, E2E de navegador, carga/concurrencia multiproceso desplegada, Zernio/WhatsApp real, retención/borrado/backup-restore, integración de catálogo con el motor (A05/A06) y UI de administración C03.

## Siguiente acción concreta

Revisar y aceptar BL-A03 (local y staging). Para iniciar BL-A04, confirmar D-05: proveedor/modelo/dimensión de embeddings, estrategia de fragmentación y política de vigencia, y alcance de pruebas locales sin costo; no iniciar A04 ni elegir embeddings en silencio hasta esa decisión. No provisionar recursos nuevos sin autorización explícita.

## Referencias y autorizaciones

- `docs/product/MVP_BACKLOG.md` BL-A03; `docs/product/FUNCTIONAL_REQUIREMENTS.md` RF-CAT-01–06; `docs/product/BUSINESS_FLOWS.md` BF-04/BF-09; `docs/design/DATA_MODEL.md` §6 y M02; `docs/design/ARCHITECTURE.md` AR-11; `docs/design/PROJECT_STRUCTURE.md` módulo `catalog`; `docs/design/CONVERSATION_ENGINE_DESIGN.md` §9.1.
- `docs/decisions/D-01-historial-efectivo-m2.md`; `docs/validation/VAL-04_MEMORY_SPIKE.md`; `docs/validation/TECHNICAL_REVIEW.md`; `docs/operations/STAGING_A01.md`.
- **Autorización vigente de esta sesión:** el responsable autorizó implementar BL-A03, crear el commit y hacer push, actualizar staging con A03 y proceder con BL-A04. Antes de implementar A04 debe cerrarse D-05 (proveedor/modelo/dimensión de embeddings, fragmentación y vigencia) para no elegir un proveedor o costo en silencio. No se autorizaron Evals pagadas, datos reales, contratación de servicios nuevos ni modificación de `mastra-whatsapp-poc`.
- **Puerta siguiente:** revisión/aceptación de BL-A03 y decisión D-05 para iniciar BL-A04.
