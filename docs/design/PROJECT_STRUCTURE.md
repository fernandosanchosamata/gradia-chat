# gradIA chat — Estructura del proyecto

**Versión:** 1.0 · **Fecha:** 2026-12-17  
**Estado:** Propuesta de organización técnica para revisión de OpenCode; no autoriza todavía la implementación ni la creación de recursos.  
**Principios:** Conversation Engine First · Native First · Monolito modular · Separación de responsabilidades.

## 1. Propósito y referencias

Definir cómo organizar físicamente el repositorio `gradia-chat`, dónde reside cada responsabilidad, cómo colaboran los módulos, qué código puede reutilizarse del laboratorio y cómo mantener pruebas y despliegues reproducibles. La estructura debe servir a los desarrolladores y a los agentes de programación, sin convertirse en un framework interno ni exigir implementar todo el CRM antes de probar el motor conversacional.

Fuentes de alcance: `PRODUCT_SCOPE.md`, `FUNCTIONAL_REQUIREMENTS.md`, `BUSINESS_FLOWS.md`, `MVP_BACKLOG.md`, `NON_FUNCTIONAL_REQUIREMENTS.md`. Fuentes de diseño: `ARCHITECTURE.md` (AR-01 a AR-12), `DATA_MODEL.md` y `CONVERSATION_ENGINE_DESIGN.md` (CE-01 a CE-12). Evidencia de reutilización: `FINAL_REPORT.md`, `REUSABILITY_MATRIX.md` y el repositorio `mastra-whatsapp-poc`, commit de referencia `263c67f4fd58b88629ac939e9c2dc6e69c8f87de`, previamente revisado para el diseño arquitectónico. Las versiones y capacidades validadas son las del laboratorio, no una garantía de preparación del producto para producción.

Esta especificación no reemplaza los contratos, invariantes ni criterios de aceptación de los documentos anteriores. Los nombres de archivos, rutas y agrupaciones son propuestas de implementación. Los puntos V, MD-V y CE-V abiertos conservan sus condiciones de validación. `IMPLEMENTATION_PLAN.md` establecerá el orden técnico final.

La documentación del producto se organiza en `docs/product/` (cinco documentos funcionales, incluido el backlog) y `docs/design/` (cinco documentos técnicos). El estado operativo del trabajo reside en `docs/development/HANDOFF.md`, conforme al protocolo de `IMPLEMENTATION_PLAN.md` §5. Las referencias por nombre de archivo en el resto de la documentación se resuelven dentro de esas carpetas.

## 2. Decisiones de organización

| ID | Propuesta | Criterio |
|---|---|---|
| PS-01 | Un repositorio de producto, independiente del PoC. | Backend, frontend, migraciones y documentación evolucionan juntos; no trasladar el árbol experimental por fases. |
| PS-02 | Dos aplicaciones: `apps/backend` y `apps/frontend`. | Un backend modular en Cloud Run y un frontend en Cloudflare Pages, con builds y despliegues independientes. |
| PS-03 | npm workspaces como opción inicial. | Reutilizar npm, evitar Nx/Turborepo y otras capas de tooling. Validar lockfile y build Docker desde raíz. |
| PS-04 | Backend organizado por módulos funcionales. | Cada módulo es dueño de sus reglas, consultas y persistencia; no un directorio global de todos los servicios/repositorios. |
| PS-05 | Capa de aplicación delgada para procesos que cruzan módulos. | Recibir eventos, ejecutar turnos, despachar y coordinar handoff sin dependencias circulares. |
| PS-06 | Mastra encapsulado dentro de Conversation Engine, sin recrear su API. | Agents, Memory, Tools, Structured Output y Workflows nativos; adaptadores solo en fronteras que requieren control o prueba. |
| PS-07 | Infraestructura y composición explícitas. | Dependencias creadas en bootstrap; sin service locator, contenedor de DI propio ni estado global de tenant. |
| PS-08 | Contratos públicos reducidos y secretos exclusivamente server-side. | DTOs de API no exponen WM, contratos internos, decisiones técnicas ni secretos; no compartir módulos backend con React. |
| PS-09 | Pruebas y documentación versionadas con el producto. | Tests deterministas, integración, E2E, Evals y validaciones focalizadas; ejecución pagada explícita. |
| PS-10 | Crear carpetas y archivos cuando una entrega los necesite. | El árbol objetivo no es un scaffold obligatorio; no implementar anticipadamente funcionalidades B/C ni extensiones futuras. |

No se crean paquetes por módulo de dominio, microservicios, un worker desplegable adicional por defecto, un bus de eventos general, ORM genérico, motor propio de memoria ni librería universal de agentes. Una separación física adicional requiere evidencia de necesidad y revisión de AR-01.

## 3. Árbol objetivo del repositorio

El árbol siguiente muestra la organización al completar el MVP. Las marcas A/B/C indican la etapa en que aparece el componente, no un sufijo de archivo. Las carpetas de validación y artefactos no deben convertirse en dependencias del runtime.

```text
gradia-chat/
├── README.md
├── AGENTS.md
├── package.json                  # scripts raíz y workspaces
├── package-lock.json             # propuesta: lockfile único
├── .gitignore
├── .editorconfig
├── docs/
│   ├── product/
│   │   ├── PRODUCT_SCOPE.md
│   │   ├── FUNCTIONAL_REQUIREMENTS.md
│   │   ├── BUSINESS_FLOWS.md
│   │   ├── MVP_BACKLOG.md
│   │   └── NON_FUNCTIONAL_REQUIREMENTS.md
│   ├── design/
│   │   ├── ARCHITECTURE.md
│   │   ├── DATA_MODEL.md
│   │   ├── CONVERSATION_ENGINE_DESIGN.md
│   │   ├── PROJECT_STRUCTURE.md
│   │   └── IMPLEMENTATION_PLAN.md
│   ├── decisions/                # ADR solo para decisiones relevantes
│   ├── validation/               # evidencia de V / MD-V / CE-V
│   ├── operations/               # setup, deploy, recuperación y piloto
│   └── development/
│       └── HANDOFF.md            # estado actual del trabajo; no historial completo
├── apps/
│   ├── backend/
│   │   ├── package.json
│   │   ├── tsconfig.json
│   │   ├── vitest.config.ts
│   │   ├── .env.example
│   │   ├── Dockerfile
│   │   ├── src/
│   │   │   ├── index.ts          # inicio y cierre del servidor
│   │   │   ├── bootstrap.ts      # composition root
│   │   │   ├── config/           # variables y límites de ejecución
│   │   │   ├── http/
│   │   │   │   ├── app.ts
│   │   │   │   ├── middleware/   # auth, errores, CORS, límites
│   │   │   │   ├── crm/          # rutas y DTOs del producto
│   │   │   │   ├── webhooks/     # entrada de proveedor autenticada
│   │   │   │   └── internal/     # entrada de tareas autenticada
│   │   │   ├── application/      # coordinación entre módulos
│   │   │   ├── modules/
│   │   │   │   ├── identity/              # A; alta/usuarios C
│   │   │   │   ├── assistant-config/      # A; edición C
│   │   │   │   ├── catalog/               # A; edición C
│   │   │   │   ├── knowledge/             # A; edición C
│   │   │   │   ├── conversations/         # A; modo B; contactos UI C
│   │   │   │   ├── conversation-engine/   # A; ampliaciones B/C
│   │   │   │   ├── commercial-control/    # A; efectos B/C
│   │   │   │   ├── channels/              # A; imágenes B; config C
│   │   │   │   ├── jobs/                  # A; nuevos kinds B/C
│   │   │   │   ├── delivery/              # A; takeover B; ventana C
│   │   │   │   ├── handoff/               # B
│   │   │   │   ├── attachments/           # B
│   │   │   │   └── notifications/         # C
│   │   │   └── infrastructure/
│   │   │       ├── postgres/     # pool, TLS, transacciones
│   │   │       ├── supabase/     # clientes Auth/Storage
│   │   │       ├── secrets/      # resolución de referencias, no valores
│   │   │       └── observability/# logs, correlación, métricas
│   │   └── tests/
│   │       ├── unit/
│   │       ├── integration/
│   │       ├── contract/
│   │       ├── security/
│   │       └── helpers/
│   └── frontend/
│       ├── package.json
│       ├── tsconfig.json
│       ├── vite.config.ts
│       ├── .env.example
│       ├── index.html
│       ├── src/
│       │   ├── main.tsx
│       │   ├── app/             # arranque, sesión y navegación
│       │   ├── api/             # cliente HTTP y DTOs públicos
│       │   ├── features/
│       │   │   ├── auth/        # A
│       │   │   ├── inbox/       # A; atención manual B; filtros C
│       │   │   ├── tickets/     # B
│       │   │   ├── contacts/    # C
│       │   │   ├── businesses/  # C (superadministrador)
│       │   │   ├── users/       # C
│       │   │   ├── assistant/   # C
│       │   │   ├── catalog/     # C
│       │   │   ├── knowledge/   # C
│       │   │   └── whatsapp/    # C
│       │   └── ui/              # componentes realmente compartidos
│       └── tests/              # componentes / navegación E2E
├── supabase/
│   ├── config.toml o config admitida por CLI
│   └── migrations/             # M01–M09 según DATA_MODEL
├── evaluations/
│   ├── README.md
│   ├── datasets/               # casos Golden adaptados y sintéticos
│   ├── assertions/             # verificaciones deterministas
│   ├── rubrics/                # rúbricas de calidad
│   ├── runners/                # motor real / canal de prueba
│   └── judges/                 # juez selectivo
├── scripts/
│   ├── seed/                   # dos negocios de prueba, no clientes reales
│   ├── check/                  # verificaciones de entorno y conexiones
│   └── deploy/                 # comandos reproducibles, sin secretos
└── .github/workflows/           # CI; despliegue protegido cuando se apruebe
```

`config.toml o config admitida por CLI` representa una elección de formato, no un nombre de archivo literal. Validar la versión instalada de Supabase CLI y mantener un único archivo efectivo. Se propone `.dockerignore` en la raíz si Docker utiliza el contexto raíz del monorepo. No se exige un paquete `packages/shared`: solo extraer `packages/contracts` si aparece duplicación real de contratos públicos o una necesidad de generación de tipos comprobada. No se crea `packages/domain`, `packages/mastra-wrapper` ni `packages/utils` en A.

### 3.1. Repositorio y dependencias

- Cada aplicación declara sus dependencias directas. Las dependencias backend (`pg`, Mastra, clientes de servicio, Hono) no forman parte del bundle del frontend. Evaluaciones y herramientas de desarrollo no se empaquetan como runtime del servicio.
- Baseline de versiones: Node 24, TypeScript 6, Mastra core 1.89.0, memory 1.44.0, pg 1.40.1, Hono y Zod según smoke; React 19 y Vite 8. Confirmar compatibilidad y lockfile antes de A01. No elegir versiones nuevas por defecto. No heredar DuckDB, LibSQL, shell/workspace ni herramientas generales del baseline.
- Preferir ESM, TypeScript estricto y scripts npm reproducibles. Usar la configuración de compilación adecuada a Node y Vite por separado. esbuild es candidato para el backend por evidencia del smoke; no declarar el build del workspace probado sin ejecutarlo.
- Si npm workspaces y la estrategia de build introducen problemas innecesarios, conservar dos `package.json` y lockfiles independientes como el smoke, documentando PS-03. El modelo de dominio y el despliegue no dependen de esta elección.

## 4. Backend: módulos y propiedad

| Módulo | Responsabilidad exclusiva | Persistencia / contrato principal | Entregables |
|---|---|---|---|
| `identity` | Identidad y permisos por tenant; provisioning autorizado. | `tenants`, `tenant_members`, `platform_admins`; resolver actor y autorizar. | A01, C01 |
| `assistant-config` | Configuración y políticas estructuradas; activación/revisión. | `assistants`; configuración vigente y capacidades. | A02, C02 |
| `catalog` | Productos/servicios, variantes, precio y elegibilidad. | `catalog_items`, `catalog_variants`; `searchCatalog`, `getOffer`. | A03, C03 |
| `knowledge` | Documentos, indexación, vigencia y recuperación semántica. | `knowledge_documents` + índice nativo PgVector; `searchKnowledge`. | A04, C04 |
| `conversations` | Contactos, historial oficial, identidad de conversación, modo y seguimiento. | `contacts`, `conversations`, `messages`, `turns`, `conversation_reads`; lectura y mutaciones autorizadas. | A07, B01, C05 |
| `conversation-engine` | Interpretación, contexto, memoria nativa, respuesta candidata y guardas. | Mastra Memory/PostgresStore; `processTurn` y `TurnResult` de CE §4. No despacha. | A05, A09 |
| `commercial-control` | Decisiones, acciones comerciales y ledger de efectos. | `commercial_state`, `commercial_actions`; `evaluateAction`, `executeAuthorizedAction`. | A06, B02/B04 |
| `channels` | Conexión, normalización, autenticidad y adaptador Zernio. | `channel_connections`, `channel_events`; contrato de canal. | A08, B03, C06 |
| `jobs` | Registro durable, adquisición, lease/fence, recuperación y resultados de trabajo. | `jobs`; puerto de ejecución diferida. | A04/A08, B/C |
| `delivery` | Send Gate, autorización de envío, orden y reconciliación. | Opera por contratos de conversaciones/jobs/canal, no duplica mensajes. | A08, B01, C06 |
| `handoff` | Derivación, tickets, suspensión coordinada y resolución. | `tickets`; `requestHandoff`, `resolveTicket`. | B02, B04, B05 |
| `attachments` | Validación, descarga y acceso privado a imágenes. | `attachments`, Supabase Storage. | B03 |
| `notifications` | Notificación por correo de derivación, resultado y reintento. | `notification_recipients`, `ticket_emails`. | C07 |

Los códigos de entregable se refieren a `BL-*` de `MVP_BACKLOG.md`. Los 21 nombres de tablas de `DATA_MODEL.md` conservan su propietario lógico. `delivery` no tiene una tabla de historial paralela. `jobs` es infraestructura de aplicación durable, no un reemplazo de los Workflows de Mastra ni un nuevo producto de colas.

### 4.1. Organización interna mínima de un módulo

```text
modules/catalog/
├── index.ts                 # exportaciones públicas del módulo
├── catalog.types.ts         # tipos y resultados del dominio
├── catalog.service.ts       # consultas y reglas de negocio
├── catalog.repository.ts    # contrato, si hace falta sustituir persistencia
└── postgres-catalog.repository.ts
```

Es una guía, no un patrón obligatorio. Para un módulo pequeño basta un servicio y un archivo de persistencia con tipos próximos. Añadir `domain/`, `application/` o `adapters/` dentro de un módulo solo cuando su complejidad lo justifique. No crear una interfaz por función ni repetir DTO, entidad, modelo y mapper si representan el mismo contrato sin cruzar una frontera. Los schemas Zod validan fronteras externas y contratos que requieren comprobación en runtime; los tipos TypeScript no sustituyen dicha validación.

Las rutas Hono traducen entrada/salida y delegan; no contienen SQL ni prompts. Un servicio puede utilizar sus repositorios, reglas puras y contratos de otros módulos. Los repositorios no leen el contexto HTTP ni el LLM; reciben alcance autorizado, parámetros validados y transacción explícita cuando corresponda. Consultas intermodulares se realizan a través de una operación pública; el propietario define integridad y escritura. Una transacción compartida puede coordinar dos módulos sin HTTP interno ni acceso directo arbitrario a tablas ajenas.

### 4.2. Coordinación entre módulos y dirección de dependencias

```mermaid
flowchart TB
    HTTP[HTTP / Webhooks / Internal tasks] --> APP[Application use cases]
    APP --> ENG[Conversation Engine]
    APP --> CV[Conversations / Channels / Jobs / Delivery / Handoff]
    ENG --> MS[Mastra nativo y adaptadores locales]
    ENG --> CONF[Assistant Configuration]
    ENG --> CAT[Catalog]
    ENG --> KNO[Knowledge]
    ENG --> CP[Commercial Control]
    CP --> CAT
    APP --> ID[Identity & Tenancy]
    CV --> PORTS[Contratos públicos de módulos]
    CONF --> DB[Adaptadores PostgreSQL / Storage]
    CAT --> DB
    KNO --> DB
    CP --> DB
    CV --> DB
```

Reglas de imports:

1. `index.ts` y `bootstrap.ts` construyen dependencias concretas; los demás componentes no importan bootstrap. `http/` y los casos de uso pueden consumir contratos públicos. Dominio y repositorios no importan Hono ni React.
2. Los casos de uso transversales pueden coordinar módulos sin mover sus reglas. Ejemplos: registrar evento + encolar turno, finalizar candidato + crear trabajo de envío, confirmar ticket + suspender IA. Deben respetar la frontera transaccional de `DATA_MODEL.md` §9.5 y §10.
3. El motor recibe operaciones de catálogo, conocimiento, memoria, control y conversaciones. No conoce el cliente HTTP Zernio, Cloud Tasks, JWT de navegador ni transporte de correo. Los adaptadores concretos de salida quedan en los módulos que los poseen.
4. Control Plane no importa el Commercial Agent. Las tools traducen solicitudes al dominio y nunca aceptan un tenant/fence/importe propuesto por el modelo como autoridad. En B, si una acción necesita handoff, usar el contrato de acción autorizado conectado en composición; handoff no vuelve a llamar al motor o a la tool. No crear un ciclo `commercial-control ↔ handoff`.
5. `jobs` desconoce el LLM y el dominio de tickets; handlers explícitos de aplicación coordinan los tipos de trabajo soportados. `delivery` no regenera respuestas; `channels` no inicia inferencia; la ejecución del trabajo no concede por sí sola autorización.
6. `infrastructure/` contiene utilidades técnicas de bajo nivel, no servicios de negocio ni una capa de repositorio universal. El módulo propietario contiene SQL y mapeos de sus tablas. No usar un directorio `shared` para eludir límites. Un `TenantId` o un alcance autorizado podrá vivir en el contrato público de identidad, no en un singleton mutable.

No se requiere introducir un framework de análisis de dependencias. Al comienzo basta revisión de imports, `tsc` y tests; automatizar restricciones con herramienta existente o regla de lint si el tamaño lo justifica.

## 5. Conversation Engine: organización detallada

```text
modules/conversation-engine/
├── index.ts
├── turn-orchestrator.ts
├── turn.types.ts             # TurnRef, AuthorizedTurnContext, TurnResult
├── context/
│   ├── context-builder.ts
│   └── instructions.ts      # prompt base protegido + configuración autorizada
├── semantic/
│   ├── semantic-agent.ts
│   ├── semantic.schema.ts
│   └── semantic-validator.ts
├── agents/
│   ├── commercial-agent.ts
│   └── mastra-runtime.ts    # composición de Agents y Memory nativos
├── memory/
│   ├── working-memory.schema.ts
│   └── memory-adapter.ts    # historial efectivo/WM: sujeto a CE-V01/02
├── tools/
│   ├── catalog.tools.ts
│   ├── knowledge.tools.ts
│   └── commercial.tools.ts
├── guards/
│   ├── visibility.guard.ts
│   └── response.guard.ts
└── workflows/                # solo cuando se justifique; no scaffold obligatorio
```

| Elemento | Regla de organización |
|---|---|
| `turn-orchestrator` | Aplica secuencia CE §5; la lógica de reintento de trabajos y envío vive fuera del motor. No duplicar agent loop de Mastra. |
| `semantic` | Contrato estructurado, normalización y validación de evidencias. Quitar enums de servicio de Senses; no persistir intenciones efímeras en WM. |
| `context` | Configuración, historial efectivo, WM, selección, autoridad de fuentes. El prompt base queda versionado en código; no exponerlo al administrador. |
| `memory` | Delegar a Mastra Memory + PostgresStore. Resolver CE-V01/02 antes de fijar método de sincronización y corrección; no crear una segunda WM o escribir directamente en tablas nativas. |
| `tools` | `createTool` con schemas y resultados públicos; solo traduce al servicio. Las reglas y efectos viven en los módulos propietarios. No tool de WhatsApp, SQL, correo, pago ni búsqueda web abierta. |
| `guards` | Revisar candidato y evidencia antes de dejarlo listo para despacho. Generalizar guardas de visibilidad/referencias y validar grounding CE-V05. El Send Gate tiene una función diferente: autorización final de envío. |
| `workflows` | Usar `createWorkflow`/`createStep` donde aporte una secuencia verificable (CE §9.3). No workflow por cada intención ni wrapper universal. |

`mastra-runtime.ts` configura la infraestructura de IA para la aplicación; no construye una nueva instancia global por cada conversación sin evidencia. `RequestContext` y contexto autorizado son propios de cada turno y nunca se comparten como variables mutables entre requests. Resolver `threadId`/`resourceId` desde la conversación y el contacto, no desde el operador. La composición concreta de tools, actualización de WM y carga de contexto debe respetar CE-V01 a CE-V05. No agregar Observational Memory ni extractor de memoria anticipadamente.

### 5.1. Componentes específicos de conocimiento, canal y entrega

- `knowledge`: servicio documental, repositorio, indexación/fragmentación, adaptador de embeddings y PgVector. Un único campo `content` del documento; índice nativo de fragmentos como proyección con revisión. No duplicar el índice en una tabla propia de embeddings ni utilizar Knowledge alpha como base del producto.
- `channels`: un contrato normalizado y adaptador `zernio/` con verificación de eventos, mapeo y cliente HTTP. El contrato externo exacto se valida en V-05/CE-V07. Nada de adaptadores vacíos para otros proveedores.
- `jobs`: contratos de job y persistencia, handlers registrados explícitamente desde `application/`. Mantener la base durable como autoridad de trabajo; Cloud Tasks/Scheduler o alternativa se validan en V-04/MD-V04/CE-V08. La carpeta del adaptador de transporte se elige después de la validación; no asumir costos ni mecanismos remotos aprobados.
- `delivery`: servicio de despacho, Send Gate y reconciliación. Controlar lease, revisiones, estado del asistente, modo, permisos y resultado incierto según etapa. La transición especial del aviso de handoff se coordina con el servicio de B, no se implementa como bypass genérico de seguridad.

## 6. API e infraestructura

Separar las tres fronteras de entrada de AR §5/10. Los prefijos siguientes son orientativos, no un contrato de endpoints cerrado.

| Entrada | Ubicación | Acceso |
|---|---|---|
| CRM (`/api/...`) | `http/crm/` | JWT Supabase, rol y tenant resueltos en servidor. DTOs públicos. |
| Webhook (`/webhooks/zernio/...`) | `http/webhooks/` | Autenticidad del proveedor según contrato real, límites, persistencia de evento antes de acuse. No exigir JWT de usuario CRM. |
| Tareas (`/internal/...`) | `http/internal/` | Identidad de servicio verificada y alcance del trabajo reconstruido. No expuestas como API de usuario; no confiar solo en prefijo o CORS. |
| Health | `http/app.ts` o ruta pequeña | Información mínima, sin secretos ni estado de tenants. |

En un servicio Cloud Run alcanzable por navegador/webhook, una ruta interna debe verificar autenticación de servicio independientemente de su nombre y de la política de ingreso general del servicio. Probar invocaciones sin credencial y con identidad incorrecta. Las rutas genéricas de `MastraServer`, `/api/working-memory`, `/api/smoke/*` y herramientas de laboratorio no se montan en la API pública del producto. Studio solo en entorno local/staging aislado, si se necesita y se autoriza.

`infrastructure/postgres` centraliza pool y TLS verificado, transacciones y cierre ordenado; no centraliza todos los queries de negocio. `infrastructure/supabase` construye clientes de Auth y Storage con privilegios adecuados a su propósito. Mantener separados roles de migración y runtime y controlar permisos efectivos también en objetos nativos de Mastra/PgVector. `config/` valida al arranque valores requeridos según entorno/capacidad; usar referencias de secretos para credenciales de conexión. No imprimir valores sensibles en errores ni compilar secretos en Vite. Correlación técnica por tenant/conversación/mensaje/turno/operación con minimización, conforme a RNF.

## 7. Frontend: CRM incremental

La interfaz es React + Vite, sin construir un design system completo antes de tener conversaciones útiles. Las features contienen componentes, estado y llamadas de su responsabilidad. `api/` centraliza cliente HTTP, tratamiento de sesión y errores; `ui/` solo componentes realmente reutilizados. Elegir router y estrategia de estado después de identificar necesidad; no añadir un framework global de estado para el listado inicial.

| Etapa | Interfaz que se construye | No construir aún |
|---|---|---|
| A | Login/logout, sesión, listado e historial, estados básicos de carga/error, acceso autorizado. | Formularios completos, contactos administrativos, filtros, dashboards. |
| B | Modo manual/automático, envío manual, tickets, seguimiento y visualización privada de imágenes. | Correos, analítica avanzada, asignación/SLA. |
| C | Alta de negocio/usuarios, asistente, catálogo, documentos, conexión WhatsApp, contactos, búsqueda/filtro y no leídos. | Constructor de workflows, campos dinámicos, plantillas, facturación. |

Supabase Auth autentica al navegador; la API backend es el acceso al dominio. No llamar tablas de negocio directamente con el cliente Supabase ni importar `modules/` del backend. El backend decide permisos aun si la UI oculta botones. Mostrar el historial efectivo del canal, no candidatos ni mensajes internos de Mastra. Un fallo/incertidumbre de envío no se muestra como éxito. El hilo no depende de `localStorage` ni del operador; tras recarga se recupera desde fuente persistente autorizada. No incorporar un chat web de cliente final, streaming ni otros canales por anticipación.

## 8. Persistencia y migraciones

- `supabase/migrations/` es la fuente versionada de DDL propia (esquema lógico `app`, tablas, FKs, índices, roles, grants y RLS). Aplicación incremental M01–M09 según `DATA_MODEL.md` §14. Nombres de migración únicos/ordenados de acuerdo con la CLI elegida.
- Los objetos nativos de Mastra y PgVector se inicializan mediante procedimientos soportados por las librerías fijadas y controlados por despliegue; validar V-03 y MD-V02. No editar sus tablas como si fueran entidades propias ni ejecutar DDL concurrente en cada réplica sin evidencia de seguridad.
- Probar base vacía, actualización desde versión anterior y accesos efectivos. Las modificaciones destructivas exigen estrategia de recuperación; no prometer rollback SQL universal. No copiar las tablas `smoke_*`, la contraseña seed ni usuarios experimentales.
- `scripts/seed/` genera únicamente datos sintéticos de al menos dos negocios con ofertas y conocimiento diferentes. La carga inicial de catálogo, configuración, documentos y conexiones de prueba permite A sin panel administrativo. Las credenciales se obtienen de un entorno autorizado, no de constantes.
- No crear tablas de recibos, pagos, pedidos, inventario ni atributos dinámicos. La imagen de comprobante es un adjunto en B, no un registro de pago validado. No agregar JSONB de catálogo ni formularios dinámicos.

## 9. Pruebas, Evals y evidencia

Las pruebas se organizan por propósito y por módulo, no por fase histórica del laboratorio. Cada caso referencia RF/RNF/BF/BL o validación técnica cuando aporta trazabilidad.

| Ubicación | Qué verificar | Ejecución |
|---|---|---|
| `apps/backend/tests/unit/` | Schema semántico, merge de WM, elegibilidad, autorización, transiciones, guardas, mapeos. | Determinista, sin LLM remoto. |
| `apps/backend/tests/contract/` | DTOs públicos, schemas de tools, normalización de canal y resultados de acción. | Fakes/fixtures representativos; no afirmar integración real. |
| `apps/backend/tests/integration/` | PostgreSQL, Mastra Memory, PgVector, repositorios, jobs, efectos, persistencia tras reinicio, carreras. | Base de prueba aislada y adaptadores controlados; no usar datos reales. |
| `apps/backend/tests/security/` | Dos tenants, roles, acceso directo, identidad de servicio, fugas RAG, inyección y autorización final. | Bloqueantes; ampliar imágenes B y administración C. |
| `apps/frontend/tests/` | Sesión, recarga de historial, navegación, permisos visibles, estados y accesibilidad básica. | Tests de componentes y E2E según alcance, sin datos reales. |
| `evaluations/` | Golden multitur­no, continuidad, múltiples intenciones, correcciones, RAG, calidad lingüística. | Motor real; ejecución con LLM/juez explícitamente autorizada y acotada. |
| `docs/validation/` | V-01 a V-10 y validaciones MD/CE correspondientes. | Hipótesis, versión, prueba, resultado, límites, decisión. No es evidencia de test por sí sola. |

Conservar `GOLDEN_CONVERSATIONS.md` del laboratorio como referencia, sin modificarlo allí. Copiar/adaptar únicamente casos compatibles con el MVP a datasets versionados del producto; identificar ID de origen, configuración y criterios. Separar casos de Senses sintéticos de casos genéricos de plataforma. El juez se usa para naturalidad, calidez, claridad y otros aspectos semánticos, nunca como única comprobación de importes, permisos, estados, duplicados o crisis. No se añade un juez al runtime comercial. Reportes sensibles, resultados voluminosos y traces quedan fuera del repo; conservar evidencia saneada y reproducible.

Pruebas de interés prioritario: CE-V01/02 (historial efectivo y WM), CE-V05 (grounding y guardas), CE-V08 (durabilidad/Send Gate), MD-V02 (grants y objetos nativos), además de recuperación e aislamiento RAG y Zernio. Antes de ampliar a B/C cerrar la puerta correspondiente, no esperar a tener todas las pantallas para medir calidad. No confundir las 98 pruebas deterministas ni los checks del smoke con pruebas ya ejecutadas sobre `gradia-chat`.

## 10. Scripts, configuración y CI/CD

Propuesta de nombres de scripts de raíz, a definir cuando se cree el repositorio. No son comandos actualmente disponibles en `gradia-chat`.

| Script | Propósito |
|---|---|
| `npm ci` | Instalar dependencias reproducibles desde lockfile; ajustar si se eligen lockfiles independientes. |
| `npm run dev:backend`, `dev:frontend` | Ejecutar aplicaciones locales de forma independiente. |
| `npm run typecheck`, `build` | Verificar tipos y compilar aplicaciones, sin contactar proveedores innecesariamente. |
| `npm test` | Suite determinista por defecto, sin llamadas facturables. |
| `npm run test:integration` | Integración con base aislada y servicios de prueba autorizados. |
| `npm run test:e2e` | Recorridos de navegador y API de staging/prueba. |
| `npm run eval:live` | Lote de Evals real con autorización, selección de casos, límites y reporte de consumo. |
| `npm run db:check`, `db:migrate`, `seed:synthetic` | Operaciones explícitas y con selección segura de entorno. No apuntar por defecto a piloto o cliente. |

CI mínimo: instalación reproducible, typecheck, build, pruebas deterministas, integración aislada según cambio y revisión de secretos. Evals vivas y pruebas remotas usan una ejecución separada con aprobación y presupuesto; no se ejecutan en cada pull request sin autorización. Los despliegues se habilitan por entorno protegido después de validar el pipeline; las migraciones se ejecutan mediante paso controlado, no desde cualquier rama. No introducir release orchestration compleja.

**Backend:** Dockerfile en `apps/backend`, contexto de build de raíz si se elige workspace; comprobar dependencias de producción, usuario no root y build reproducible sin copiar `.env` o artefactos de evaluación. `Cloud Run` sirve API, webhooks y handlers internos en un backend desplegable según AR-01. El mecanismo durable, cuotas, instancia/pool y autenticación de tareas quedan sujetos a validación y presupuesto.

**Frontend:** build Vite independiente desde su workspace, salida estática para Cloudflare Pages; validar paths, origen CORS y variables de entorno públicas. No fijar comandos de deploy sin comprobar herramientas instaladas. No desplegar desde un bundle que incluya módulos backend.

**Entornos:** desarrollo local, staging sintético y piloto separado. Cada uno tiene configuración, DB/Auth/Storage, credenciales y límites autorizados; no heredar recursos o presupuesto del smoke. `.env.example` solo nombres y placeholders; `.env*` reales, credenciales, reportes sensibles, tokens y bases locales se excluyen del versionado. Claves de proveedor y DB se resuelven en backend; frontend solo URL de API y datos públicos de Auth necesarios. El certificado CA público, si se utiliza, se gestiona según estrategia TLS verificada. No deshabilitar validación TLS.

## 11. Mapeo inicial de reutilización

Rutas de origen relativas a `mastra-whatsapp-poc`, commit de referencia citado en §1. `smoke/` en la tabla abrevia `experiments/cloudrun-smoke/backend/`. Los destinos son orientativos; el inventario definitivo, revisión de dependencias y pruebas de compatibilidad se completan en `IMPLEMENTATION_PLAN.md`.

| Origen | Destino en backend / pruebas | Tratamiento |
|---|---|---|
| `src/phase2/schemas/semantic.ts`, `smoke/src/semantic.ts` | `conversation-engine/semantic/` | Adaptar schema y validación; retirar enums específicos Senses. |
| `src/phase2/schemas/working-memory.ts`, `smoke/src/working-memory.ts` | `conversation-engine/memory/` | Conservar patrón Zod estricto y scope thread; validar correcciones, persistencia e historial efectivo. |
| `smoke/src/agents.ts`, `instructions.ts`, `src/phase4/agents.ts` | `conversation-engine/agents/`, `context/` | Reutilizar patrón nativo; explicitar orquestación y configuración dinámica real. |
| `src/phase2/guards/visibility.ts`, `src/phase4/guards.ts`, `smoke/src/internal-refs.ts` | `conversation-engine/guards/` | Generalizar reglas y comprobar candidato bloqueado/descartado. |
| `src/phase2/fixtures/catalog.ts`, `smoke/src/catalog.ts`, `tenants.ts` | `catalog/`, `assistant-config/`, fixtures de test | Reusar invariantes/patrón; sustituir fixtures por modelo persistente, no hardcodear Senses. |
| `smoke/src/control-plane.ts` | `commercial-control/`, `handoff/` | Adaptar reglas, persistencia y transacciones; no copiar pagos, correos simulados ni asumir locks suficientes para turnos. |
| `src/phase3/tools.ts`, `workflows.ts`, equivalentes smoke | `conversation-engine/tools/`, `workflows/` | Reusar contratos y patrones aplicables; no portar tools de comprobantes/pago. |
| `smoke/src/vector.ts` | `knowledge/` | Reusar PgVector, embedding y filtro tenant; añadir fragmentación y vigencia. |
| `smoke/src/auth.ts`, `db.ts`, `config.ts`, `storage.ts` | `identity/`, `infrastructure/`, `config/`, `attachments/` | Reusar patrones de Auth, TLS, pool, URL firmada; endurecer permisos, archivos y secretos. |
| `smoke/src/app.ts`, `index.ts`, `Dockerfile` | `http/`, bootstrap y build backend | Adaptar Hono/arranque, retirar endpoints de smoke y exposición genérica Mastra. |
| `experiments/cloudrun-smoke/supabase/migrations/20261216000001_smoke_schema.sql` | `supabase/migrations/` | Referencia técnica; migraciones nuevas del producto, sin datos ni tablas experimentales. |
| `experiments/cloudrun-smoke/frontend/src/` | `apps/frontend/src/` | Reusar login/cliente/build e historial básico; verificar recarga, permisos y fuente oficial. |
| `tests/phase2/` a `tests/phase5/`, `src/phase5/judge.ts`, `smoke/scripts/` | suites de producto, `evaluations/`, scripts | Adaptar a casos y contratos actuales; no ejecutar todo el laboratorio ni incluir credenciales. |

No reutilizar el baseline `src/mastra` con herramientas generales, el Control Plane en `Map` como persistencia, el Worker experimental Free, Knowledge alpha como único RAG ni `smoke_receipts`. `REUSABILITY_MATRIX.md` clasifica la mayoría de componentes como reutilizables con adaptación, no directamente listos para producto. Registrar cambios y preservar pruebas pertinentes.

## 12. Convenciones y guía para agentes de programación

- Identificadores de código en inglés; nombres de negocio y contenido configurables en el idioma correspondiente. Mantener significado y traducción de estados de `DATA_MODEL.md`; no introducir variantes inconsistentes de enums. Usar nombres de archivo consistentes (`kebab-case.ts`, componentes React `PascalCase.tsx` como propuesta).
- Los servicios reciben contexto autorizado explícito. Los IDs externos son opacos; no confundir `threadId`, `conversationId`, `contactId`, `turnId`, `messageId` y `jobId`. Los límites del dominio y errores esperados se representan mediante resultados discriminados cuando aporte claridad; no devolver errores crudos a usuarios.
- La regla de negocio vive una sola vez en su módulo propietario. No duplicarla en prompts, handlers, componentes UI o SQL de otros módulos; las restricciones DB complementan el servicio. Las políticas comerciales estructuradas no se convierten en texto ejecutable ni DSL.
- `AGENTS.md` debe ser una guía operativa breve: leer alcance/backlog/diseño pertinente, no expandir MVP, no modificar PoC, respetar fronteras, reutilizar Mastra nativo, no usar datos reales ni secretos, ejecutar pruebas correspondientes y dejar evidencia. No copiar todos los documentos dentro de `AGENTS.md`.
- Al iniciar una tarea, identificar BL/RF/RNF y condiciones de salida; revisar decisiones y código reutilizable, implementar el cambio mínimo, probar y actualizar evidencia. Si el diseño contradice una API real, reproducir y documentar el problema y proponer ajuste antes de sustituir una capacidad nativa. No inventar resultados ni marcar una tarea terminada por compilar solamente.
- Documentar ADR cuando cambie una decisión arquitectónica o una validación cierre una alternativa importante (historial/WM, grants, cola durable, send gate, proveedor). No crear ADR por cada archivo. El versionado técnico de código/prompts/fixtures no implica interfaz de versionado para clientes.

## 13. Incorporación incremental y condiciones de revisión

| Entrega | Estructura que se incorpora | Evidencia |
|---|---|---|
| A01 | raíz, backend mínimo, identity, infraestructura, migraciones iniciales, CI básico | arranque, dos tenants, permisos, persistencia y build reproducible |
| A02–A04 | configuración, catálogo, knowledge, indexación durable según necesidad | fuentes autorizadas, filtros, vigencia y datos sintéticos |
| A05–A06 | motor Mastra, contexto, memoria, semantic, tools, guardas y control comercial | CE-V01/02/05 y pruebas de turnos/acciones; sin interfaz administrativa |
| A07–A09 | conversaciones, bandeja mínima, canal, jobs, delivery y evaluaciones | recorrido real de prueba, deduplicación, fallos y calidad revisada |
| B01–B05 | atención manual, handoff, imágenes, reglas de seguridad, pruebas ampliadas | takeover, ticket durable, escalamiento y archivos privados |
| C01–C08 | formularios, contactos, permisos administrativos, ventana y correo | aceptación integral, privacidad, recuperación y aprobación piloto |

Es un mapeo físico de entregas, no una nueva secuencia que sustituya al backlog. Los fundamentos de seguridad, identidad conversacional y persistencia se introducen cuando los exige la primera funcionalidad, no al construir su pantalla. Por ejemplo, los contratos de conversaciones/mensajes/turnos necesarios para probar A05 y los jobs necesarios para A04 pueden comenzar antes de A07/A08; eso no adelanta bandeja avanzada ni administración. Las dependencias y criterios de `MVP_BACKLOG.md` y lotes de `DATA_MODEL.md` prevalecen.

### 13.1. Validaciones de estructura antes de crear el producto

| ID | Validación propuesta | Resultado esperado |
|---|---|---|
| PS-V01 | Contrastar npm workspaces, lockfile, esbuild, Docker context y build Vite con dependencias fijadas. | Dos builds reproducibles sin dependencias backend en cliente. |
| PS-V02 | Revisar composición de módulos e imports, incluyendo acciones que coordinan transacciones. | Sin ciclos ni rutas que eludan servicios de autorización; motor invocable sin canal HTTP. |
| PS-V03 | Confirmar esquema SQL, provisioning nativo, permisos y estructura de migrations. | Alineación con V-03 y DATA_MODEL, sin DDL nativa inventada. |
| PS-V04 | Definir scripts, separación de tests/Evals, ambientes y límites. | Suite por defecto sin llamadas pagadas, pruebas remotas aisladas y artefactos protegidos. |
| PS-V05 | Contrastar mapeo con código y pruebas reales del PoC. | Inventario de reutilización verificable, descartes y riesgos registrados. |
| PS-V06 | Revisar frontera pública/interna, composición de jobs y delivery. | V-04/V-05 y CE-V08 conservados; sin endpoints internos abiertos ni mecanismo de cola asumido. |

Estas verificaciones son de diseño y validación focalizada; no obligan a implementar todos los módulos ni a contratar servicios antes de aprobar el producto. PS-V01 puede resolverse con un build mínimo local cuando se autorice; no es una prueba ya ejecutada. Las validaciones B/C se cierran en su etapa pertinente según los documentos de diseño. Las decisiones sobre Cloud Tasks, integración del historial efectivo con Mastra y concurrency/Send Gate no quedan resueltas por darles una carpeta.

## 14. Siguiente paso

Generar `IMPLEMENTATION_PLAN.md`, con secuencia técnica incremental, validaciones bloqueantes por entrega, estrategia de reutilización y criterios de cierre. Después, OpenCode debe revisar los cinco documentos funcionales y los cinco técnicos contra el código real y confirmar o proponer ajustes justificados. No crear aún el repositorio definitivo ni modificar el PoC como consecuencia de este documento.

La estructura se considera adecuada si permite incorporar el motor conversacional primero, mantener independencia del canal y del frontend, verificar seguridad e integridad de datos y completar las funciones de B/C sin refactorizar por anticipación. El objetivo no es tener todos los directorios creados, sino responsabilidades claras y software comprobable.
