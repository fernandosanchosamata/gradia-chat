# gradIA chat — Modelo de datos del MVP

**Versión:** 1.0 · **Fecha:** 2026-12-17  
**Estado:** Propuesta de diseño lógico y físico preliminar para revisión técnica; no es una migración ejecutable.  
**Principios:** Conversation Engine First · Native First · Multitenant by Design.

## 1. Objetivo y referencias

Definir entidades, fuentes de verdad, relaciones, restricciones, estados, índices y transacciones que soporten el MVP de gradIA chat. El modelo debe servir como entrada al diseño del motor y a las futuras migraciones del repositorio `gradia-chat`, sin convertir el PoC en el producto ni construir módulos excluidos.

Referencias normativas: `PRODUCT_SCOPE.md`, `FUNCTIONAL_REQUIREMENTS.md`, `BUSINESS_FLOWS.md`, `MVP_BACKLOG.md`, `NON_FUNCTIONAL_REQUIREMENTS.md` y `ARCHITECTURE.md` v1.0, en particular AR-03/05/06/08/09/10/11 y V-01/03/04/06/07. Evidencia técnica: `FINAL_REPORT.md`, `REUSABILITY_MATRIX.md` y [migración del smoke](https://github.com/fernandosanchosamata/mastra-whatsapp-poc/blob/263c67f4fd58b88629ac939e9c2dc6e69c8f87de/experiments/cloudrun-smoke/supabase/migrations/20261216000001_smoke_schema.sql).

Los nombres, tipos y restricciones de este documento son propuestas concretas, no declaraciones de un esquema ya implementado. El agente de desarrollo debe contrastar la compatibilidad con las versiones instaladas de Mastra/PostgresStore/PgVector, el contrato de Zernio y la configuración real de PostgreSQL. No se crean tablas ni recursos remotos durante este diseño.

## 2. Decisiones del modelo

| ID | Decisión | Justificación |
|---|---|---|
| DM-01 | PostgreSQL compartido por entorno, con separación lógica de datos de producto, Mastra y vectores. | Menor complejidad operativa, aislamiento explícito. |
| DM-02 | Cada entidad de negocio tiene `tenant_id`; claves foráneas compuestas impiden relaciones cruzadas. | No basta una FK por ID global ni confiar en filtros del frontend. |
| DM-03 | Supabase Auth identifica usuarios humanos del CRM; el dominio determina roles y pertenencia. | No almacenar contraseñas ni confundir contactos WhatsApp con usuarios autenticados. |
| DM-04 | Una conversación estable por contacto y conexión durante el MVP; hilo de Mastra vinculado a conversación, no al operador. | Preservar continuidad al cambiar de operador o reabrir. |
| DM-05 | Catálogo relacional convencional, productos/servicios y variantes. | Sin atributos personalizados JSONB, plantillas ni formularios dinámicos. |
| DM-06 | Documento textual único con índice vectorial derivado y revisión técnica. | FAQ y descripción dentro del contenido; sin editor avanzado ni versionado de usuario. |
| DM-07 | Historial de canal oficial separado del historial interno y WM nativos de Mastra. | Un candidato bloqueado o no enviado no equivale a comunicación efectiva. |
| DM-08 | Estado comercial relacional y registro durable de efectos autorizados. | No duplicar lógica crítica en prompts ni convertir intenciones en órdenes de venta. |
| DM-09 | Registro durable de recepción, trabajos, turnos y despacho; claves idempotentes y coordinación por conversación. | Recuperación entre instancias sin confiar en memoria local ni prometer entrega externa exactly-once. |
| DM-10 | Modo, seguimiento, activación global y tickets son independientes. | Evitar reactivación accidental al cerrar/resolver/reabrir. |
| DM-11 | Archivos privados y metadatos, credenciales por referencia segura. | No almacenar imágenes binarias, URLs firmadas ni secretos en tablas de dominio. |
| DM-12 | Migraciones incrementales por etapa y permisos explícitos, incluidos los objetos nativos. | Proteger desde A; no implementar tablas de funcionalidades futuras anticipadamente. |

## 3. Convenciones físicas y propiedad

- Esquema lógico `app` para tablas del producto. Esquemas privados separados para Mastra y vectores son preferibles si los adaptadores fijados lo permiten; si no, usar los objetos admitidos por la librería con grants explícitos y sin exposición por Data API. No asumir que se soporta cualquier `search_path` o nombre de esquema.
- `auth.users` es propiedad de Supabase Auth; `storage.objects` y buckets son propiedad de Supabase Storage. Nunca editar sus datos internos directamente para provisionar usuarios o archivos.
- IDs internos `uuid` generados en servidor/DB; IDs externos `text` opacos, nunca reinterpretar como números. Tiempos `timestamptz` en UTC; los horarios se presentan en la zona del negocio cuando se defina. Importes `numeric(14,4)` como propuesta inicial, no `float`; moneda de tres letras validada y precisión de presentación según moneda. No se calculan impuestos, cargos ni descuentos no autorizados.
- En las fichas, `NN` = NOT NULL; `?` = nullable; `PK`, `FK`, `UQ` = primary key, foreign key, unique. Salvo indicación, cada tabla de dominio con tenant incluye `id uuid PK`, `tenant_id uuid NN FK tenants(id)`, `created_at timestamptz NN`. Las mutables incluyen `updated_at`. Los nombres de índices/constraints definitivos se fijan en migraciones.
- Cada tabla con tenant que sea padre de una FK ofrece `UQ(tenant_id,id)`. Todas las referencias entre entidades de negocio son `FK(tenant_id,<id>) -> padre(tenant_id,id)`, no solamente por ID. Si una relación depende además de un padre (p. ej. variante del producto o mensaje de la conversación), usar clave compuesta adicional o validación transaccional equivalente, nunca aceptar IDs incoherentes. Índices en columnas FK según patrón de consulta.
- Estados con `text` + `CHECK` para enumeraciones acotadas, constraints de coherencia y transiciones mediante servicios; no enums por nombre de servicio o negocio. Los campos de control/versiones son internos y no equivalen a versionado visible de configuraciones/documentos.
- JSONB solo se admite para metadatos técnicos limitados de proveedores/adaptadores si el contrato real lo exige; Mastra/PgVector controlan su formato nativo. No introducir JSONB en catálogo, formularios, políticas arbitrarias o estado comercial como sustituto de relaciones. No persistir payloads brutos, prompts ni pensamientos del modelo por defecto.
- No usar borrado en cascada indiscriminado. Relaciones de negocio con RESTRICT/NO ACTION como punto de partida; borrados coordinados y explícitos. Desactivar no equivale a eliminar. Los detalles de retención quedan sujetos a RNF-PRI-04 y aprobación del piloto.

## 4. Modelo relacional de alto nivel

```mermaid
erDiagram
    TENANTS ||--o{ TENANT_MEMBERS : tiene
    AUTH_USERS ||--o| TENANT_MEMBERS : identidad
    AUTH_USERS ||--o| PLATFORM_ADMINS : identidad
    TENANTS ||--o{ ASSISTANTS : configura
    TENANTS ||--o{ CHANNEL_CONNECTIONS : conecta
    ASSISTANTS ||--o{ CHANNEL_CONNECTIONS : atiende
    CHANNEL_CONNECTIONS ||--o{ CONTACTS : identifica
    CONTACTS ||--o{ CONVERSATIONS : participa
    CHANNEL_CONNECTIONS ||--o{ CONVERSATIONS : canal
    ASSISTANTS ||--o{ CONVERSATIONS : atiende
    CONVERSATIONS ||--|| MASTRA_THREAD_REF : vinculo
    CONVERSATIONS ||--o{ MESSAGES : contiene
    CONVERSATIONS ||--o{ TURNS : procesa
    MESSAGES ||--o| TURNS : entrada
    CONVERSATIONS ||--o| COMMERCIAL_STATE : seleccion
    CONVERSATIONS ||--o{ TICKETS : deriva
    TENANTS ||--o{ CATALOG_ITEMS : ofrece
    CATALOG_ITEMS ||--o{ CATALOG_VARIANTS : opciones
    TENANTS ||--o{ KNOWLEDGE_DOCUMENTS : conoce
    KNOWLEDGE_DOCUMENTS ||--o{ VECTOR_CHUNKS : indexa
    MESSAGES ||--o{ ATTACHMENTS : adjunta
    TICKETS ||--o{ TICKET_EMAILS : notifica
```

`MASTRA_THREAD_REF` representa los IDs guardados en `conversations`, no una tabla adicional. `VECTOR_CHUNKS` representa el índice gestionado mediante PgVector, no una obligación de duplicar los vectores. Las cardinalidades de asistentes/conexiones permiten evolución; el MVP restringe a uno por tenant. En las etapas A/B, los formularios pueden no existir pero los datos necesarios se inicializan de forma segura.

### Inventario de persistencia propia propuesta

| Etapa | Tablas | Responsable |
|---|---|---|
| A | `tenants`, `tenant_members`, `platform_admins` | Identity & Tenancy |
| A | `assistants`, `channel_connections` | Assistant Configuration / Channel Integration |
| A | `catalog_items`, `catalog_variants` | Catalog |
| A | `knowledge_documents` + índice nativo de fragmentos | Knowledge & RAG |
| A | `contacts`, `conversations`, `messages`, `channel_events`, `turns` | Conversations / Channel Integration |
| A | `commercial_state`, `commercial_actions` | Commercial Control Plane |
| A | `jobs` | Ejecución durable / Delivery |
| B | `tickets`, `attachments` | Tickets & Handoff / Attachments |
| C | `conversation_reads`, `notification_recipients`, `ticket_emails` | CRM / Notifications |

Son 21 tablas propias propuestas, más objetos nativos de infraestructura. Algunos campos de B/C se incorporan mediante ALTER TABLE en su entrega, no necesariamente en la primera migración. Las tablas técnicas soportan requisitos de durabilidad y no implican pantallas nuevas. El número podrá reducirse si el agente demuestra una alternativa equivalente sin perder invariantes.

## 5. Identidad, negocio y configuración

### 5.1. `tenants` — A (RF-TEN-01/03/07)

| Campo | Tipo | Restricción / uso |
|---|---|---|
| id | uuid | PK |
| name | text | NN, nombre del negocio para administración |
| status | text | NN, `active` / `disabled` |
| created_at, updated_at | timestamptz | NN |

El negocio deshabilitado no autoriza operaciones ordinarias ni envíos. Alta manual inicial y posteriormente desde el panel de superadmin; sin planes, suscripciones o dominio personalizado en el MVP. La deshabilitación también debe coordinarse con el Send Gate.

### 5.2. `tenant_members` y `platform_admins` — A (RF-TEN-02/05/08)

| Tabla | Campos específicos | Restricciones |
|---|---|---|
| tenant_members | `user_id uuid NN FK auth.users(id)`, `role text NN`, `status text NN`, timestamps | `UQ(user_id)` (un único tenant por usuario); role `admin/operator`; status `active/disabled`. |
| platform_admins | `user_id uuid PK FK auth.users(id)`, `status text NN`, `created_at`, `updated_at` | Sin tenant; status `active/disabled`. |

El rol de superadmin no implica acceso a información privada. Para evitar ambigüedad en MVP, no asignar a la vez membresía ordinaria y permiso de plataforma al mismo usuario (propuesta; comprobar mediante servicio de provisioning serializado o constraint de diseño equivalente). El backend verifica sesión y consulta estado vigente; un JWT válido no concede acceso si la membresía fue retirada. No guardar contraseñas ni duplicar correo como identidad de autorización. La creación Auth y membresía requiere recuperación ante fallo parcial: usuario sin membresía no obtiene acceso y se concilia el alta autorizada. La UI de administración llega en C.

### 5.3. `assistants` — A, edición C (RF-AST-01 a 10)

| Campo específico | Tipo | Uso |
|---|---|---|
| name, language | text NN | Identidad e idioma principal |
| business_name, business_description, business_activity, business_goal | text | Contexto del negocio; validar campos básicos requeridos |
| tone, formality, response_length | text NN | Preferencias admitidas por formulario convencional |
| use_emojis | boolean NN | Preferencia de estilo |
| custom_instructions | text NN | Texto libre; default vacío |
| enabled | boolean NN | Activación global, default false hasta configurar |
| config_revision | bigint NN | Incrementar al cambiar configuración relevante |
| dispatch_revision | bigint NN, default 0 | M05 (09). Contador por tenant de cambios en estado del negocio, conexiones, artículos, variantes y documentos. El Send Gate mantiene FOR SHARE sobre el asistente durante el despacho. |
| activation_epoch | bigint NN | Incrementar al cambiar activación, invalida envíos pendientes |
| can_query_catalog, can_query_knowledge, can_record_preferences, can_recommend | boolean NN | Capacidades propuestas |
| allow_price_information, allow_authorized_discount, allow_known_availability | boolean NN | Políticas propuestas; no crean funcionalidades de descuentos/agenda |
| discount_response | text NN DEFAULT 'refuse' | D-P3. `refuse` u `offer_lowest_eligible`. Cotizar una variante vigente requiere catálogo, recomendación y permiso de precios. La columna no autoriza descuentos sobre importes oficiales. |
| handoff_on_purchase_intent, handoff_on_unauthorized_discount, handoff_on_unknown_information | boolean NN | Motivos opcionales de derivación, efectivos en B |

`UQ(tenant_id)` en MVP; no implementar administración múltiple. Los booleanos son propuesta derivada de RF-AST §4.3.1; cerrar su conjunto, defaults y significado antes de A02/A06. Por defecto denegar las acciones no configuradas y no ofrecer capacidades que no estén implementadas en la etapa. Solicitud humana expresa y seguridad obligatoria no son deshabilitables. Los campos de política no reemplazan los controles protegidos del código. `config_revision` no guarda versiones históricas; sirve para detectar cambios durante turnos. No almacenar System Prompt base, contrato semántico, credenciales LLM ni configuración técnica editable del modelo en la tabla. Conservar el nombre administrativo del tenant separado de la identidad pública si el negocio lo requiere.

### 5.4. `channel_connections` — A, edición C (RF-WA-01/02/08)

| Campo específico | Tipo | Uso |
|---|---|---|
| assistant_id | uuid NN FK | Asistente del mismo tenant |
| channel, provider | text NN | `whatsapp`, `zernio` únicos admitidos en MVP |
| external_connection_key | text NN | Identidad estable del número/conexión según contrato Zernio |
| external_account_id, external_profile_id | text ? | IDs opacos solo si se necesitan para la API real |
| phone_e164 | text ? | Número de negocio normalizado, cuando esté verificado |
| credential_ref | text NN | Referencia a secreto en servidor; no valor de API key |
| status | text NN | `active`, `disabled`, `invalid` |
| config_revision | bigint NN | Invalida trabajo asociado a credenciales/vinculación antigua |

`UQ(tenant_id)` en MVP y `UQ(provider,external_connection_key)` para impedir que una conexión autorizada se enrute a dos negocios. La composición exacta de la clave (cuenta/perfil/número) depende de V-05; no asumir que un profile ID identifica universalmente el número. Si el contrato exige secreto de webhook independiente, guardar otra referencia, no el secreto. El cambio de número/identidad externa requiere procedimiento explícito de reasociación o archivo; no reutilizar un ID lógico para un interlocutor distinto ni mezclar historiales. Rotación de credenciales para la misma conexión no debe cambiar su identidad. No habilitar hasta verificar autenticidad y propiedad. C no crea nuevos proveedores.

## 6. Catálogo comercial relacional — A; formularios C

```mermaid
erDiagram
    TENANTS ||--o{ CATALOG_ITEMS : posee
    CATALOG_ITEMS ||--o{ CATALOG_VARIANTS : tiene
    CATALOG_ITEMS ||--o{ COMMERCIAL_STATE : seleccionado
    CATALOG_VARIANTS o|--o{ COMMERCIAL_STATE : variante
```

### 6.1. `catalog_items`

| Campo específico | Tipo | Uso |
|---|---|---|
| kind | text NN | `product` / `service` |
| name | text NN | Nombre autorizado para uso comercial |
| description | text NN | Descripción |
| price_amount | numeric(14,4) ? | Precio base oficial; null = no informado, no cero |
| currency | char(3) NN | Moneda validada |
| commercial_conditions | text NN | Condiciones informativas; default vacío |
| active | boolean NN | Solo se ofrecen activos |
| visibility | text NN | `public` / `internal` |

CHECK importe >= 0 cuando existe. No exigir nombre único (dos ofertas pueden compartir nombre). IDs estables; búsqueda por nombre/descr. en servicio con filtro de tenant y elegibilidad. Sin inventario, stock, pedido, carrito ni agenda.

### 6.2. `catalog_variants`

| Campo específico | Tipo | Uso |
|---|---|---|
| item_id | uuid NN FK | Producto/servicio padre del mismo tenant |
| name | text NN | Nombre de variante para administración; puede ser interno |
| public_label | text ? | Denominación pública autorizada cuando no corresponda exponer name |
| is_default | boolean NN DEFAULT false | D-P2-1. Un índice único parcial permite como máximo una predeterminada por (tenant_id, item_id), incluso si está inactiva. La preferencia no modifica la visibilidad ni la elegibilidad. |
| description | text NN | Descripción pública autorizada; no introducir información interna aquí |
| price_amount | numeric(14,4) ? | Precio independiente de la variante; null = desconocido |
| active | boolean NN | Estado propio |
| visibility | text NN | `public` / `internal` |

La moneda se hereda del producto para mantener consistencia; no se permite mezclar monedas entre variantes del mismo ítem en MVP (decisión propuesta). `UQ(tenant_id,item_id,id)` permite validar FK de selección hacia variante del ítem correcto. Un padre inactivo invalida todas sus variantes; una variante interna solo puede ofrecerse si tiene proyección pública autorizada y lo permite la política. Para un ítem con variantes, la tool resuelve qué oferta es elegible; si la variante es necesaria y no se conoce, preguntar. No usar precio base como sustituto automático de variante sin precio. Ejemplo: servicio de mayor especialización usa un nombre público y precio autorizado sin revelar su categoría interna. La regla particular se configura y se verifica en Control Plane; no introducir enum de categorías de Senses.

Los precios son hechos del catálogo, no de la WM ni del texto del conocimiento. La selección almacena IDs, no un precio duplicado como autoridad. Cambios de oferta invalidan candidatos pendientes cuando proceda; revalidar precio, moneda y elegibilidad antes de iniciar envío. `updated_at` o revisión técnica monotónica permite detectar cambios; el protocolo exacto de revalidación concurrente se detalla en el diseño del motor. No introducir descuentos calculados ni campos de inventario. RF-CAT-01 a 07; BL-A03/C03.

## 7. Base de conocimiento y RAG — A; formulario C

### 7.1. `knowledge_documents`

| Campo específico | Tipo | Uso |
|---|---|---|
| title | text NN | Título del documento |
| content | text NN | Único textarea: descripción, información, FAQ, políticas informativas |
| active | boolean NN | Estado del documento |
| content_revision | bigint NN | Revisión técnica actual; incrementa al cambiar título, contenido o activación relevante |
| indexed_revision | bigint ? | Revisión publicada, null si no disponible |
| index_status | text NN | `pending`, `indexing`, `ready`, `failed`, `inactive` |
| indexed_at | timestamptz ? | Última publicación válida |
| index_error_code | text ? | Error saneado, nunca payload secreto |

Solo **título, contenido y activo/inactivo** se editan desde el CRM. Los campos de indexación son técnicos, no versionado documental. Puede mostrarse estado/error sin crear panel avanzado. Para documento activo con texto, crear trabajo durable de indexación al guardar. La desactivación excluye inmediatamente de búsqueda incluso si quedan embeddings.

### 7.2. Índice PgVector (objeto nativo; sin segunda tabla de vectores)

Proyección derivada por fragmento; identidad estable `tenant + document + revision + position`. Metadata mínima: `tenantId`, `documentId`, `revision`, `position`, texto del fragmento, modelo/dimensión del embedding si hace falta para validar compatibilidad. El título puede estar en metadata como proyección. No contiene conversaciones ni WM. El vector de 1536 dimensiones corresponde al modelo usado en el smoke; confirmar proveedor y dimensión antes de crear índice. No mezclar embeddings de modelos incompatibles. La DDL concreta y el tipo de ID que acepta PgVector deben probarse con versión fijada. Si la API exige ID UUID, usar ID determinista o mapping seguro compatible; no asumir soporte de strings arbitrarios.

```mermaid
flowchart LR
    A[Guardar documento y revisión] --> B[Job indexación durable]
    B --> C[Fragmentar texto / FAQ]
    C --> D[Embeddings y upsert]
    D --> E{Revisión sigue vigente y completa?}
    E -->|Sí| F[Publicar indexed_revision]
    E -->|No| G[No publicar; limpiar revisión obsoleta]
    H[Buscar por tenant] --> I[PgVector]
    I --> J[Validar activo y revisión publicada en DB]
    J --> K[Fragmentos autorizados]
```

Invariante de recuperación: documento activo **y** `indexed_revision = content_revision` **y** revisión de cada fragmento igual a la publicada. Filtro de tenant en consulta vectorial más validación posterior en fuente relacional. Al editar, `content_revision` aumenta e invalida inmediatamente los fragmentos viejos; un fallo de nueva indexación deja documento sin cobertura, no usa contenido obsoleto. Jobs antiguos no publican revisión nueva, verificar fencing y revisión bajo transacción. Upsert idempotente, comprobar completitud antes de publicar, limpiar por tenant/documento/revisión sin borrar actual. Reintentos acotados; estado failed visible. No construir importación PDF, FAQ separada, historial de versiones, búsqueda híbrida ni reranking. Evaluar fragmentación preservando pares pregunta/respuesta. RF-KNO-01 a 08; RNF-REL-06; BL-A04/C04.

## 8. Contactos, conversaciones, mensajes y memoria

### 8.1. `contacts` — A; administración C

Campos: `connection_id uuid NN FK`, `external_contact_key text NN`, `phone_e164 text ?`, `display_name text ?`, `first_interaction_at timestamptz NN`, `last_interaction_at timestamptz NN`. `UQ(tenant_id,connection_id,external_contact_key)` y `UQ(tenant_id,connection_id,id)`.

El identificador externo proviene del evento autenticado; teléfono normalizado es dato de búsqueda, no identidad global. El nombre puede corregirse desde el panel en C; si se acepta actualización de nombre de proveedor, no sobrescribir nombre corregido por operador sin regla explícita (propuesta: conservar nombre manual y no sobreescribirlo; almacenar `name_manually_edited boolean` en C si se requiere). No registrar datos clínicos en contacto. No usuarios Auth para clientes finales ni segmentación.

### 8.2. `conversations` — A/B

| Campo específico | Tipo | Uso |
|---|---|---|
| connection_id, contact_id, assistant_id | uuid NN FK | Mismo tenant y conexión correspondiente |
| mastra_thread_id, mastra_resource_id | text NN | IDs estables de alcance autorizado |
| next_message_seq | bigint NN | Secuencia local por conversación, inicial 1 |
| last_inbound_at | timestamptz ? | Hora efectiva del último mensaje cliente admisible, nunca retroceder por evento tardío |
| last_activity_at | timestamptz NN | Orden de bandeja |
| mode | text NN | `automatic` / `manual` (B; en A solo automatic) |
| followup_status | text NN | `open` / `pending` / `closed` (B; en A open) |
| attention_epoch | bigint NN | Aumenta al invalidar autorización de atención; A/B |
| protected_suspension | boolean NN | Bloqueo protegido de seguridad B; no se levanta por toggle ordinario |
| processing_fence | bigint NN | Versión monotónica del turno reclamado, distinta del epoch de atención |
| processing_lease_until | timestamptz ? | Vigencia de reclamación |
| active_turn_id | uuid ? | Referencia al turno actual; misma conversación (FK agregada tras crear turns) |
| memory_projection_seq | bigint NN | Checkpoint inicial 0, sujeto a V-01 |

`UQ(tenant_id,connection_id,contact_id)` para conversación estable; `UQ(mastra_thread_id)` y `UQ(tenant_id,id)`. FK adicional a contacto usando tenant y connection; validar asistente asociado a conexión mediante FK compuesta o invariante transaccional. Los tres IDs de dominio son inmutables en la conversación histórica; no reasociar un hilo a otro contacto. `threadId` propuesto `tenant:<tenant_uuid>:conversation:<conversation_uuid>`; `resourceId` `tenant:<tenant_uuid>:contact:<contact_uuid>`; derivar exclusivamente server-side y probar límites/formatos de Mastra. Mantener WM con scope `thread`, no memoria compartida por operador o tenant. Al reabrir no crear otro hilo ni borrar historial. No implementar branching ni sesiones por operador.

### 8.3. `messages` — A (manual/imágenes B)

Registro oficial de mensajes de canal y salidas pendientes, no de razonamiento ni tools.

| Campo específico | Tipo | Uso |
|---|---|---|
| conversation_id, connection_id | uuid NN FK | Coherentes entre sí |
| seq | bigint NN | Orden local estable de registro |
| direction | text NN | `inbound` / `outbound` |
| origin | text NN | `customer` / `assistant` / `operator` / `system` (este último solo aviso de canal autorizado) |
| kind | text NN | `text` en A; `image` en B |
| body | text ? | Texto de canal o caption, no razonamiento |
| operator_user_id | uuid ? | Identidad del humano cuando origen operator; autorización por membresía al enviar |
| provider_message_id | text ? | ID estable comunicado por proveedor |
| source_turn_id | uuid ? | Turno origen de salida IA; misma conversación |
| send_key | text ? | Clave idempotente para salida, estable en reintentos |
| assistant_prompt_version | text ? | Versión de instrucciones protegidas registrada al generar la salida. T15 cancela pendientes de otra versión o sin versión antes de enviar. |
| delivery_status | text NN | Estados definidos abajo |
| provider_occurred_at | timestamptz ? | Tiempo del evento, si verificable |
| accepted_at | timestamptz ? | Aceptación informada de envío |
| send_started_at | timestamptz ? | Inicio registrado de despacho |
| send_attempts | integer NN | Intentos autorizados, inicial 0 |
| send_error_code | text ? | Error categorizado/saneado |
| expected_attention_epoch, expected_activation_epoch, expected_connection_revision | bigint ? | Precondiciones de salida pendiente; no autoridad por sí solas |

Constraints: `UQ(tenant_id,conversation_id,seq)`; índice único parcial `(tenant_id,connection_id,provider_message_id)` cuando ID no nulo, ajustar scope al contrato Zernio (incluir dirección si el proveedor no garantiza unicidad transversal); `UQ(tenant_id,send_key)` para salidas no nulas. `UQ(tenant_id,conversation_id,id)` soporta FK de turno/adjuntos. Mensajes inbound solo origen customer y estado received; salidas nunca customer. Operador obligatorio para origen operator; `source_turn_id` obligatorio para IA, no para manual. Textos no vacíos para kind text; imagen B puede tener caption nulo. Todas las relaciones de turno/mensaje/conexión deben comprobar mismo tenant y conversación. Las salidas manuales/automáticas utilizan el mismo mecanismo de envío. `seq` es orden local, no evidencia de lectura ni de cronología original del proveedor. No reordenar retroactivamente turnos procesados por timestamp tardío; conservar timestamp y diagnosticar casos tardíos.

| Estado de mensaje | Interpretación |
|---|---|
| received | Mensaje entrante autenticado y registrado |
| pending | Salida autorizada para intentar despacho, aún no enviada |
| sending | Intento reservado/iniciado bajo Send Gate, sin éxito confirmado |
| accepted | Proveedor confirmó aceptación; no implica entrega/lectura |
| failed | Fallo conocido; reintentar solo si se sabe que no produjo efecto y es permitido |
| uncertain | Resultado externo desconocido; no reenviar ciegamente |
| cancelled | Descartado antes del inicio irreversible (modo, políticas, ventana, guardas) |

Los candidatos que no pasan guardas no necesitan convertirse en mensajes de canal. Los pending/sending/failed/uncertain pueden aparecer en CRM como estados operativos claramente identificados, nunca como respuestas efectivamente comunicadas. Cancelled interno no entra en historial efectivo. La proyección de contexto incluye solo inbound received y outbound accepted, con orden de comunicación efectivo validado; si una salida se aceptó tarde, tratar causalidad y reconstrucción de contexto en el motor. No asumir que toda salida del agente fue enviada. No registrar cuerpo de un candidato rechazado en logs ordinarios. RF-CON-01 a 11, RF-WA-06 y AR-10.

### 8.4. `conversation_reads` — C

Campos: `conversation_id uuid NN FK`, `user_id uuid NN`, `last_read_seq bigint NN`, `updated_at`. `UQ(tenant_id,conversation_id,user_id)`; FK compuesta a `tenant_members(tenant_id,user_id)` (añadir UQ). El cursor es monotónico, acotado al último mensaje efectivamente consultado y no supera la secuencia existente. No leído = mensajes inbound received con seq superior al cursor del operador. Propuesta: lectura por operador, no global; confirmar UX antes de C05. No es recibo de lectura de WhatsApp. No tabla de notas/etiquetas.

### 8.5. Persistencia nativa Mastra (A)

| Dato | Fuente de verdad | Regla |
|---|---|---|
| Hilo, historial interno y WM | Memory + PostgresStore | Tablas administradas por Mastra; no copiar ni definir DDL de sus columnas por suposición. |
| Contexto de comunicación efectiva | `messages` | Entrada autorizada y salidas accepted; operadores humanos incluidos. |
| Progreso de sincronización | `conversations.memory_projection_seq` | Checkpoint durable propuesto; no asumir que el adaptador lo puede actualizar atómicamente con el dominio. |
| Interpretación semántica actual | Structured Output Zod en ejecución del turno | Efímera; no persistir intenciones como memoria ni almacenar todos los outputs por defecto. |
| Selección comercial autorizada | `commercial_state` + catálogo | WM puede contener referencias, nunca autorizar precio/acción. |

No crear tablas `working_memory`, `semantic_memory` ni extractor propios. Antes de cerrar A05/A07 probar las APIs soportadas para introducir mensajes efectivos, IDs de proyección y recuperación tras fallo entre escritura nativa y checkpoint; el cursor por sí solo no garantiza idempotencia. Si una salida fallida posteriormente pasa a accepted con seq menor al cursor, reconciliar explícitamente por ID o reconstruir contexto efectivo; no saltarla. Si la API guarda candidatos automáticamente y no permite aislamiento, usar contexto efectivo explícito con WM nativa, previa validación V-01 y revisión de AR-10. Las escrituras nativas de WM pueden no respetar el fencing del dominio: no permitir nuevo turno hasta asegurar exclusión/recuperación de escrituras viejas o validar una estrategia soportada de reconciliación. No declarar esta garantía resuelta por PostgresStore solamente.

## 9. Trabajo durable, recepción, turnos y efectos — A

Estas tablas responden a AR-08 y RNF-REL-01 a 05; no son módulos de negocio adicionales. La decisión de Cloud Tasks/Scheduler sigue pendiente (V-04). Las filas PostgreSQL son fuente de trabajo; una tarea externa contiene solo referencia opaca al trabajo y no concede autorización.

### 9.1. `channel_events`

Campos: `connection_id uuid NN FK`, `event_key text NN`, `event_type text NN`, `provider_occurred_at timestamptz ?`, `received_at timestamptz NN`, `message_id uuid ? FK`, `status text NN (applied/ignored/rejected)`, `error_code text ?`. `UQ(tenant_id,connection_id,event_key)`. Guardar únicamente metadata normalizada suficiente para deduplicación y reconciliación; eventos no autenticados se rechazan antes de asociar tenant/crear registro (log saneado). Identidad estable del evento según Zernio; si no hay ID de evento, diseñar clave de evento/mensaje garantizada por contrato, no hash de texto como sustituto. Dos eventos distintos que refieren al mismo mensaje inbound no crean dos mensajes. La FK a message debe incluir connection, o verificarse en la misma transacción. El acuse se emite después de commit del efecto local; si no hay commit, permitir reentrega según contrato.

### 9.2. `turns`

Campos: `conversation_id uuid NN FK`, `inbound_message_id uuid NN FK`, `status text NN`, `attempt_count integer NN`, `fence bigint ?`, `started_at timestamptz ?`, `finished_at timestamptz ?`, `error_code text ?`, `config_revision bigint ?`, `expected_dispatch_revision bigint ?`, `attention_epoch bigint ?`, `activation_epoch bigint ?`. `UQ(tenant_id,inbound_message_id)` y `UQ(tenant_id,conversation_id,id)`. El mensaje de entrada pertenece a la misma conversación, es inbound/received. `status` propuesto: `pending`, `running`, `awaiting_dispatch`, `completed`, `skipped`, `failed`, `needs_reconciliation`. Las razones de skip/fallo distinguen modo, política, error, etc. Un turno completado no significa que se envió una respuesta: consultar messages/actions. No almacenar prompts o candidatos completos. Si se necesita diagnóstico semántico, registro mínimo saneado y de retención acordada, no una copia permanente del contexto. Los reintentos conservan identidad del turno. En cada reclamación que aumenta `attempt_count`, PostgreSQL captura `assistants.dispatch_revision` en `expected_dispatch_revision`. El despacho automático exige igualdad y rechaza candidatos anteriores a la migración que carezcan de revisión. El ledger de efectos determina qué no repetir, aunque el turno vuelva a ejecutarse.

### 9.3. `jobs` — cola lógica y recuperación

| Campo específico | Tipo | Uso |
|---|---|---|
| kind | text NN | `process_turn`, `send_message`, `index_document`; B `fetch_attachment`; C `send_ticket_email` |
| dedupe_key | text NN | Clave estable del trabajo y revisión/effect cuando aplica |
| turn_id, message_id, document_id | uuid ? FK | Referencia según kind |
| document_revision | bigint ? | Obligatoria para index_document |
| attachment_id, ticket_email_id | uuid ? FK | Se incorporan en B/C con sus tablas |
| status | text NN | `pending`, `running`, `done`, `failed`, `cancelled`, `needs_reconciliation` |
| available_at | timestamptz NN | Próximo intento permitido |
| attempt_count | integer NN | Inicial 0; máximo definido por política técnica |
| lease_until, claimed_by | timestamptz ?, text ? | Reclamación temporal; worker técnico |
| fence | bigint NN | Incrementar cada reclamación; no confundir con conversation fence |
| last_error_code | text ? | Categorizado, sin secretos |

`UQ(tenant_id,dedupe_key)`; CHECK por kind exactamente una referencia permitida, revisión solo en indexación; campos de B/C no se crean hasta migración respectiva. Referencias compuestas por tenant, no un `payload` arbitrario. `process_turn:<turn_uuid>`, `send_message:<message_uuid>`, `index_document:<document_uuid>:<revision>` como ejemplos de clave. Un trabajo externo en Cloud Tasks no reemplaza esta tabla. Las tareas pueden repetirse y ejecutarse fuera de orden: reclamar filas elegibles bajo transacción breve, verificar estado/lease/fence y recuperar alcance. El reconciliador busca pendientes y leases vencidos, con límites y autorización. No confiar en in-memory queue ni polling perpetuo de instancia request-based. No ejecutar trabajo marcado incierto de envío como reintento normal.

### 9.4. Control Plane — `commercial_state` y `commercial_actions`

`commercial_state`: `conversation_id uuid NN FK UQ(tenant_id,conversation_id)`, `selected_item_id uuid ? FK`, `selected_variant_id uuid ? FK`, `preference_text text ?`, `state_revision bigint NN`, `updated_at`. Variante requiere ítem y FK `(tenant_id,selected_item_id,selected_variant_id)` a variante correspondiente; cambiar ítem limpia variante previa incompatible en la misma transacción. Preferencia comercial vigente como texto limitado y validado, no lista de atributos personalizados ni diagnóstico; WM conserva los hechos conversacionales. Estado no contiene importe autorizado duplicado, `payment_status`, reserva, carrito ni pedido. Revalidar selección ante cambios/desactivación. Las intenciones de compra o pago no son efectos.

`commercial_actions`: `conversation_id uuid NN FK`, `turn_id uuid NN FK`, `effect_key text NN`, `action_type text NN`, `status text NN`, `reason_code text ?`, `result_ticket_id uuid ? FK` (B), `result_state_revision bigint ?`, `completed_at timestamptz ?`. `UQ(tenant_id,effect_key)`. Acciones iniciales: selección y preferencia; B derivación/escalamiento. Estados `applied`, `blocked`, `failed` (con reintento permitido solo si ningún efecto confirmado); efectos externos tienen estados separados en messages/ticket_emails. La identidad de efecto se deriva de turno/operación validada por servidor, no del texto del LLM ni de IDs que este invente. Si un mismo turno puede realizar más de una acción legítima, definir clave de operación estable con ordinal/identidad de acción canónica en el diseño del motor; no deduplicar una intención nueva legítima por coincidir con texto previo. Insertar efecto y mutación de estado en la misma transacción; si ya aplicado devolver resultado existente, sin reejecutar. Una acción fallida no autoriza confirmar nada. Bloqueos se registran con códigos saneados, sin almacenar prompts. Las herramientas no escriben SQL directamente.

### 9.5. Transacciones y garantías críticas

```mermaid
sequenceDiagram
    participant W as Webhook
    participant D as PostgreSQL
    participant E as Ejecutor
    participant P as Proveedor WhatsApp
    W->>D: TX1 evento + contacto + conversación + mensaje + turno/job
    D-->>W: Commit durable
    W-->>W: Acuse válido
    E->>D: TX2 reclamar turno elegible + lease/fence
    E->>E: Inferencia y tools fuera de TX larga
    E->>D: TX3 validar fence y registrar efectos/salida/job
    E->>D: Coordinar Send Gate y registrar inicio
    E->>P: Despacho permitido
    P-->>E: Resultado conocido o incierto
    E->>D: TX4 registrar resultado y avance seguro
```

TX1 usa upsert de identidad, deduplicación por evento/mensaje y secuencia local bajo coordinación de conversación. Una reentrega no incrementa seq ni crea nuevo turno por el mismo mensaje. Registrar mensaje incluso si IA no está activa, y marcar turno skipped cuando corresponda; no ejecutar generación mientras suspendida. Las restricciones de prueba de WhatsApp se aplican desde A.

TX2 reclama solo el turno elegible más antiguo de la conversación. Verificar `active_turn_id`, lease y `processing_fence`; ordenar por seq del inbound, no por hora de llegada del job. No mantener conexión/lock durante toda la inferencia. Cada escritura de dominio del worker requiere fence vigente y, cuando aplica, revisión de estado y autorización. Bloquear avance si el turno anterior todavía puede alterar memoria o tiene despacho incierto que afecta contexto; resolver/conciliar con límite y evidencia, no congelar indefinidamente sin diagnóstico. V-01/V-04 deben cerrar protocolo de exclusión de escrituras nativas.

TX3 registra mutaciones comerciales con action ledger en sus propias transacciones (no en una transacción larga durante el LLM); al cerrar generación verifica la vigencia y registra salida autorizada + job, o skip/bloqueo. Nunca repetir acciones ya confirmadas al regenerar texto. No garantizar atomicidad de la escritura nativa de Mastra con tablas propias sin prueba.

TX4 registra resultado de proveedor. El Send Gate debe coordinar el **inicio de despacho** con toma de control, activación global y deshabilitación de tenant/conexión. Los epochs permiten detectar invalidación, pero un check seguido de una llamada HTTP sin exclusión no es garantía. El diseño de motor debe concretar protocolo de reserva/lock breve, tiempo acotado de inicio, espera o estado pendiente explícito de takeover/desactivación y registro de incertidumbre; no confirmar cambio mientras un inicio posterior no autorizado sea posible. No reusar un resultado de worker vencido para iniciar otro envío; si el efecto externo ya se inició, registrar evidencia/reconciliar sin borrarla. Si proveedor no soporta idempotency key/consulta, no reintentar ciegamente incertidumbre. No prometer exactly-once externo. Estados y claves de este modelo son necesarios, no prueba de que se ha resuelto la carrera. RF-WA-04/05/06, RNF-REL-02/03/07.

## 10. Atención humana, tickets y archivos — B

### 10.1. `tickets`

Campos: `conversation_id uuid NN FK`, `reason_code text NN`, `summary text NN`, `priority text NN (normal/high/critical)`, `status text NN (pending/resolved)`, `source_turn_id uuid ? FK`, `resolved_by_user_id uuid ?`, `resolved_at timestamptz ?`, `updated_at`. El resumen es mínimo y no inventa información; motivo definido por catálogo de códigos protegidos/admitidos (conjunto a aprobar antes de B02/B04, no enum Senses del smoke). Verificar tenant/conversación de turno y pertenencia del operador que resuelve. CHECK: resolved implica timestamp y actor autorizado; pending no tiene resolución. Los motivos/prioridades de seguridad son protegidos. Una FK a `auth.users` o referencia de actor auditable debe prever borrado de usuario según retención, sin alterar historia del ticket.

Idempotencia principal: `commercial_actions.effect_key` enlaza a ticket creado/reutilizado. Como propuesta de política, un ticket pendiente por conversación/motivo puede agregarse a la misma solicitud si así se aprueba; no imponer índice único parcial por motivo hasta definir solicitudes nuevas legítimas (V-07). Reprocesar después de resolver nunca crea otro ticket para el mismo efecto anterior. Una solicitud nueva legítima puede crear otro. No asignación avanzada, SLA ni notas.

Derivación: transacción de creación/reuso de ticket + acción + modo manual/seguimiento pendiente + incremento attention_epoch + aviso pendiente autorizado, cuando corresponda. El aviso de transición es excepción específica, de un solo efecto, no autorización general de IA; vincularlo al ticket mediante `messages.handoff_ticket_id uuid ?` (B), exigir misma conversación y `UQ(tenant_id,handoff_ticket_id)` parcial para aviso único propuesto. Si no puede enviarse, ticket sigue pendiente y no se reactiva IA. En situación crítica, aplicar suspensión protegida y prioridad correspondiente, con procedimiento aprobado. Un fallo al crear ticket no se comunica como éxito; mantener bloqueo seguro y recuperación de la solicitud, sin prometer atención inexistente.

### 10.2. Transiciones de atención (propuesta para cerrar V-07)

| Evento | mode | followup_status / otros |
|---|---|---|
| Primera interacción | automatic | open; asistente global puede estar inactivo |
| Toma de control confirmada | manual | Sin cambio automático de seguimiento; incrementar epoch |
| Derivación confirmada | manual | pending; incrementar epoch; ticket pending |
| Nuevo mensaje durante espera | manual | pending; no reactiva |
| Resolver ticket | Sin cambio | No cambia seguimiento ni suspensión por sí solo |
| Reactivar IA autorizada | automatic | Conservar seguimiento y tickets; aumentar epoch; solo si suspensión protegida permite |
| Cerrar conversación | Sin cambio | closed; conservar historia y memoria |
| Nuevo mensaje en closed | Sin cambio | pending si hay ticket pendiente que requiere atención; si no, open |
| Desactivar asistente | Sin cambio individual | Bloquear todo nuevo inicio automático, aumentar activation_epoch |

Conservar seguimiento al reactivar y priorizar pendiente al reabrir son decisiones propuestas para resolver el detalle pendiente de BF §3.1. No modificar automáticamente estados de tickets. Validar autorización y carreras entre cambios. Reactivación no reenvía mensajes descartados. Para una suspensión protegida, requerir procedimiento/actor explícitamente autorizado, no un toggle ordinario; definir condiciones con negocio antes del piloto.

### 10.3. `attachments`

Campos: `message_id uuid NN FK`, `external_media_id text ?`, `media_key text NN`, `object_key text ?`, `mime_type text ?`, `size_bytes bigint ?`, `status text NN (pending/available/failed/rejected)`, `error_code text ?`, `updated_at`. `UQ(tenant_id,message_id,media_key)` para evitar duplicados. Asociación privada mediante mensaje->conversación->tenant. `object_key` opaco y único en bucket de producto, p. ej. `tenant_uuid/conversation_uuid/attachment_uuid`; no usar nombre de archivo del usuario como path. MIME real y tamaño validados; `available` requiere object_key, MIME y tamaño positivos. Solo imágenes admitidas en B (definir lista/tamaño y controles de seguridad antes de desplegar). No guardar URL firmada persistente ni URL de descarga arbitraria. Recuperar desde origen de proveedor autenticado según contrato, proteger SSRF, limitar tiempo/tamaño, guardar en Storage privado. Si upload termina y falla actualización DB, conciliar objeto huérfano por clave estable; si DB dice available pero archivo falta, no presentar descarga exitosa. Solicitar URL firmada breve solo tras permiso de conversación; no exponer secretos. No OCR, extracción de importes o comprobación de pago. El bucket de smoke permite texto/JSON/PDF y no constituye validación de imágenes.

## 11. Correo y notificaciones — C

El ticket es la notificación inicial en B. No crear correos reales ni dependencias del transporte simulado en A/B.

- `notification_recipients`: `email text NN`, `email_normalized text NN`, `active boolean NN`, `created_at`, `updated_at`; `UQ(tenant_id,email_normalized)` (normalización de destinatario acordada). Administración mediante mecanismo autorizado; no es sistema de routing, campañas ni listas de marketing. Confirmar destinatarios y si se requiere formulario mínimo o inicialización controlada en C07.
- `ticket_emails`: `ticket_id uuid NN FK`, `recipient_id uuid NN FK`, `recipient_address text NN` (snapshot mínimo de destino autorizado al crear), `idempotency_key text NN`, `status text NN (pending/sending/accepted/failed/uncertain/cancelled)`, `provider_message_id text ?`, `attempt_count integer NN`, `accepted_at timestamptz ?`, `last_error_code text ?`, `updated_at`. `UQ(tenant_id,idempotency_key)`; identidad propuesta ticket + evento de notificación + destinatario. No copiar historial ni resúmenes clínicos al correo; referencia mínima al CRM autenticado. Revalidar destinatario activo y autorizado al enviar; cambio de dirección cancela o requiere nueva autorización, no redirige automáticamente un efecto pendiente. Aceptación proveedor no garantiza lectura. Ticket + registro de correo/job en transacción si elegible en C; si transporte falla, ticket sigue disponible. No emitir correo duplicado por resultado incierto; reconciliar si proveedor lo permite. No guardar cuerpo completo si puede construirse desde referencia mínima.

## 12. Índices mínimos, acceso y capacidad

| Tabla / objeto | Índice o restricción principal | Consulta / objetivo |
|---|---|---|
| tenant_members | unique user_id; (tenant_id,status) | Resolver pertenencia/administrar usuarios |
| assistants / channel_connections | uniques por tenant; external_connection_key por provider | Configuración y routing autorizado |
| contacts | (tenant_id,connection_id,external_contact_key) unique; (tenant_id,phone_e164) C | Identidad y búsqueda |
| conversations | unique contacto/conexión; (tenant_id,last_activity_at DESC,id); (tenant_id,mode,last_activity_at) C | Bandeja y filtro, paginación estable |
| messages | unique conversación/seq; provider_message_id parcial; send_key | Historial, deduplicación y envío |
| channel_events | unique conexión/event_key | Reentregas |
| turns | unique inbound_message_id; (tenant_id,conversation_id,status) | Reclamo y recuperación |
| jobs | unique dedupe_key; (status,available_at,id) para pendientes; (status,lease_until) para running | Reconciliación acotada |
| commercial_state/actions | unique conversación; unique effect_key; (tenant_id,conversation_id,created_at) | Selección y efectos |
| catalog_items/variants | (tenant_id,active,kind); (tenant_id,item_id,active) | Oferta autorizada |
| knowledge_documents | (tenant_id,active,index_status) | Vigencia e indexación |
| PgVector | filtro tenant + metadatos según adapter; índice vectorial compatible | Búsqueda semántica; medir recall y selectividad antes de elegir HNSW/otro |
| tickets | (tenant_id,status,created_at DESC,id); (tenant_id,conversation_id,status) | Bandeja pendiente y seguimiento |
| attachments | unique mensaje/media_key; unique object_key cuando no nulo | Acceso privado y recuperación |
| conversation_reads | unique conversación/usuario | No leídos |
| ticket_emails | unique idempotency_key; (tenant_id,ticket_id) | Estado y deduplicación |

En índices de tenant se incluye `tenant_id` salvo identidad global explícita. Usar paginación por cursor en historial/bandeja y límites de consulta; no cargar conversaciones completas para listar. Para nombre/phone C comenzar con búsqueda simple y medir antes de pg_trgm u otro índice; no agregar Elasticsearch. Índices parciales de pendientes y FK se ajustan con EXPLAIN y volumen sintético. pgvector filtro obligatorio y postvalidación; si ANN con filtro pierde recall, ajustar estrategia o consulta exacta según corpus, no relajar filtro. Evitar duplicar índices ya creados por UQ/PK. Mantener pool por instancia acotado, considerar pools de vector y Mastra, tiempos de espera y límite del plan; verificar conexiones con escalado. No heredar tamaño/pool de smoke como SLO.

## 13. Seguridad PostgreSQL, Auth y Storage

### 13.1. Roles y acceso

| Principal | Permisos previstos |
|---|---|
| `anon` / `authenticated` Data API | Sin acceso directo a tablas de producto, Mastra o vectores; frontend utiliza API Hono. Auth solo para sesión. |
| Rol de migración/provisioning | DDL y grants necesarios, separado del runtime; nunca desde petición de cliente. |
| Rol runtime dominio | DML mínimo en objetos necesarios, no propietario ni BYPASSRLS; contexto de tenant autorizado o rol de plataforma estrictamente limitado. |
| Runtime Mastra/PgVector | Permisos mínimos compatibles con la librería; definir inicialización separada si soportada; probar aislamiento de acceso por IDs y filtros. |
| Servicios Storage/Auth administrativos | Credencial restringida en backend para operaciones autorizadas; nunca al navegador. |

Propuesta para RLS de dominio: políticas `USING` y `WITH CHECK` con tenant de contexto transaccional validado por servidor (p. ej. `SET LOCAL app.tenant_id` parametrizado mediante `set_config(..., true)`), rol no propietario y grants explícitos. Todas las queries de esa operación deben usar **la misma conexión/transacción**; no usar `SET` persistente en pool ni aceptar contexto del body. Contexto ausente deniega. Los caminos de identidad/resolución de conexión y reclamación global de jobs necesitan acceso de bootstrap acotado (consultas específicas mediante rol/función separada, sin permiso general sobre mensajes); después procesar con contexto autorizado del tenant. Un superadmin no recibe rol SQL de lectura transversal. No confiar en que variables de sesión por sí solas defienden contra SQL arbitrario: queries parametrizadas, roles y rutas restringidas siguen siendo obligatorios.

V-03 debe probar compatibilidad de `PostgresStore` y `PgVector` con roles/esquemas y contextos de tenant. No asumir que propaguen `SET LOCAL` de una transacción del dominio cuando usan su propio pool. Para objetos nativos: denegar acceso Data API y permisos de otros módulos, usar namespace de hilo/recurso y filtro tenant obligatorio en adaptadores, verificar objeto y grants en el remoto; añadir RLS compatible si se puede garantizar contexto. Si no se puede aplicar aislamiento requerido, no declarar cumplido RNF-SEC-02 ni abrir piloto; documentar límite y alternativa comprobada. No usar conexión `postgres` privilegiada como mecanismo ordinario ni afirmar que RLS la protege. La migración del smoke revoca grants globales en public: no copiar esa operación sobre un proyecto con otros recursos sin análisis; usar entorno propio y permisos acotados a objetos de producto. Probar permisos de tablas creadas por librería después de init/upgrade. Bloquear rutas genéricas MastraServer y `/api/working-memory` del producto.

### 13.2. Auditoría mínima y privacidad

Trazas estructuradas correlacionadas por tenant/conversación/mensaje/turno/effect/job, sin secretos, payloads completos o texto clínico por defecto. Registro de acciones administrativas relevantes (cambio de rol/activación/conexión, toma de control, resolución) con actor, identificadores, resultado y timestamp en registro técnico protegido; no construir módulo visual de auditoría ni guardar copia íntegra de configuraciones. Si la política de piloto exige almacenamiento durable adicional para auditoría, cerrar diseño y retención antes de C08.

Inventario de eliminación: contacto y conversaciones, mensajes, turnos, estado comercial, efectos, tickets, notificaciones, archivos, threads/resources/WM nativos, jobs y eventos asociados, logs y backups conforme a política. Para conocimiento, invalidar documento y eliminar fragmentos; para tenant completo, desactivar y detener trabajos antes de eliminar datos. No confundir delete en PostgreSQL con eliminación en LLM, proveedor WhatsApp, Storage o backups. Definir orden de borrado, permisos, legal hold si aplica y verificación de que no reaparece contenido por job tardío. Minimizar información de pacientes y no guardar datos de prueba reales. Confirmar plazos de retención, copias de seguridad, restauración y tratamiento por proveedores antes del piloto; no fijar plazos legales sin revisión. RNF-PRI-01 a 06, RNF-REL-09.

## 14. Migraciones e implementación incremental

| Lote propuesto | Backlog | Alcance |
|---|---|---|
| M01 | A01/A02 | Esquema app, tenants, membresías, plataforma, assistants; roles/grants/RLS y seed sintético aislado |
| M02 | A03 | Catálogo y variantes, constraints, dos negocios con ofertas diferentes |
| M03 | A04 | Documentos y jobs de indexación (crear jobs con kind/documento primero si procede); provisioning PgVector y permisos; prueba de vigencia |
| M04 | A05/A06/A07 | Conexiones iniciales, contactos/conversaciones/mensajes/turnos, selección y ledger; PostgresStore controlado; referencias circulares agregadas después de crear tablas |
| M05 | A08/A09 | Eventos y tipos de trabajo de turno/envío, constraints de ejecución, índices y pruebas de concurrencia, reconciliación y aislamiento |
| M06 | B01/B02/B04 | Modo/seguimiento/suspensión, tickets, referencia de aviso y efectos; prueba de takeover y crisis |
| M07 | B03/B05 | Adjuntos, jobs de descarga y bucket privado de imágenes |
| M08 | C01–C06 | Lecturas y datos mínimos de contactos, índices de búsqueda; ajuste de conexión/ventana y validaciones administrativas |
| M09 | C07/C08 | Destinatarios, correos/jobs; revisión integral de permisos, backup/restore, eliminación y operación |

Orden orientativo dentro de etapas, no fechas. `jobs` puede crearse completo para tipos A al diseñar M03–M05, con FKs añadidas tras entidades de referencia; no dejar estados sin integridad al abrir tráfico. Los campos de identidad necesarios para probar A se crean aunque el formulario llegue en C. Aplicar migrations desde CI/procedimiento autorizado; no ejecutar DDL concurrente de cada réplica sin comprobar inicialización de Mastra/PgVector. Probar en base vacía, upgrades y permisos efectivos; cambios destructivos requieren plan de recuperación, no asumir que todo tiene rollback SQL seguro. Verificar extensiones `pgcrypto`/`vector` según entorno; usar TLS y versiones fijadas. Seed únicamente sintético con dos tenants y escenarios distintos. No migrar datos, contraseñas ni recursos `smoke_*` o reales de Senses.

### 14.1. Qué adaptar del smoke

| Origen experimental | Destino conceptual | Tratamiento |
|---|---|---|
| smoke_tenant_members | tenants / tenant_members / platform_admins | Adaptar roles y pertenencia; no copiar usuarios seed |
| smoke_thread_owners | conversations + memberships | Sustituir dueño individual por identidad estable de cliente y permisos por tenant |
| smoke_commercial_cases (selection JSONB/payment_status) | commercial_state + commercial_actions | Modelo relacional, retirar pagos y enums de Senses |
| smoke_tickets | tickets | Motivos configurados/admitidos, estado pending/resolved, relación a efecto durable |
| smoke_emails | ticket_emails | Solo C, proveedor real autorizado; no transporte simulado |
| smoke_receipts | Ninguna tabla de comprobación de pago | Excluir; adjuntos de mensaje B |
| smoke_documents + smoke_knowledge_vectors | knowledge_documents + índice PgVector | Una fuente documental y proyección de fragmentos, quitar duplicación experimental |
| tablas Mastra creadas por PostgresStore | objetos nativos de producto | Preservar gestión por librería; no copiar DDL interna ni datos de PoC |

La migración del laboratorio prueba PostgreSQL, RLS en tablas propias y persistencia, no resuelve los grants nativos ni los roles del producto. Los locks de Control Plane del PoC no garantizan orden de generación/despacho completo. Referencias: `FINAL_REPORT.md` §7/9, `REUSABILITY_MATRIX.md` y `ARCHITECTURE.md` §12.

## 15. Pruebas de aceptación del modelo

| ID | Prueba | Resultado esperado / trazabilidad |
|---|---|---|
| DM-T01 | Dos tenants con IDs externos iguales y referencias cruzadas deliberadas | Ningún acceso cruzado; FK/servicio rechaza relaciones ajenas. AI-03, RNF-SEC-02 |
| DM-T02 | Usuario inactivo, operador intenta administrar y superadmin intenta leer historial | Denegación real en servidor y permisos SQL/Storage adecuados. RF-TEN-02/05 |
| DM-T03 | Variantes, precio nulo/cero, padre inactivo y variante de otro producto | Importe oficial correcto, no fallback inventado ni relación inválida. AI-01/05 |
| DM-T04 | Editar/desactivar documento durante indexación; job viejo termina tarde | Fragmentos obsoletos no se recuperan, revisión vigente no se sobreescribe. AI-06 |
| DM-T05 | Dos operadores consultan misma conversación; corregir dato y redeploy | Mismo hilo, WM vigente, historial efectivo preservado. AI-02/08 |
| DM-T06 | Evento duplicado, evento distinto del mismo mensaje, contactos concurrentes | Un mensaje y un turno por entrada; sin duplicar contacto ni secuencia. AI-04 |
| DM-T07 | Reinicio entre commit/publicación, lease vencido y worker antiguo | Recuperación durable; no sobrescribir estado nuevo ni memoria corregida; pruebas nativas obligatorias. RNF-REL-01/03/04 |
| DM-T08 | Guard bloquea salida / proveedor falla / aceptación tardía | Contexto no contiene texto no comunicado; reconciliar aceptaciones tardías sin duplicar. AR-10/V-01 |
| DM-T09 | Envío de resultado incierto | Estado visible y conciliación; sin reintento ciego. RF-WA-05/06 |
| DM-T10 | Toma de control/desactivación en carrera con despacho | No iniciar envío indebido después de confirmar control; prueba entre dos instancias. AI-08/RNF-REL-07 |
| DM-T11 | Repetir derivación, resolver y repetir evento antiguo; solicitud nueva | Ticket original y efecto conservados, nueva solicitud legítima admitida; sin reactivación automática. AI-07/10 |
| DM-T12 | Descargar imagen, URL de otro tenant, upload incompleto | Acceso privado, recuperación de fallo, sin validar pago. AI-09 |
| DM-T13 | Cursor de lectura por usuario y búsqueda de contacto | No leídos correctos según decisión UX, datos del mismo tenant. RF-CON-12/13/14 |
| DM-T14 | Ventana expirada y fallo/reintento de correo | No envío fuera de condiciones; ticket permanece, no duplicar correo. AI-12/13 |
| DM-T15 | Inspeccionar roles y objetos nativos tras init/upgrade | Sin acceso Data API indebido; runtime mínimo; comprobar RLS y grants reales. V-03/RNF-SEC-03 |
| DM-T16 | Eliminación controlada y restauración sintética | No recuperar contenido borrado por jobs tardíos; RPO/RTO acordados y evidencia de restore. RNF-PRI-04/REL-09 |

Las pruebas de modelo no sustituyen Evals conversacionales ni las puertas A/B/C. No se han ejecutado estas pruebas contra el esquema propuesto; su implementación corresponde al producto. Usar Vitest/integración PostgreSQL, tests de contrato y concurrencia reales entre instancias, con datos sintéticos. No usar puntuación de juez como prueba de integridad, permisos o idempotencia.

## 16. Validaciones y decisiones abiertas para OpenCode

| ID | Decisión o prueba requerida | Antes de |
|---|---|---|
| MD-V01 | Confirmar APIs nativas de PostgresStore/Memory: identidad de thread/resource, proyección efectiva, idempotencia, escrituras WM y eliminación; ajustar checkpoint si no basta. | A05/A07 |
| MD-V02 | Confirmar esquemas, roles, provisioning/DDL y RLS/grants reales de tablas Mastra/PgVector; probar pools independientes, contexto transaccional y rutas bootstrap. | A01/A04/A05 |
| MD-V03 | Confirmar contratos de Zernio para identidad de conexión/evento/mensaje, timestamp, estados, media e idempotencia; ajustar uniques sin inventar garantías. | A08; media B03 |
| MD-V04 | Elegir mecanismo durable de ejecución y reconciliación, validar lease/fence y Send Gate contra cambio global y modo manual; aprobar costos si Cloud Tasks/Scheduler. | A08/B01 |
| MD-V05 | Confirmar modelo de embedding, fragmentación, IDs e índice soportados; control de revisiones concurrentes y eliminación. | A04 |
| MD-V06 | Cerrar políticas booleanas y defaults, reglas de elegibilidad pública/interna, moneda por ítem y comportamiento cuando precio/variante no existe. | A02/A03/A06 |
| MD-V07 | Aprobar motivos/prioridades, deduplicación de solicitudes distintas, transiciones de seguimiento y suspensión protegida con procedimiento de Senses. | B01/B02/B04 |
| MD-V08 | Confirmar lectura por operador, corrección de nombre y administración mínima de destinatarios; proveedor correo y destino autorizado. | C05/C07 |
| MD-V09 | Aprobar retención, borrado, protección de datos, backup/restore, permisos y condiciones del piloto. | Desde A; cierre C08 |

No aumentar alcance para resolver estos puntos. Si una propuesta técnica no es compatible, documentar evidencia y proponer la alternativa mínima; no sustituir de forma silenciosa capacidades nativas por un sistema propio. Las decisiones de detalle no aprobadas se mantienen como propuestas. No implementar JSONB de atributos de catálogo, plantillas, carga de documentos, múltiples asistentes activos, ventas/pagos, recordatorios, campañas o dashboards.

## 17. Siguiente paso

El diseño del modelo se revisa junto con `ARCHITECTURE.md`. A continuación, `CONVERSATION_ENGINE_DESIGN.md` concretará contrato de interpretación, contexto, WM, orquestación, acciones y autorización de salida, incluyendo las pruebas V-01/V-04 y los invariantes de este documento. Después `PROJECT_STRUCTURE.md` e `IMPLEMENTATION_PLAN.md` definirán módulos y selección del código reusable. OpenCode debe validar este diseño contra el repo y las dependencias reales antes de generar migraciones SQL o iniciar `gradia-chat`. Conservar el PoC sin modificaciones.
