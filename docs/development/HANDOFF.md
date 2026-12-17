# Handoff de desarrollo — gradIA chat

- **Actualizado:** 2026-12-17
- **Agente / sesión:** OpenCode — implementación local de BL-A01, spike focalizado VAL-04, actualización autorizada de dependencias y commits de cierre
- **Etapa / BL actual:** BL-A01 — Fundamentos del producto y acceso multitenant
- **Rama y último commit relevante:** `main` · `5452822e05ff394173a0bf4b94260fdec5b68a0b` (implementación A01) y `452cd39e43c1d10692c7b1cf69a777e395e269b0` (spike VAL-04); el cierre documental se registra en este commit
- **Estado del working tree:** limpio tras el commit documental de cierre; sin cambios pendientes (artefactos locales ignorados por Git)
- **Estado del trabajo:** BL-A01 `Pendiente de validación`; VAL-04 con evidencia local parcial y recomendación M2; BL-A02 no iniciado

## Objetivo de la sesión

Implementar BL-A01 en local aislado con datos sintéticos tras aprobar la revisión técnica, cubriendo identidad, pertenencia a un tenant, tres roles (`admin`/`operator`/`platform_admin`), autorización en servidor, RLS/grants de mínimo privilegio, dos negocios sintéticos aislados, asistente/conexión iniciales, API Hono y frontend mínimo. Ejecutar el spike T03/VAL-04 de historial efectivo y Working Memory con Mastra Memory/PostgresStore reales, modelo/canal falsos y costo cero, y documentar evidencia, límites, decisiones y pendientes.

## Completado y estado verificable

- **Workspace y build:** `package.json` raíz con workspaces npm (`apps/backend`, `apps/frontend`), `package-lock.json` único, TypeScript 6.0.3, Hono 4.13.27, React 19.2.0, Vite 8.4.4, `@vitejs/plugin-react` fijado en 6.3.1, Zod 4.6.7, `esbuild` 0.28.2 y Vitest 5.1.2. Backend/frontend compilan y pasan typecheck.
- **Actualización autorizada de dependencias (2026-12-17):** actualizados `vite` de 8.3.0 a 8.4.4 (frontend) y `zod` de 4.5.0 a 4.6.7 (backend) con `npm install`, sin `npm audit fix --force`; lockfile regenerado. Compatibilidad verificada: `@vitejs/plugin-react@6.3.1` admite peer `vite@^8.0.0`, `vite@8.4.4` acepta Node 24, y `zod@4.6.7` queda deduplicado para backend, Mastra y sus dependencias transitivas sin conflictos de peers. `npm audit` reporta **0 vulnerabilidades** (0 críticas, 0 altas, 0 moderadas, 0 bajas).
- **Configuración local aislada:** `.env.example` en raíz, backend y frontend; `.env.local` locales generados e ignorados por Git; no se versionaron secretos. El runtime usa `DATABASE_URL` con `gradia_runtime`; migración/seed usan `MIGRATION_DATABASE_URL`. En no locales el valor esperado es `DATABASE_SSL=verify-full`; en local se usa `DATABASE_SSL=disable` solo contra host local.
- **M01 aplicada en Supabase/PostgreSQL local:** `supabase/migrations/20261217000001_m01_identity_foundation.sql` crea `tenants`, `tenant_members`, `platform_admins`, `assistants`, `channel_connections`, roles `gradia_migrator`/`gradia_provisioner`/`gradia_runtime`, RLS por `app.tenant_id` transaccional, `app.current_tenant_id()`, `app.resolve_actor(uuid)` y `app.list_platform_tenants(uuid)`. `gradia_runtime` es LOGIN no propietario, sin SUPERUSER/BYPASSRLS/CREATE; `anon`/`authenticated`/`service_role` no acceden a `app`. Un usuario ordinario pertenece a un solo tenant y la exclusividad con `platform_admins` está protegida.
- **Migraciones y seed:** `scripts/check/apply-migrations.ts` aplica `supabase/migrations/*.sql` con checksum, advisory lock y ledger propio `app_internal.schema_migrations`; `npm run migrate:local` aplicó M01. `scripts/seed/seed-local.ts` es determinista e idempotente; se ejecutó dos veces con resultado correcto (2 negocios, 4 miembros, 1 platform_admin, 2 asistentes, 2 conexiones deshabilitadas, sin teléfono real ni `credential_ref` expuesta).
- **Backend Hono por capas:** configuración, PostgreSQL, verificación JWT Supabase, actor/permisos centrales, módulos de identidad/configuración de asistente/canales, servicio CRM, rutas HTTP, sanitización de errores y logs con `requestId` sin tokens. Endpoints A01: `GET /health`, `GET /api/session`, `/api/tenant`, `/api/assistant`, `/api/connection`, `/api/tenant/members`, `/api/platform/tenants`. `credential_ref` nunca sale de la BD; superadmin solo obtiene metadatos de plataforma; no se montan `MastraServer`, `/api/smoke/*` ni `/api/working-memory`.
- **Frontend mínimo:** React/Vite con login Supabase Auth, carga de sesión y vistas por rol; superadmin sin conversaciones; operador sin conexión ni listado de miembros; build producción correcto.
- **Pruebas:** 5 archivos y 23 pruebas unitarias/contrato deterministas; 9 pruebas de integración/seguridad A01 contra PostgreSQL/Supabase locales reales; 11 pruebas del spike VAL-04 contra PostgreSQL/Mastra reales en esquema aislado con modelo LLM y canal sustitutos etiquetados. El esquema `gradia_val04_spike` se elimina en `afterAll` y se limpió el esquema exploratorio sintético `spike_val04`; no quedan esquemas de spike locales.
- **Spike VAL-04 / T03:** evidencia en `docs/validation/VAL-04_MEMORY_SPIKE.md` y `apps/backend/src/tests/integration/memory-effective-history.integration.test.ts`. Reproducido el riesgo de persistir un candidato bloqueado con `generate` por defecto; comparados M1 (`saveMessages`/`lastMessages`) y M2 (contexto efectivo explícito + `lastMessages:false` + `readOnly:true` + Working Memory nativa). M2 excluye candidatos bloqueados/fallidos/inciertos y contaminación nativa, conserva autoría humana, ordena aceptación tardía, resiste replay y reinicio, y aísla dos tenants con el mismo ID externo. M1 no aísla contaminación previa y puede duplicar el mensaje actual. La WM nativa no valida Zod, no ofrece CAS/fencing en scope `thread` y un escritor obsoleto puede sobrescribir; el spike demuestra que validación Zod en aplicación y coordinación por conversación (p. ej. advisory lock con verificación de versión) son necesarias, sin implementarlo aún en producto.
- **Documentación y Git:** creado `README.md`; actualizado `docs/validation/TECHNICAL_REVIEW.md` con referencias Git/README y evidencia local de VAL-01/VAL-04/D-01/D-08; `AGENTS.md` §1 refleja el estado vigente; fila BL-A01 de `docs/product/MVP_BACKLOG.md` en `Pendiente de validación`. Organizados tres commits locales por propósito (`5452822` implementación A01, `452cd39` spike VAL-04 y este commit documental de cierre) y push a `origin/main` autorizado y ejecutado al cierre de esta sesión.

## Pendiente / bloqueos / riesgos

- **Aceptación de BL-A01:** no se declara `Aceptado`. Falta revisión de la evidencia y la validación de despliegue y persistencia externa, que queda pendiente porque no se autorizaron recursos remotos. La pila Supabase local está activa solo como entorno aislado.
- **VAL-04:** no cerrado. D-01 debe aprobar la recomendación **M2**; antes de A05/A07/A08 debe diseñarse e implementarse en el motor la exclusión concurrente/versión para Working Memory y probar dos instancias/escritor vencido (el advisory lock del spike es solo evidencia de viabilidad, no código de producto). La validación con proveedor real y la fusión de mensajes `assistant` consecutivos queda para A05.
- **Dependencias:** sin vulnerabilidades conocidas tras la actualización autorizada a `vite@8.4.4` y `zod@4.6.7`; `npm audit` devuelve 0. No se ejecutó `npm audit fix --force`.
- **Otros pendientes fuera de alcance:** VAL-03, VAL-05, VAL-06, VAL-07, VAL-08, VAL-09, VAL-10 y VAL-11 permanecen `Pendiente` en sus puertas; no se ejecutaron Evals pagadas, pruebas de carga, E2E de navegador ni integración real con Zernio/WhatsApp.
- **Herramienta local:** `psql` no está instalado; los scripts y verificaciones usan `pg`/Node o Supabase CLI.
- **Laboratorio intacto:** `mastra-whatsapp-poc` permanece limpio en `main`, SHA `263c67f4fd58b88629ac939e9c2dc6e69c8f87de`, sin modificaciones.
- **Decisión abierta de aceptación:** sin entorno externo autorizado, A01 puede quedar implementado localmente pero no `Aceptado`; no iniciar BL-A02 hasta resolver las condiciones de cierre de A01.

## Pruebas y evidencia

Entorno: Node `v24.22.1`, npm `11.19.1`, Docker `29.10.2`, Supabase CLI `3.6.0`, PostgreSQL local `17.12`; componentes sustitutos: `MastraLanguageModelV2Mock` y canal sintético en memoria para VAL-04. Costo: 0 APIs pagadas.

- `npm test` — 5 archivos, **23/23** pruebas unitarias/contrato aprobadas (tras actualizar Vite/Zod).
- `npm run typecheck` — backend y frontend aprobados (tras actualizar Vite/Zod).
- `npm run build` — build backend (esbuild) y frontend (`tsc` + Vite 8.4.4) aprobados.
- `npm run test:integration` — 2 archivos, **20/20** pruebas aprobadas: 9 de seguridad A01 + 11 de VAL-04, contra PostgreSQL/Supabase local real (tras actualizar Vite/Zod).
- `npm run test:val04` — 1 archivo, **11/11** pruebas aprobadas (~5.8 s); esquema aislado eliminado al finalizar.
- `npm audit` — 0 vulnerabilidades; `npm ls vite zod @vitejs/plugin-react --depth=0` confirma `vite@8.4.4`, `zod@4.6.7` y `@vitejs/plugin-react@6.3.1` sin conflictos.
- `npm run migrate:local` — M01 aplicada con ledger y checksum; `npm run seed:local` — ejecutado dos veces con resultado idempotente.
- Verificación local posterior: sin remanentes de `gradia_val04_spike` ni `spike_val04`; `git status` limpio tras el cierre documental.
- Evidencia durable: `docs/validation/TECHNICAL_REVIEW.md`, `docs/validation/VAL-04_MEMORY_SPIKE.md`, `apps/backend/src/tests/integration/memory-effective-history.integration.test.ts`, `apps/backend/src/tests/security/a01-access.security.test.ts`, `README.md` y este handoff.
- **Commits y publicación:** `5452822e05ff394173a0bf4b94260fdec5b68a0b` (`feat(a01)`), `452cd39e43c1d10692c7b1cf69a777e395e269b0` (`test(val04)`) y commit documental de cierre; push a `origin/main` ejecutado tras el cierre.
- Pruebas omitidas: Evals con LLM, despliegue/staging remoto, carga y concurrencia multiproceso desplegada, E2E navegador, Zernio/WhatsApp real, retención/borrado/backup-restore.

## Siguiente acción concreta

Revisar la evidencia local y los commits de BL-A01 y decidir, si corresponde, un entorno externo autorizado para validar despliegue/persistencia. Aprobar o rechazar D-01 (recomendación M2) y definir el mecanismo de coordinación concurrente de Working Memory antes de A05/A08. No iniciar BL-A02 ni provisionar recursos remotos sin nueva autorización explícita.

## Referencias y autorizaciones

- `docs/validation/TECHNICAL_REVIEW.md` (revisión PR-01/PR-02 aprobada), `docs/validation/VAL-04_MEMORY_SPIKE.md` (spike local T03/VAL-04).
- `docs/product/MVP_BACKLOG.md` (BL-A01, aceptación RF-TEN-01–RF-TEN-06, BF-01/BF-02, AI-03 parcial).
- `docs/design/IMPLEMENTATION_PLAN.md` §§3, 5, 6–12; `docs/design/PROJECT_STRUCTURE.md`; `docs/design/DATA_MODEL.md` M01; `docs/design/CONVERSATION_ENGINE_DESIGN.md` §§8.1–8.3.
- **Autorización vigente de esta sesión:** implementar BL-A01 en local aislado con datos sintéticos, instalar dependencias locales y ejecutar pruebas locales sin costo; ejecutar el spike VAL-04 con modelo/canal falsos; actualizar Vite y Zod a las versiones corregidas sin `npm audit fix --force` y reverificar todas las pruebas; realizar tres commits por propósito y `git push origin main`. Sin recursos remotos, despliegues, Evals pagadas, contratación de servicios ni modificación de `mastra-whatsapp-poc`.
- **Puerta siguiente:** revisión/aceptación de BL-A01; cualquier entorno remoto o actualización adicional de dependencias requiere autorización específica.
