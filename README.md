# gradIA chat

CRM conversacional multitenant con un asistente de IA para WhatsApp (MVP de Gradia Labs).

> **Estado (2026-12-18):** revisión técnica aprobada. **BL-A01 Aceptado** por el responsable; implementación local y staging remoto sintético verificado: frontend en https://gradia-chat-web.pages.dev y API en https://gradia-chat-backend-o2mmjv2tta-ul.a.run.app (URL de servicio actual: https://gradia-chat-backend-893518776041.us-east5.run.app). **D-01 aprobada como M2** para el historial efectivo e implementada en A05. **BL-A02**, **BL-A03** y **BL-A04** están implementados en local y desplegados/verificados en staging (sin UI nueva, el frontend mantiene la vista mínima de A01), pendientes de validar sus efectos con A05/A06/A08. **BL-A04** usa embeddings deterministas locales autorizados sin costo; D-05 real de proveedor/modelo/dimensión y calibración semántica quedan pendientes antes de A09/piloto. **BL-A05** está implementado y versionado (`e172508`) con Mastra Agent/Structured Output/Memory/PostgresStore, M2, M04, integración con configuración/catálogo/conocimiento y guardas, usando modelos deterministas locales sin costo; backend desplegado y verificado en staging con imagen `v7` y PostgresStore nativo; sigue **Pendiente de validación** por revisión, LLM real y Evals. **BL-A06** (Control Plane comercial básico y durable) está implementado en local con migración `20261217000007_m04_commercial_control.sql`, pruebas deterministas y modelos sustitutos; migración 07 aplicada en staging, imagen `v7` desplegada y verificada con RLS/grants, health y regresión API; sigue **Pendiente de validación** por revisión, LLM real y Evals. La sesión correctiva del 2026-12-18 corrigió M2 (`readOnly`), el historial de 50 mensajes recientes, la revalidación de turno/fence/lease antes de escribir Working Memory, `recentOfferRefs` solo con ofertas comunicadas y la correspondencia oferta–importe–moneda (incluida moneda pospuesta y notación `S/.`); estas correcciones están publicadas en `origin/main` y desplegadas en staging `v7` junto con A06. **BL-A07** (historial y bandeja mínima: API de conversaciones/historial con aislamiento y paginación, DTO público y UI mínima en `features/inbox`) está versionado en `origin/main` (`49e783b` backend, `5631e40` frontend), su backend está desplegado en staging `backend:v8` con API verificada y su frontend fue publicado en Cloudflare Pages (`https://gradia-chat-web.pages.dev`); falta E2E de navegador, por lo que sigue **Pendiente de validación**. **BL-A08** está **En curso**: primera fase de recepción Zernio versionada (`e3435f9`), migración 08 aplicada en staging y backend `v9` desplegado con webhook `/webhooks/zernio` verificado; faltan ejecutor de turnos/Send Gate/envío real y secretos Zernio. No hay datos reales ni Evals pagadas ejecutadas. Estado operativo detallado en [`docs/development/HANDOFF.md`](docs/development/HANDOFF.md), decisiones en [`docs/decisions/`](docs/decisions/) y recursos/procedimiento de staging en [`docs/operations/STAGING_A01.md`](docs/operations/STAGING_A01.md).

## Documentación

- [`AGENTS.md`](AGENTS.md): reglas operativas permanentes para agentes.
- [`docs/product/`](docs/product/): alcance, requisitos funcionales, flujos, backlog y RNF.
- [`docs/design/`](docs/design/): arquitectura, modelo de datos, motor conversacional, estructura e implementación.
- [`docs/development/HANDOFF.md`](docs/development/HANDOFF.md): estado actual, evidencia, bloqueos y siguiente acción.
- [`docs/validation/TECHNICAL_REVIEW.md`](docs/validation/TECHNICAL_REVIEW.md): revisión técnica PR-01/PR-02.
- [`docs/validation/VAL-04_MEMORY_SPIKE.md`](docs/validation/VAL-04_MEMORY_SPIKE.md): evidencia del spike T03/VAL-04 de Mastra Memory y Working Memory.
- [`docs/operations/STAGING_A01.md`](docs/operations/STAGING_A01.md): recursos, procedimiento, verificación y límites del staging sintético de BL-A01.
- [`docs/decisions/`](docs/decisions/): decisiones técnicas aprobadas, incluida D-01 (M2).

## Estructura

```text
apps/backend/            API Hono modular, autenticación y autorización, acceso PostgreSQL; Dockerfile de staging
apps/frontend/           Aplicación React/Vite mínima (login y vistas por rol)
supabase/migrations/     Migración M01 de identidad, tenants, roles, grants y RLS
scripts/check/           Aplicador local de migraciones con checksum y ledger
scripts/seed/            Seed sintético idempotente para dos negocios
docs/operations/         Recursos, despliegue y verificación del staging sintético
docs/                    Documentación de producto, diseño, validación y handoff
```

## Requisitos

- Node.js 24 (`v24.22.1` verificado) y npm 11 (`11.19.1` verificado).
- Docker y Supabase CLI (`3.6.0` verificado) con la pila local autorizada.
- PostgreSQL 17 local de Supabase (`17.12` verificado) para integración y el spike VAL-04.
- `psql` no es necesario para los scripts; usan `pg`/Node.

## Configuración local aislada

Los valores reales viven solo en archivos `.env.local` ignorados por Git. No copiar secretos a documentación, pruebas, commits ni logs. Usar únicamente datos sintéticos.

1. Copiar las plantillas y completar valores locales generados:
   - `.env.example` → `.env.local`
   - `apps/backend/.env.example` → `apps/backend/.env.local` (si se ejecuta el backend directamente con su propio entorno)
   - `apps/frontend/.env.example` → `apps/frontend/.env.local`
2. Iniciar Supabase local y aplicar la migración M01 con el aplicador del repositorio:
   ```bash
   supabase start
   npm ci
   npm run migrate:local
   npm run seed:local
   ```
   El runtime del backend usa el rol no privilegiado `gradia_runtime` (`DATABASE_URL`), mientras que migración y seed usan `MIGRATION_DATABASE_URL`. En entornos no locales, `DATABASE_SSL=verify-full` es el comportamiento esperado.

## Comandos principales

```bash
npm run dev:backend        # API local
npm run dev:frontend       # frontend local
npm run typecheck          # backend y frontend
npm run build              # build backend y frontend
npm test                   # unitarias y contrato (deterministas, sin costo)
npm run test:integration   # integración/seguridad local + spike VAL-04
npm run test:val04         # solo spike T03/VAL-04
npm run migrate:local      # migración local con ledger y advisory lock
npm run provision:vectors  # provisiona el índice PgVector nativo de conocimiento (M03)
npm run provision:memory   # provisiona las tablas nativas de Mastra Memory (M04)
npm run seed:local         # seed sintético idempotente (negocios, catálogo y documentos)
npm run index:local        # procesa trabajos index_document con embeddings locales sin costo
```

Las pruebas de integración y el spike requieren la pila local y `.env.local`. El spike VAL-04 usa PostgreSQL, Mastra Memory/PostgresStore reales en un esquema aislado, y modelo LLM y canal falsos deterministas: **no realiza llamadas pagadas a proveedores**. BL-A04 usa embeddings deterministas locales (`deterministic-local-v1`, 1536 dimensiones) para desarrollo/pruebas; BL-A05/BL-A06 usan modelos de agente deterministas locales (`MastraLanguageModelV2Mock`) sobre Mastra Agent/Structured Output/Memory/tools reales. El proveedor LLM y los embeddings reales quedan pendientes de autorización/Evals antes de A09/piloto.

## Staging sintético

El entorno desplegado de BL-A01 usa recursos propios y separados del laboratorio: Supabase `gradia-chat-staging` (plan Free), Cloud Run `gradia-chat-backend` en `https://gradia-chat-backend-o2mmjv2tta-ul.a.run.app` (URL de servicio actual `https://gradia-chat-backend-893518776041.us-east5.run.app`) y Cloudflare Pages `gradia-chat-web` en `https://gradia-chat-web.pages.dev`. Solo contiene datos y cuentas sintéticas. Los secretos viven en `.env.staging.local` (ignorado) y Secret Manager; no commitearlos. El procedimiento reproducible, los límites y la evidencia están en [`docs/operations/STAGING_A01.md`](docs/operations/STAGING_A01.md).

## Seguridad y alcance

- Datos exclusivamente sintéticos; sin pacientes, clientes ni conversaciones reales.
- Secretos fuera del repositorio, la imagen y el frontend; `.env.local` ignorado por Git.
- Acceso multitenant resuelto en servidor con JWT de Supabase, tres roles, membresía de un tenant por usuario, RLS y permisos SQL de mínimo privilegio.
- No se montan `MastraServer`, `/api/smoke/*` ni `/api/working-memory`.
- Dependencias actualizadas con autorización: `vite@8.4.4` y `zod@4.6.7`; `npm audit` reporta **0 vulnerabilidades**. No se ejecutó `npm audit fix --force`. Ver `HANDOFF.md`.

## Próximos pasos

Revisar y validar BL-A05/BL-A06 (backend `v8` en staging, migración 07 aplicada y verificada) y BL-A07 (backend `v8` y frontend Pages desplegados, falta E2E de navegador); BL-A08 está En curso: primera fase de recepción Zernio publicada (`e3435f9`), migración 08 aplicada en staging y backend `v9` desplegado; faltan ejecutor/Send Gate, secretos Zernio y prueba real. Las validaciones de efectos se completarán al integrarse con A08 completo. D-01 implementada en A05 con M2; la prueba multi-proceso/fencing de Working Memory queda pendiente antes de A08. D-05 está autorizada parcialmente con embeddings deterministas locales sin costo para A04; el proveedor/modelo/dimensión reales quedan pendientes antes de A09/piloto. No desplegar a producción sin autorización explícita.
