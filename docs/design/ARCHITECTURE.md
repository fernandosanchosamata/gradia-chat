# gradIA chat — Arquitectura del MVP

**Versión:** 1.0 · **Fecha:** 2026-12-17  
**Estado:** Propuesta arquitectónica para revisión y validación técnica; no autoriza aún implementación ni contratación.  
**Producto:** gradIA chat · Gradia Labs.  
**Principios:** Conversation Engine First · Native First · Multitenant by Design.

## 1. Propósito y fuentes

Definir la estructura técnica del producto, las responsabilidades de sus componentes, sus límites, las integraciones, la persistencia, los flujos críticos y las decisiones que deben validarse antes de construir `gradia-chat`. La arquitectura permite entregar primero el motor conversacional y posteriormente completar el CRM, sin trasladar indiscriminadamente el laboratorio al producto.

Fuentes normativas de alcance: `PRODUCT_SCOPE.md`, `FUNCTIONAL_REQUIREMENTS.md`, `BUSINESS_FLOWS.md`, `MVP_BACKLOG.md` y `NON_FUNCTIONAL_REQUIREMENTS.md` (v1.0). Fuentes de evidencia: `FINAL_REPORT.md`, `REUSABILITY_MATRIX.md`, `DECISIONS.md` y `package.json` del laboratorio y del smoke. Se contrastó el código y la migración del repositorio [mastra-whatsapp-poc](https://github.com/fernandosanchosamata/mastra-whatsapp-poc) en el commit `263c67f4fd58b88629ac939e9c2dc6e69c8f87de`. Las conclusiones del laboratorio son evidencia de viabilidad, no de cumplimiento de requisitos del nuevo producto.

Este documento fija decisiones de arquitectura **propuestas** y sus condiciones de validación. `DATA_MODEL.md` detallará entidades, claves, restricciones y migraciones; `CONVERSATION_ENGINE_DESIGN.md`, contratos y orquestación del turno; `PROJECT_STRUCTURE.md`, organización del repositorio; `IMPLEMENTATION_PLAN.md`, secuencia técnica y reutilización. Los RF, RNF, BF y BL conservan su significado original.

## 2. Decisiones de arquitectura

| ID | Decisión propuesta | Justificación y consecuencia |
|---|---|---|
| AR-01 | Monolito modular Node.js/TypeScript con Hono | Un único backend desplegable, módulos de dominio y adaptadores separados. Menor complejidad operativa que microservicios para el MVP. |
| AR-02 | Mastra como núcleo de IA | Usar Agent, Structured Output, Memory, Working Memory, RequestContext y Tools; Workflows donde aporten una secuencia útil. No reconstruir capacidades nativas ya validadas. |
| AR-03 | Control Plane de dominio propio, determinista y durable | Los LLM interpretan y redactan; las reglas y acciones comerciales se validan en código, con PostgreSQL como fuente de estado. |
| AR-04 | Cloud Run + Supabase + Cloudflare Pages | Base tecnológica validada por el smoke. Entornos y recursos propios del producto, no el entorno experimental ni el del cliente. |
| AR-05 | PostgreSQL compartido con aislamiento lógico por tenant | Claves, restricciones, consultas y autorización por tenant; mínimo privilegio y RLS como defensa complementaria. Sin base independiente por negocio en el MVP. |
| AR-06 | Identidad conversacional independiente del operador | El hilo pertenece a una conversación del negocio con un contacto y una conexión, no a un usuario del CRM. |
| AR-07 | Canal desacoplado por contrato normalizado | Zernio es el único adaptador de WhatsApp del MVP. No desarrollar SMS ni otros proveedores. |
| AR-08 | Procesamiento durable y ordenado por conversación | Recepción separada del turno LLM; idempotencia y coordinación en base de datos, con mecanismo de ejecución diferida acotado. |
| AR-09 | RAG semántico con PgVector | Reutilizar el patrón de embeddings/filtro del smoke. Conocimiento textual y fragmentos vigentes; no depender de Knowledge alpha ni introducir búsqueda híbrida inicialmente. |
| AR-10 | Fuente oficial de mensajes de canal separada del historial interno del modelo | El CRM registra eventos y mensajes efectivos; Mastra mantiene su memoria nativa con una proyección coherente del contexto. Validar la integración antes de aprobarla. |
| AR-11 | Configuración por negocio con controles de plataforma protegidos | Instrucciones libres, catálogo y conocimiento no conceden permisos ni modifican reglas obligatorias. |
| AR-12 | Evals y observabilidad técnica desde A | Pruebas deterministas bloqueantes, Evals selectivas y métricas por componente. Sin dashboard avanzado ni juez en cada turno. |

No se propone Kubernetes, Kafka, Redis, microservicios, event sourcing generalizado, motores propios de memoria ni constructores visuales de workflows. La modularidad no implica desplegar un servicio por módulo.

## 3. Vista de contexto y despliegue

```mermaid
flowchart LR
    Customer[Cliente WhatsApp] <-->|Mensajes| Z[Zernio]
    Z -->|Webhook autenticado| API
    API -->|Envío autorizado| Z
    Operator[Administrador / Operador / Superadmin] --> UI[React + Vite<br/>Cloudflare Pages]
    UI <-->|Sesión| Auth[Supabase Auth]
    UI <-->|HTTPS + JWT| API[Hono + Mastra<br/>Cloud Run]
    API -->|Verificación identidad| Auth
    API <-->|TLS / pool acotado| DB[(Supabase PostgreSQL<br/>Dominio + Mastra + pgvector)]
    API <-->|Archivos privados B| Storage[Supabase Storage]
    API <-->|Inferencia / embeddings| LLM[OpenRouter / proveedores autorizados]
    API -.->|Tareas durables propuestas| Tasks[Cloud Tasks o mecanismo equivalente]
    Tasks -.->|Invocación autenticada| API
    API -.->|Etapa C| Mail[Proveedor correo]
    API --> Logs[Cloud Logging / métricas técnicas]
```

Las flechas punteadas representan decisiones aún no validadas en el laboratorio (ejecución diferida e integración de correo). El frontend accede a Supabase Auth para autenticarse y utiliza la API de producto para datos y acciones; no usa la Data API de PostgreSQL para el dominio. Las descargas privadas requieren autorización del backend y URL firmada de corta duración. El backend no confía en CORS como mecanismo de autorización.

### 3.1. Stack de referencia

| Capa | Tecnología | Estado |
|---|---|---|
| Runtime | Node 24, TypeScript 6 | Versiones probadas Node 24.22.1 / TS 6.0.3; fijar lockfiles del producto. |
| API | Hono, `@hono/node-server`, Zod, `pg` | Validados en smoke; definir API de producto y validación de contratos. |
| IA | `@mastra/core` 1.89.0, `@mastra/memory` 1.44.0, `@mastra/pg` 1.40.1 | Versiones del smoke, no afirmación de últimas versiones. `@mastra/hono` 1.7.31 validado, su exposición pública no es necesaria. |
| LLM | GPT-6 Luna vía OpenRouter como baseline | Experimentos favorables; confirmar disponibilidad, configuración, costo y tratamiento de datos. Juez selectivo Haiku 5.5 en Evals. |
| RAG | PgVector y embeddings `openai/text-embedding-3-small` (1536 dimensiones en smoke) | Adaptador de embeddings sustituible; confirmar soporte contractual del proveedor. |
| Datos / identidad / archivos | Supabase PostgreSQL 17, Auth, Storage privado | Validados parcialmente; faltan modelo de producto, grants, RLS completo, imágenes y recuperación. |
| Frontend | React 19 / Vite 8 / Supabase Auth | Smoke mínimo. Bandeja primero, formularios al cierre. |
| Infraestructura | Docker, Cloud Run, Artifact Registry, Secret Manager, Cloudflare Pages | Viabilidad de despliegue demostrada. Validar recursos y costos del entorno definitivo. |
| Pruebas | Vitest, integración PostgreSQL, Golden Conversations, juez LLM selectivo | Reutilizar patrones y suites; añadir E2E navegador y canal real de prueba. |

No se trasladarán dependencias del baseline LibSQL/DuckDB, workspace/shell ni herramientas de propósito general a producción salvo necesidad demostrada. No es necesario actualizar dependencias solo por ser más recientes; cualquier cambio de versión requiere regresión.

## 4. Módulos y límites de responsabilidad

```mermaid
flowchart TB
    API[API Hono: CRM / Webhook / tareas internas]
    API --> Identity[Identity & Tenancy]
    API --> Channels[Channel Integration]
    API --> CRM[Conversations & Contacts]
    API --> Admin[Administración de negocio]
    Admin --> Settings[Assistant Configuration]
    Admin --> Catalog[Catalog]
    Admin --> Knowledge[Knowledge & RAG]
    Channels --> CRM
    CRM --> Engine[Conversation Engine / Mastra]
    Engine --> Settings
    Engine --> Catalog
    Engine --> Knowledge
    Engine --> Memory[Mastra Memory Adapter]
    Engine --> Control[Commercial Control Plane]
    Control --> Catalog
    Control --> Handoff[Tickets & Handoff]
    Handoff -. C .-> Notifications[Notifications]
    Engine --> Dispatch[Delivery / Send Gate]
    CRM --> Dispatch
    Handoff --> Dispatch
    Dispatch --> Channels
    Infra[(Repositorios PostgreSQL / PgVector / Storage)]
    Identity --> Infra
    CRM --> Infra
    Settings --> Infra
    Catalog --> Infra
    Knowledge --> Infra
    Memory --> Infra
    Control --> Infra
    Handoff --> Infra
    Dispatch --> Infra
```

Las flechas describen colaboración funcional mediante contratos, no imports bidireccionales. La capa de aplicación coordina los módulos; por ejemplo, el adaptador Zernio no invoca directamente al agente, y el motor no conoce el cliente HTTP de Zernio.

| Módulo | Responsabilidad y contrato conceptual | Etapa |
|---|---|---|
| Identity & Tenancy | Resolver identidad, membresía, rol y alcance de cada operación; alta controlada. `resolveActor`, `authorize`. | A; interfaz C |
| Assistant Configuration | Configuración persistente, capacidades, políticas, activación y contexto del negocio. `getAssistantConfig`. | A; interfaz C |
| Catalog | Productos, servicios, variantes, precios, moneda, elegibilidad y proyección pública. `searchCatalog`, `getOffer`. | A; interfaz C |
| Knowledge & RAG | Documentos, indexación, fragmentos, recuperación y vigencia. `searchKnowledge`, `indexDocument`. | A; interfaz C |
| Conversations & Contacts | Identidad del interlocutor, conversaciones, mensajes, bandeja y seguimiento; no ejecuta decisiones LLM. `recordInbound`, `getHistory`, `changeMode`. | A/B; contactos UI C |
| Conversation Engine | Orquestación de turnos, contexto, agentes, memoria y composición de respuesta candidata. `processTurn`. | A |
| Commercial Control Plane | Estado comercial, selección, preferencias, autorización, validación de acciones y resultados. `evaluateAction`, `executeAuthorizedAction`. | A/B |
| Tickets & Handoff | Derivación, ticket, modo suspendido, seguimiento y resolución. `requestHandoff`, `resolveTicket`. | B |
| Channel Integration | Contrato normalizado, verificación de eventos, adaptación Zernio, resultado del proveedor. `normalizeInbound`, `sendMessage`. | A; imágenes B; configuración C |
| Delivery / Send Gate | Registro durable de pendientes, autorización final, orden de despacho, reconciliación de resultados. | A/B/C |
| Attachments | Descarga controlada, almacenamiento privado, asociación a mensajes y consulta autorizada. | B |
| Notifications | Correo de derivación mínimo, autorizado e idempotente; independiente del ticket. | C |
| Operación y calidad | Trazabilidad, límites, errores, Evals y herramientas técnicas de diagnóstico. Transversal, no un dashboard. | A–C |

Los nombres de contratos son orientativos, no firmas definitivas. El núcleo comercial no importa Hono, React, Zernio ni detalles de SQL; las tools traducen solicitudes del agente a servicios de aplicación. Los repositorios implementan consultas y transacciones sin conceder permisos implícitos. Evitar un framework interno de inyección de dependencias o abstracciones genéricas sin necesidad.

## 5. Identidad, multitenancy y autorización

### 5.1. Tres fronteras de entrada

- **CRM:** sesión Supabase Auth; API verifica JWT e identidad y consulta membresía/rol activo en servidor. No aceptar `tenantId` o rol de un body como autoridad. Un usuario ordinario pertenece a un tenant. El superadministrador tiene permiso de plataforma para gestionar negocios y administradores iniciales, no acceso por defecto a su historial.
- **WhatsApp:** verificar autenticidad del evento según contrato real de Zernio; resolver conexión registrada, tenant e interlocutor en servidor. No confiar en el identificador de tenant de un payload ni en coincidencias de teléfono entre negocios.
- **Procesamiento interno:** invocación autenticada de tarea con identidad de servicio y referencia a un trabajo durable. Recuperar su alcance en base de datos y validar el estado. No admitir llamadas anónimas a rutas internas ni un bypass por ser llamadas del LLM.

### 5.2. Identidad de negocio y de memoria

El negocio dispone de un asistente y un número activo en el MVP. Se mantienen entidades/relaciones diferenciadas para permitir evolución a varios, sin introducir selección de asistente ni enrutamiento multiagente todavía.

El contacto se identifica por tenant + canal/conexión + identidad externa normalizada. La conversación posee un identificador interno estable y una relación explícita a contacto y conexión. El `threadId` y `resourceId` de Mastra se derivan del contexto autorizado, con namespaces inequívocos de tenant y conversación/contacto. La WM utiliza scope `thread`. El identificador del operador sirve para auditoría/autorización, nunca como identidad del interlocutor ni como dueño exclusivo del hilo. Varios operadores autorizados del mismo negocio consultan el mismo historial.

`RequestContext` contiene identificadores confiables de tenant, asistente, conversación/hilo, turno y actor cuando corresponda. Cada tool valida su alcance y los argumentos; no permite que el modelo escoja otro tenant. Si el contexto es inválido, se rechaza la operación.

### 5.3. Defensa de datos en profundidad

Consultas parametrizadas y filtros por tenant en cada repositorio. Claves y referencias compuestas donde corresponda impiden relaciones cruzadas. Definir un rol de aplicación de mínimo privilegio, separado del rol de migraciones; verificar los permisos efectivos de PostgresStore y PgVector. RLS y grants explícitos en tablas y Storage, incluyendo las creadas por Mastra. La conexión privilegiada del smoke puede omitir RLS: no trasladarla como única protección ni presumir que `auto_expose_new_tables=false` local protege el remoto. Si un adaptador requiere permisos de inicialización, resolverlo mediante provisioning controlado antes de abrir tráfico y probar el rol de runtime. Ningún secreto de servicio llega al navegador.

Pruebas de seguridad con dos tenants: colisión de IDs externos, lectura/escritura cruzada, búsqueda semántica, WM, archivos, tickets, manipulación de roles, revocación y llamadas directas a tools. Aplicar protección desde A, extendida con cada recurso.

## 6. Arquitectura del motor conversacional

El motor es un servicio de aplicación, no una llamada directa a `commercialAgent.generate`. Usa capacidades nativas de Mastra con una orquestación explícita, de alcance reducido.

```mermaid
flowchart TD
    Start[Mensaje normalizado y registrado] --> Eligible{IA habilitada y turno elegible?}
    Eligible -->|No| End[Conservar mensaje sin respuesta IA]
    Eligible -->|Sí| Load[Contexto autorizado: historial efectivo, WM, estado comercial, configuración]
    Load --> Interpret[Semantic Agent: Structured Output Zod]
    Interpret --> Validate[Validar contrato, hechos, referencias y correcciones]
    Validate --> Policy[Control Plane: seguridad, políticas, acciones permitidas]
    Policy -->|Escalamiento protegido B| Handoff[Derivación durable y aviso autorizado]
    Policy -->|Turno normal| Agent[Commercial Agent + Memory + Tools]
    Agent <-->|Consultas| Sources[Catálogo / RAG / estado comercial]
    Agent <-->|Acciones validadas| Policy2[Control Plane]
    Agent --> Candidate[Respuesta candidata]
    Candidate --> Guard[Guardas de salida, grounding y resultado real]
    Guard --> Pending[Registrar resultado / propuesta de envío]
    Handoff --> Pending
    Pending --> Gate[Send Gate: autorización final]
    Gate -->|Permitido| Send[Adaptador WhatsApp]
    Gate -->|Bloqueado| Stop[No despachar; conservar estado real]
    Send --> Result[Resultado proveedor / historial efectivo]
```

### 6.1. Tres tipos de estado

| Estado | Responsable / almacenamiento | Reglas |
|---|---|---|
| Interpretación semántica actual | Semantic Agent + Structured Output validado | Efímera para el turno. Intenciones múltiples, referencias, correcciones y ambigüedades; no persiste intenciones como vigentes. |
| Estado conversacional vigente | Mastra Working Memory Zod + PostgresStore | Datos relevantes aportados/corregidos por el cliente; no sustituye el catálogo ni autoriza efectos. Minimizar datos sensibles. |
| Estado comercial | Control Plane y repositorios de dominio PostgreSQL | Selección oficial y preferencias comerciales pertinentes, elegibilidad, ticket y efectos reales. Si WM conserva referencias para conversación, se revalidan contra el estado oficial. |

El Semantic Agent recibe contexto mínimo suficiente para resolver referencias y correcciones, no solamente el texto aislado. Su salida validada se usa explícitamente para orientar el turno y las decisiones permitidas, no como evidencia de hechos sin validar. El Commercial Agent redacta y consulta herramientas; no ejecuta SQL ni envíos directos. Los controles protegidos (incluido escalamiento crítico en B) no dependen de una llamada voluntaria del modelo a una tool. Ante ambigüedad significativa se pregunta; ante fuente ausente se reconoce la falta de información o se deriva según política.

La WM usa la capacidad nativa de actualización con schema estricto y semántica de corrección. Antes de persistir/usar un dato se valida tipo, consistencia y referencia al catálogo cuando corresponda. No incluir precios persistidos como autoridad ni enums de servicios de Senses. Validar que los turnos invalidados o reintentados no deshagan correcciones posteriores. Si la capacidad nativa no cubre esta condición, añadir la mínima integración necesaria y documentar el resultado, no desarrollar un Memory Extractor por anticipación.

### 6.2. Autoridad del contexto y reglas de negocio

1. Reglas obligatorias de seguridad y permisos de plataforma.
2. Control Plane y políticas comerciales estructuradas para acciones y condiciones.
3. Catálogo activo para oferta, variantes, moneda y precio.
4. Configuración del asistente e instrucciones particulares autorizadas para identidad, estilo y orientación.
5. Conocimiento recuperado para información descriptiva vigente.
6. Historial y WM para contexto aportado por interlocutor/operador.

Los niveles son responsabilidades y precedencias en caso de contradicción, no un único prompt concatenado que garantice seguridad. Un texto de conocimiento, instrucciones personalizadas o un mensaje del cliente son entradas no confiables respecto de los controles protegidos. La autorización final se ejecuta en código. No se exponen trazas, categorías internas o el System Prompt. La salida comercial usa datos oficiales; validar los valores críticos antes del despacho y tratar un cambio de catálogo/política que invalide una respuesta pendiente como fallo seguro. El código base no contiene reglas particulares de Senses ni sus precios.

### 6.3. Historial oficial y memoria nativa: decisión que requiere prueba

El historial de canal del dominio es fuente de verdad para el CRM: mensajes entrantes aceptados, salientes manuales/automáticos y su estado real de despacho. El candidato generado por Mastra no es un mensaje enviado. La memoria nativa puede guardar conversaciones internas, candidatos o mensajes de herramientas; no se muestra directamente esa información al operador ni se permite que una respuesta descartada se convierta en un hecho comunicado.

**Diseño propuesto:** conservar el uso de Memory/PostgresStore para contexto y WM; adaptar su integración para alimentar al agente con el historial efectivo (incluidos mensajes humanos) y evitar duplicación/relectura de candidatos no enviados. El registro de mensajes de canal es una necesidad del CRM y de la reconciliación, no una segunda implementación de Working Memory. Proyectar o sincronizar únicamente mensajes apropiados, con identidad estable y cursor/checkpoint durable; definir la operación idempotente y la fuente para reconstrucción en el diseño del motor.

**Validación obligatoria antes de cerrar A05/A07:** verificar con la versión fijada de Mastra las APIs de historial y actualización disponibles. Probar generación bloqueada por guard, fallo de envío, reintento, reinicio y sincronización de mensaje humano (esta última se amplía en B). Si el almacenamiento automático de candidatos impide garantizar un contexto efectivo, optar por una integración soportada que suministre historial efectivo explícito y conserve WM nativa; revisar AR-10 antes de implementar un duplicado de memoria. No afirmar que el smoke demostró estas garantías.

### 6.4. Uso de Tools y Workflows

Tools de catálogo y conocimiento consultan servicios autorizados; tools comerciales solicitan acciones de dominio, con schemas de entrada/salida y contexto fail-closed. El Control Plane valida de forma independiente de que el agente haya interpretado correctamente. Las acciones retornan estados reales, no promesas. Para el MVP, preferir llamadas directas a servicios y tools para operaciones simples. Reutilizar Workflows nativos para secuencias justificadas (derivación, escalamiento o reintentos definidos), sin crear un workflow por cada intención o flujo BF. El registro de Workflows en el smoke no acredita que fueran la ruta principal del agente. No registrar `submitPaymentReceipt` ni tools de compra, cobro o validación de pago en producto. No exponer endpoints internos de ejecución libre de agentes/workflows.

## 7. Mensajería, persistencia de trabajo y concurrencia

### 7.1. Recepción y ejecución durable

```mermaid
sequenceDiagram
    participant Z as Zernio
    participant H as Hono / webhook
    participant P as PostgreSQL
    participant T as Ejecutor de tareas
    participant E as Conversation Engine
    Z->>H: Evento WhatsApp
    H->>H: Autenticar / normalizar / resolver tenant
    H->>P: Transacción: deduplicar + mensaje + trabajo pendiente
    P-->>H: Commit
    H-->>Z: Acuse según contrato del proveedor
    T->>P: Reclamar próximo turno de conversación
    T->>E: Procesar contexto y reglas autorizadas
    E->>P: Guardar resultado / estado / envío pendiente
    T->>P: Autorizar despacho y registrar intento
    T->>Z: Enviar respuesta permitida
    Z-->>T: Aceptación, fallo o incertidumbre
    T->>P: Registrar resultado y avance
```

El webhook debe responder tras aceptación durable, no esperar toda la inferencia. La API y el ejecutor utilizan el mismo backend modular y almacenamiento. No depender de trabajo en memoria ni de promesas que sigan corriendo después de responder en Cloud Run. Procesar un único turno activo por conversación; conversaciones distintas pueden avanzar en paralelo. Aceptar eventos según el identificador y garantías reales del proveedor, asignar secuencia local bajo coordinación por conversación y tratar eventos tardíos explícitamente; no prometer reconstrucción de orden original sin secuencia del proveedor. El trabajo queda durable incluso si falla la publicación de la tarea.

**Mecanismo inicial propuesto para A08 (pendiente de prueba y autorización de costos):** Cloud Tasks para invocar una ruta de trabajo autenticada de Cloud Run; tabla mínima de trabajos/eventos pendientes en PostgreSQL como fuente de verdad, más reconciliación periódica acotada (p. ej., Cloud Scheduler invocando una ruta protegida) para recuperar el intervalo entre commit y publicación o trabajos vencidos. Esto no implica dos backends, Kafka ni procesamiento masivo. También debe evaluarse una alternativa equivalente basada en trabajos durables si simplifica costos sin perder recuperación. No se ha validado Cloud Tasks/Scheduler en el smoke; el producto no puede considerar A08 terminado hasta demostrar recuperación tras fallo en cada frontera. El mecanismo se reutiliza para indexación no inmediata y correo cuando corresponda, con límites independientes.

### 7.2. Coordinación entre instancias

- Clave de idempotencia inbound: conexión/tenant + ID de evento o mensaje estable, acorde al contrato verificado; no deduplicar solo por texto o teléfono.
- Reclamo de trabajo: transacción breve con bloqueo de fila o advisory lock (patrón probado para el Control Plane), lease persistente y versión/fencing token para invalidar trabajo vencido. Recuperar con límites de intento. No mantener una transacción o conexión ocupada durante toda la inferencia LLM. Verificar ownership y versión antes de cambios de estado, actions y despacho. Las escrituras nativas de WM requieren una prueba específica de no solapamiento/reconciliación ante vencimiento; un fencing del dominio no protege automáticamente escrituras internas de Mastra.
- Orden: no ejecutar turno posterior mientras el anterior siga activo o su estado impida avanzar de forma segura. Reconciliar el anterior sin suponer entrega. Las correcciones más recientes no deben sobrescribirse con un worker antiguo.
- Idempotencia de efectos: identidad estable de acción/turno y restricciones únicas. Un ticket abierto por motivo puede ayudar a la deduplicación, pero no reemplaza el registro de efectos históricos ni debe impedir solicitudes nuevas legítimas. Validar casos de resolución y reintento.
- Resultado externo: distinguir pendiente, intento, aceptación informada por el proveedor, fallo definitivo e incierto. Aceptación no equivale a lectura ni entrega final. Si existe idempotency key o consulta de estado del proveedor, usarla tras validarla; sin garantía, no reintentar automáticamente un envío de resultado desconocido. No prometer exactamente una entrega en sistemas externos.

### 7.3. Exclusión de envíos automáticos y cambio de modo (B)

Separar `modo` automático/manual, `seguimiento` abierta/pendiente/cerrada, `asistente activo` y `ticket pendiente/resuelto`. Antes de generar y justo antes de iniciar despacho validar activación, modo, suspensión, versión y permiso de canal. La autorización final debe coordinarse con cambios de modo **y desactivación global**, no ser un `if` seguido de una operación de red sin protección. Propuesta: sección crítica breve de inicio de despacho bajo coordinación compartida con cambios de modo, versión de conversación y activación del asistente; registrar reserva durable y distinguir inicio irreversible de un envío todavía cancelable. Confirmar toma de control/desactivación solo una vez excluido el inicio posterior de envíos no autorizados, con espera acotada o estado pendiente explícito si hay despacho en curso. Evitar mantener locks durante inferencia; validar cómo acotar la llamada externa en el diseño técnico. Mensajes ya iniciados/aceptados no pueden retirarse y su resultado incierto se conserva. Probar con dos instancias, pausas entre autorización e inicio de red, worker vencido y desactivación durante generación.

La derivación confirma ticket y suspensión de IA en una transacción de dominio. El aviso único de derivación es una acción autorizada de transición, no permiso general para respuestas automáticas en modo manual; queda sujeto a ventana, desactivación, toma de control posterior y reglas de seguridad. Si falla, el ticket sigue pendiente. Resolver ticket no reactiva IA; reactivarla conserva mensajes humanos, no reenvía candidatos descartados ni cierra tickets por sí sola. Ante mensaje nuevo, reabrir una conversación cerrada preservando suspensiones y solicitudes pendientes. El detalle de seguimiento visual se cierra con `DATA_MODEL.md` / diseño de atención.

## 8. Persistencia y fuentes de verdad

Una instancia de PostgreSQL de producto (por entorno), con separación lógica de dominio e infraestructura Mastra. Las tablas/nombres definitivos, esquema(s), constraints y transacciones se diseñan posteriormente. No replicar el prefijo `smoke_*` ni las estructuras de pago experimental.

| Grupo conceptual | Fuente y propietario | Observación |
|---|---|---|
| Negocios, usuarios/membresías, roles | Supabase Auth para identidad; dominio PostgreSQL para pertenencia y permiso | Un tenant por usuario ordinario; superadmin separado. |
| Asistentes y conexiones | Configuración / canales | Una conexión y asistente activos por negocio; credenciales protegidas. |
| Catálogo y variantes | Catalog / PostgreSQL relacional | Sin JSONB de atributos personalizados, plantillas o formularios dinámicos. |
| Documentos y fragmentos | Knowledge / PostgreSQL + pgvector | Título, contenido único, estado; metadata técnica de indexación no es formulario de negocio. |
| Contactos, conversaciones, mensajes y eventos | Conversations / PostgreSQL | Historial efectivo y origen de mensajes; deduplicación y seguimiento. |
| Threads, recursos, memoria e historial interno | Mastra PostgresStore | Tablas administradas por librería; controlar permisos, versión y eliminación. |
| Selección y efectos comerciales | Control Plane / PostgreSQL | Estado durable; no pedidos ni cobros. |
| Tickets y trabajo pendiente | Handoff y servicios de ejecución / PostgreSQL | Idempotencia, transiciones, intentos y recuperación. |
| Adjuntos | Metadata del dominio + Supabase Storage privado | Vincular archivo a mensaje/conversación/tenant; no OCR ni validación de comprobantes. |
| Notificación correo | Notifications / PostgreSQL | Desde C, estado independiente del ticket. |

La base comparte infraestructura, no propiedad indiscriminada de tablas. Las operaciones que requieren atomicidad (p. ej., ticket + suspensión + trabajo de aviso) se coordinan en una transacción de aplicación; los efectos externos se registran como pendientes/confirmados/inciertos fuera de la transacción, con recuperación. No hay transacción distribuida entre PostgreSQL y Zernio/LLM/Storage. Migraciones versionadas, reproducibles y revisadas; rol de migración separado, pruebas contra base vacía y evolución, backup previo cuando corresponda.

## 9. Catálogo, RAG y configuración dinámica

### 9.1. Catálogo

Servicio de consulta sobre modelo relacional simple. Devuelve únicamente productos/servicios y variantes activos, elegibles, datos públicos y precio autorizado. La elección usa IDs internos estables que no aparecen en la respuesta. Las condiciones comerciales de catálogo son datos, no autorización. No trasladar `SERVICE_IDS`, categorías Senses ni enums de variantes del fixture. Cambios se reflejan en próximos turnos; la selección vigente se revalida antes de comunicar importe o ejecutar efecto. Validar coherencia entre respuesta candidata y precio oficial en las rutas críticas.

### 9.2. RAG

```mermaid
flowchart LR
    Doc[Documento: título + contenido único + estado] --> Job[Trabajo de indexación]
    Job --> Chunk[Fragmentos por secciones / FAQ]
    Chunk --> Embed[Embeddings]
    Embed --> Index[(PgVector: tenant + documento + revisión técnica)]
    Q[Consulta natural del cliente] --> Search[Recuperación autorizada]
    Index --> Search
    Doc -->|Vigencia y activación| Search
    Search --> Agent[Contexto pertinente para Mastra]
```

Documento textual es la fuente oficial. Un textarea admite Markdown opcional, políticas informativas y FAQ sin campos separados. Al crear/editar, guardar documento e iniciar trabajo de indexación; fragmentar preservando pregunta/respuesta cuando sea posible; embeddings por fragmento y metadata mínima (tenant, documento, revisión técnica, posición, modelo/dimensión). Consultas con filtro obligatorio por tenant y validación posterior contra documento activo y revisión vigente. Publicación de nueva revisión después de indexación exitosa; tras editar/desactivar, bloquear recuperación de la versión reemplazada de inmediato aunque queden vectores antiguos o la indexación nueva falle. Retirar fragmentos obsoletos de forma recuperable. El documento puede quedar temporalmente sin cobertura, en vez de ofrecer información desactualizada. No presentar un fallo de indexación como éxito. Esta revisión técnica no es versionado administrativo.

El smoke `vector.ts` indexa un embedding por documento y aplica filtro/posfiltro de tenant, sin chunking ni control de vigencia de revisión; estos son cambios necesarios. Elegir estrategia de fragmentación, topK, umbral y evaluación hit@k con corpus representativo; no imponer búsqueda híbrida ni reranking antes de demostrar una brecha. No utilizar Knowledge alpha keyword-only como base del RAG. No importar PDF/Word ni páginas web en MVP.

### 9.3. Instrucciones y configuración

Configuración persistente por tenant, cargada al comenzar el turno. Builder de instrucciones combina reglas de plataforma protegidas con identidad, contexto, estilo, instrucciones particulares y datos autorizados. Las capacidades habilitadas limitan tools disponibles y las validaciones de ejecución; las políticas deterministas residen en el dominio. La activación se revalida al despachar. Cambios de permisos o políticas que invaliden efectos pendientes se respetan; no cachear indefinidamente permisos ni datos oficiales. En A inicializar con datos sintéticos controlados; en C formularios convencionales. No versionado visible, simulador ni detección avanzada de contradicciones.

## 10. Integraciones y superficie de API

| Frontera | Contrato conceptual | Protección |
|---|---|---|
| API CRM | Sesión, listado e historial; luego modo, mensajes manuales, tickets e imágenes; en C contactos, usuarios, configuración, catálogo, documentos y conexión | JWT verificado, rol/tenant, validación y paginación, DTOs públicos. |
| Webhook Zernio | Autenticidad, normalización de mensaje/identificador/timestamp y metadata de adjunto; acuse durable | Verificar mecanismo real, deduplicación, límites de payload y eventos. |
| API de tareas internas | ID de trabajo, resultado y reintento controlado | Identidad de servicio, permisos de invocación, validación de alcance, exclusión de rutas públicas. |
| Puerto LLM / embeddings | Modelo, timeout, consumo, resultado estructurado o fallo | Secretos backend, límites, redacción mínima de datos. |
| Storage | Descarga/almacenamiento de imagen y URL firmada tras autorización | Bucket privado; validar tipo real, tamaño, origen de descarga, proteger contra SSRF; no permitir URLs arbitrarias del cliente. |
| Correo (C) | Notificación asociada a ticket, destinatario autorizado, resultado | Datos mínimos, idempotencia, sin incluir conversación clínica o adjuntos. |

Las rutas HTTP, DTOs y esquemas definitivos quedan para el diseño técnico detallado. Quitar `/api/smoke/*`, exposición de `/api/working-memory`, payloads de control internos y acceso genérico a `MastraServer` del producto público. Si Studio se usa, solo desarrollo/staging aislado y autenticado. Health pública mínima sin detalles sensibles.

**WhatsApp:** control definitivo de ventana de 24 horas en C, tanto automático como manual. En A/B permitir únicamente pruebas autorizadas dentro de condiciones verificadas; si no se puede determinar que un envío está permitido, bloquearlo. Antes de A08 confirmar mecanismo de autenticación y reentrega de Zernio, identificadores, formato multimedia, estados de envío, conciliación y límites. Antes de C06 confirmar reglas vigentes del proveedor. No implementar SMS, plantillas salientes, audio, campañas ni múltiples números. No inventar un contrato de webhook/API no consultado.

## 11. Infraestructura, operación y seguridad

### 11.1. Entornos y escalado

Producto separado de PoC: desarrollo local con datos sintéticos, staging de prueba y entorno de piloto aislado antes de datos reales. Reutilizar Dockerfile/build y patrón de despliegue sin reutilizar claves, usuarios, contraseñas seed ni nombres de recursos de prueba. Configurar secretos de servicio con Secret Manager; para credenciales de canal por negocio, almacenar referencia segura al secreto o cifrado gestionado server-side (elegir según provisioning en C, con rotación y sin devolver valor a frontend). No almacenar credenciales en instrucciones ni trazas.

Cloud Run stateless con concurrencia y máximo de instancias acotados por presupuesto y pool PostgreSQL. El smoke usó 1 vCPU, 512 MiB, min 0/max 2, concurrencia 5, timeout 120 s y pool 4+1; usar como punto experimental, no valores definitivos. Session Pooler y TLS con CA validada; no desactivar `rejectUnauthorized`. Contabilizar todas las conexiones por instancia, incluyendo vector y administración, jobs y margen de mantenimiento: instancias máximas × conexiones máximas por instancia + otros clientes debe quedar dentro de capacidad disponible. El informe observó `max_connections=60`, ~18 conexiones totales y chat 7.8–13.9 s en 13 turnos remotos; no es prueba de carga sostenida ni SLO. Medir cold/warm, p50/p95, espera, errores y saturación. Limitar tokens, pasos, topK, reintentos y ráfagas por tenant; separar capacidad de indexación de la atención. No fijar SLO ni presupuesto de producción sin calibración.

### 11.2. Observabilidad y costos

Logs estructurados y correlación `tenantId`, `conversationId`, `messageId`, `turnId`, `operationId` con acceso restringido y sin texto sensible por defecto. Registrar resultados de interpretación (solo metadata necesaria), acciones permitidas/bloqueadas, latencia de espera/LLM/RAG/persistencia/despacho, tokens por llamada incluidos los del intérprete, errores, reintentos y estimación de consumo. No confundir candidato con mensaje enviado; permitir investigar un efecto incierto. Usar Cloud Logging/Monitoring y trazas selectivas de Mastra cuando su configuración esté validada; no construir dashboard, ni exponer prompts/WM a operadores. Los costos del smoke son estimaciones parciales; el presupuesto de USD 5 y tope de Evals anterior no se heredan al producto. Alertas de facturación no se consideran un límite duro de gasto: combinar cuotas, límites de ejecución y procedimiento de pausa. Registrar presupuesto autorizado antes de lotes de Evals o recursos nuevos.

### 11.3. Privacidad, recuperación y piloto

Minimización de datos enviados al modelo, acceso a conversaciones/archivos solo por rol y tenant, secretos rotables y TLS en tránsito. Verificar garantías reales de cifrado, retención y tratamiento de datos de todos los proveedores antes del piloto. Inventario y eliminación coordinada de mensajes, memoria, vectores, archivos, logs y backups; definir plazos con negocio, requisitos de privacidad aplicables y restricciones de proveedores. No reutilizar conversaciones reales en Evals. La situación particular de Senses requiere procedimiento de seguridad y escalamiento, tratamiento de datos potencialmente sensibles y revisión de privacidad antes de atender pacientes. No diagnosticar ni garantizar intervención clínica mediante el asistente.

Implementar manejo de fallos, límites, recuperación de trabajos y pruebas de reinicio desde A. En B validar archivos privados y toma de control concurrente. En C probar restauración de datos, recuperación de pendientes, rotación de credenciales, pausa de IA y procedimientos de incidentes. Acordar RPO/RTO y límites de carga basados en plan y riesgo real. No declarar alta disponibilidad o preparación de producción únicamente por deploy exitoso.

## 12. Evidencia de reutilización y brechas del laboratorio

Referencia de rutas: [árbol del commit inspeccionado](https://github.com/fernandosanchosamata/mastra-whatsapp-poc/tree/263c67f4fd58b88629ac939e9c2dc6e69c8f87de/experiments/cloudrun-smoke). Las decisiones de traslado definitivo corresponden al plan de implementación.

| Evidencia / archivo del smoke | Reutilizar | Adaptación o prueba requerida |
|---|---|---|
| [`backend/src/agents.ts`](https://github.com/fernandosanchosamata/mastra-whatsapp-poc/blob/263c67f4fd58b88629ac939e9c2dc6e69c8f87de/experiments/cloudrun-smoke/backend/src/agents.ts) | Memory/PostgresStore, agentes, instrucciones dinámicas y tools | Quitar fixtures y tools de pago; evitar registro de candidatos como historial efectivo. |
| [`backend/src/app.ts`](https://github.com/fernandosanchosamata/mastra-whatsapp-poc/blob/263c67f4fd58b88629ac939e9c2dc6e69c8f87de/experiments/cloudrun-smoke/backend/src/app.ts) | Patrón Hono, middleware, generación y guards | `/api/chat` normaliza el resultado semántico pero no lo pasa explícitamente al agente comercial ni al Control Plane; ambos agentes reciben texto. Intérprete sin historial explícito en esa llamada. Corregir orquestación y probar referencias. `makeThreadIds` deriva resource de usuario CRM; sustituir por contacto/conversación. Retirar respuestas técnicas. |
| `backend/src/semantic.ts`, `working-memory.ts`, `tenants.ts`, `instructions.ts`, `catalog.ts` | Patrones de schemas, merge, builder y configuración | Enums y fixtures acoplados a Senses; fuentes dinámicas persistentes; validar correcciones/selección. |
| [`backend/src/control-plane.ts`](https://github.com/fernandosanchosamata/mastra-whatsapp-poc/blob/263c67f4fd58b88629ac939e9c2dc6e69c8f87de/experiments/cloudrun-smoke/backend/src/control-plane.ts), `tools.ts`, `workflows.ts` | Dominio durable, transacciones y advisory locks | El lock transaccional protege acciones, no todo el turno ni el despacho. Simulación de correo, razones de dominio y pagos fuera de alcance; diseñar coordinación e idempotencia reales. |
| [`backend/src/vector.ts`](https://github.com/fernandosanchosamata/mastra-whatsapp-poc/blob/263c67f4fd58b88629ac939e9c2dc6e69c8f87de/experiments/cloudrun-smoke/backend/src/vector.ts) | Embeddings/PgVector, filtro + posfiltro | Fragmentación, revisión vigente, indexación durable, eliminación, evaluación y proveedor confirmado. |
| `backend/src/auth.ts`, `db.ts`, `storage.ts` | Auth getUser, pool/TLS, URLs firmadas | Roles de producto, mínimo privilegio, scope de conversación, validación imagen, rotación de secretos. |
| [`supabase/migrations/20261216000001_smoke_schema.sql`](https://github.com/fernandosanchosamata/mastra-whatsapp-poc/blob/263c67f4fd58b88629ac939e9c2dc6e69c8f87de/experiments/cloudrun-smoke/supabase/migrations/20261216000001_smoke_schema.sql) | Patrones de RLS, grants, índices y constraints | Modelo `smoke_*` no definitivo; no migrar tablas de pagos; RLS no cubre tablas nativas creadas posteriormente por Mastra/PgVector. Bucket permite texto/JSON/PDF, no acredita recepción de imágenes. Rediseñar permisos y migraciones. |
| `frontend/src/App.tsx`, Dockerfile, scripts y pruebas | Base React/Vite, deploy y pruebas reproducibles | UI producto, no persistir identidad conversacional solo en localStorage; confirmación visual del bug de historial pendiente en informe. Tests E2E y entornos separados. |

Evidencia informada: 98 tests deterministas, 147/147 checks integrados en Fase 5, 49/49 checks remotos y 6/6 de persistencia. 20 de 46 Golden tuvieron prueba viva; 26 no fueron cubiertos. El informe registra alertas de calidad en crisis y otras respuestas. No se validaron WhatsApp real, procesamiento de cola, carga sostenida, correos reales ni operación con datos clínicos. Seleccionar regresiones pertinentes al MVP y repetirlas en producto.

## 13. Entregas, trazabilidad y aceptación técnica

| Entregables BL | Decisiones / componentes | Verificación principal |
|---|---|---|
| A01–A02 | AR-01/04/05/11; Identity, DB, configuración | RNF-SEC-01 a 04, PRI-01 a 04; dos tenants y roles. |
| A03–A04 | AR-09/11; catálogo, RAG | RF-CAT, RF-KNO; RNF-QUA-04/07, REL-06, PER-05; fuentes oficiales y vigentes. |
| A05–A06 | AR-02/03/06/10; orquestación y dominio | RF-ENG, RF-COM-01 a 04; QUA-01 a 08, REL-01 a 05; memoria, correcciones y efectos. |
| A07–A08 | AR-06/07/08/10; historial, webhook, ejecutor, envío | RF-CON-01 a 04, RF-WA-01 a 06; SEC-05, REL-02/03/05, PER-01/03; orden, deduplicación y recuperación. |
| A09 | AR-12; Evals y diagnóstico | AI-01 a 06; RNF-QUA/OPS/PER/CST aplicables, revisión humana y calibración. |
| B01–B05 | AR-03/08/10; modo, tickets, imágenes, crisis | AI-07 a 10; REL-07/08, SEC-09, QUA-09/10, OPS-04; exclusión IA, escalamiento, archivos. |
| C01–C05 | AR-05/11; interfaces administrativas | RF-TEN/AST/CAT/KNO/CON aplicables; permisos, formularios convencionales y usabilidad. |
| C06–C07 | AR-07/08; ventana, conexión y correo | AI-11 a 13; SEC-10, PRI-05, REL-10; bloqueos y fallos sin pérdida de tickets. |
| C08 | Todas | Aceptación integral, RNF, restauración, privacidad, operación y autorización de piloto. |

Pruebas obligatorias de cada entrega: unidad/contrato (Zod y dominio), integración PostgreSQL, aislamiento y fallos; Evals selectivas del motor. Pruebas de borde de red, reinicio, concurrencia real entre instancias, envío incierto y recuperación de tareas. CI determinista, Evals con presupuesto y fixtures aislados. Comparar versión de modelo/config/prompt/dataset y resultados por escenario. El usuario revisa calidad de conversación en puerta A; ningún promedio del juez compensa fuga, importe incorrecto, acción prohibida o duplicado conocido. Aplicar la definición de terminado del backlog y los umbrales calibrados del RNF, no inventar cifras de aceptación.

## 14. Decisiones abiertas y validaciones acotadas

| ID | Punto a resolver | Momento / evidencia requerida |
|---|---|---|
| V-01 | API de Memory/PostgresStore para historial efectivo, proyección humana, persistencia tras fallos y control de escrituras concurrentes de WM | Antes de consolidar A05/A07; prueba local focalizada con versiones fijadas, y ampliación en B01. |
| V-02 | Generalización del contrato semántico, WM y política comercial por negocio | Diseño del motor antes de A02/A05/A06; probar dos negocios con catálogos de dominios distintos. No construir schemas de administrador dinámicos. |
| V-03 | Modelo de datos, roles SQL, grants/RLS y migraciones de Mastra/PgVector | `DATA_MODEL.md`, antes de A01/A04; pruebas de accesos directos y roles de runtime. |
| V-04 | Cloud Tasks/Scheduler u opción durable equivalente, lease/fencing y autorización de despacho | Diseñar antes de A08; validar fallos entre commit/publicación, reinicio y carreras entre instancias; extender gate de modo en B01. Costos/autorización pendientes. |
| V-05 | Contrato real de Zernio: autenticación, identidad, orden, límites, envío y reconciliación | Antes de A08; verificar documentación y prueba autorizada. Ventana definitiva C06, imágenes B03. |
| V-06 | Embeddings y estrategia de fragmentación/actualización; presupuesto | Antes de A04/A09; confirmar proveedor y medir recuperación, costo y latencia. |
| V-07 | Procedimiento de crisis, motivos/prioridad de tickets, seguimiento al reabrir/reactivar | Antes de B01/B02/B04 y piloto; aprobar con negocio, sin reglas Senses hardcodeadas. |
| V-08 | Carga representativa, presupuesto, límites, alertas y SLO | Calibrar antes de cerrar A09; revisar en C08; no heredar valores del smoke. |
| V-09 | Correo, permisos, tratamiento de datos, retención y borrado, backups/RPO/RTO | Diseñar protección desde A; resolver transporte C07 y operación/privacidad antes de C08/piloto. |
| V-10 | Versiones finales, alcance de código reusable, confirmación del navegador | Agente de desarrollo revisa repo/lockfiles y contrasta diseño; prueba E2E en producto. |

Los puntos pendientes son validaciones específicas dentro del alcance aprobado, no una nueva fase de investigación indefinida. No repetir el laboratorio completo. No crear recursos remotos ni ejecutar pruebas pagadas sin autorización. No declarar validación realizada si solo se ha revisado documentación/código.

## 15. Siguiente paso

Revisar este documento y avanzar a `DATA_MODEL.md`, usando la identidad de negocio/contacto/conversación y las fuentes de verdad descritas en §5 y §8. Después, elaborar `CONVERSATION_ENGINE_DESIGN.md` para precisar el contrato del turno, contexto, memoria, autorización y envío, y `PROJECT_STRUCTURE.md` / `IMPLEMENTATION_PLAN.md` para concretar la organización y selección de código. OpenCode debe contrastar estas decisiones con el código y las APIs realmente instaladas, señalar incompatibilidades y proponer ajustes antes de implementar el producto. Preservar el laboratorio como evidencia; no modificarlo como parte de este diseño.
