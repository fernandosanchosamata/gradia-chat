# gradIA chat — Diseño del motor conversacional del MVP

**Versión:** 1.0 · **Fecha:** 2026-12-17  
**Estado:** Propuesta técnica para revisión y validación focalizada por OpenCode. No autoriza todavía implementación, despliegues ni contratación.  
**Principios:** Conversation Engine First · Native First · Control determinista de efectos · Multitenant by Design.

## 1. Propósito y alcance

Definir cómo se procesa una conversación comercial de WhatsApp dentro de gradIA chat: interpretación semántica, construcción del contexto, memoria, recuperación de información autorizada, decisiones comerciales, generación, entrega y recuperación de errores. El objetivo no es construir un framework de agentes sobre Mastra, sino integrar sus capacidades nativas con los controles de dominio y las garantías de entrega que necesita un CRM multitenant.

El documento desarrolla AR-02, AR-03, AR-06, AR-08 a AR-12 de `ARCHITECTURE.md` y respeta las entidades y fuentes de verdad propuestas en `DATA_MODEL.md`. Los requisitos funcionales, criterios de aceptación, flujos y etapas siguen definidos en `PRODUCT_SCOPE.md`, `FUNCTIONAL_REQUIREMENTS.md`, `BUSINESS_FLOWS.md`, `MVP_BACKLOG.md` y `NON_FUNCTIONAL_REQUIREMENTS.md`, todos v1.0.

La evidencia técnica procede de `FINAL_REPORT.md`, `REUSABILITY_MATRIX.md`, `CAPABILITY_MATRIX.md` y de la revisión del repositorio `mastra-whatsapp-poc` en el commit `263c67f4fd58b88629ac939e9c2dc6e69c8f87de`, realizada para la arquitectura. Las firmas de TypeScript que aparecen aquí son **contratos conceptuales del producto**, no APIs exactas de Mastra ni código listo para copiar. Las capacidades no probadas se identifican como validaciones pendientes. No se han ejecutado pruebas nuevas ni modificado el repositorio al redactar este diseño.

### 1.1. Alcance por etapa

| Etapa | Motor y capacidades |
|---|---|
| A — Núcleo conversacional | Dos agentes con orquestación explícita, configuración por negocio, historial y WM persistentes, catálogo, RAG, control comercial básico, guardas, WhatsApp textual de prueba y Evals. |
| B — Atención humana | Intervención manual, tickets, derivaciones durables, aviso de transición, escalamiento protegido, imágenes privadas y continuidad tras intervención humana. |
| C — Cierre del MVP | Configuración administrable, control definitivo de ventana WhatsApp, correo de tickets y aceptación integral. |

No se implementan pagos, validación de comprobantes, agenda, reservas, pedidos, inventario, campañas, recordatorios, plantillas salientes, audio, multicanal ni múltiples asistentes por negocio. Tampoco se crean un Memory Extractor, Observational Memory, motor propio de RAG vectorial, DSL de reglas, router de agentes generalista, FSM por intención, ni un constructor de workflows. Un problema observado y reproducible podrá justificar una ampliación mínima, con evidencia y aprobación.

## 2. Decisiones del motor

| ID | Decisión propuesta | Motivo |
|---|---|---|
| CE-01 | Conversation Engine como servicio de aplicación independiente de Hono, CRM y Zernio. | Reutilizar el mismo recorrido en canal real y pruebas sintéticas. |
| CE-02 | Semantic Agent + Commercial Agent, coordinados explícitamente por el servicio de turno. | La interpretación estructurada debe participar en decisiones y respuesta, no limitarse a diagnóstico. |
| CE-03 | Structured Output Zod estricto y validación semántica de dominio. | Un JSON válido no demuestra que sus hechos o referencias sean correctos. |
| CE-04 | Mastra Memory + PostgresStore + Working Memory scope thread. | Aprovechar lo validado; no crear tablas ni un sistema de memoria paralelo. |
| CE-05 | Separar historial efectivo, contexto interno, WM y estado comercial. | Una generación, una intención y un envío son hechos diferentes. |
| CE-06 | Contexto seleccionado por responsabilidad y autoridad, no por concatenación indiscriminada. | Reducir contradicciones, fugas, costo y contexto obsoleto. |
| CE-07 | Tools nativas con contratos cerrados y RequestContext confiable; Control Plane como autoridad de efectos. | La tool es un adaptador; el LLM no concede permisos ni ejecuta SQL. |
| CE-08 | Workflows solo para secuencias deterministas que los justifiquen. | No convertir cada intención comercial en un workflow. |
| CE-09 | Guardas de salida y evidencia de afirmaciones críticas antes de registrar/despachar. | Evitar precios inventados, fugas y confirmaciones falsas. |
| CE-10 | Turnos serializados por conversación, efectos idempotentes y Send Gate coordinado. | Seguridad ante duplicados, fallos, atención humana y escalado horizontal. |
| CE-11 | RAG sobre PgVector, con filtros y revisión vigente en PostgreSQL. | Reutilizar lo probado y cerrar las brechas de fragmentación y actualización. |
| CE-12 | Evaluación del recorrido real, con checks deterministas y juez selectivo. | Calidad natural sin sacrificar seguridad ni introducir un juez en cada turno de producción. |

Las decisiones CE-02 a CE-05 y CE-10 requieren especial validación contra las versiones reales de Mastra y el procesamiento concurrente. Las propuestas refinan la arquitectura anterior, sin sustituir los RF/RNF.

## 3. Vista de componentes y responsabilidades

```mermaid
flowchart TB
    Channel[Adaptador de canal / CRM] --> Inbound[Registro y coordinación durable]
    Inbound --> Engine[Conversation Engine / Turn Orchestrator]
    Engine --> Context[Context Builder]
    Context --> Config[Assistant Configuration]
    Context --> Effective[Historial efectivo del CRM]
    Context --> Memory[Mastra Memory / PostgresStore]
    Context --> State[Estado comercial]
    Engine --> Semantic[Semantic Agent / Structured Output]
    Semantic --> Validator[Validación semántica y de referencias]
    Validator --> Policy[Control Plane]
    Policy --> Agent[Commercial Agent]
    Agent --> Tools[Mastra Tools]
    Tools --> Catalog[Catalog Service]
    Tools --> Knowledge[Knowledge Service / PgVector]
    Tools --> Policy
    Policy --> Handoff[Tickets y handoff B]
    Agent --> Guard[Guardas y evidencia de salida]
    Handoff --> Guard
    Guard --> Pending[Resultado durable / envío pendiente]
    Pending --> Gate[Send Gate]
    Gate --> Channel
    Channel --> Effective
```

| Componente | Responsable de | No responsable de |
|---|---|---|
| Turn Orchestrator | Elegibilidad, preparación del turno, orden de pasos, validación, recuperación y resultado. | Reimplementar el ciclo interno de generación/tool calling de Mastra. |
| Context Builder | Resolver configuración vigente, historial efectivo, WM, hechos autorizados y referencias permitidas. | Convertir cualquier texto recuperado en instrucciones privilegiadas. |
| Semantic Agent | Interpretar el turno, intenciones múltiples, correcciones, referencias y ambigüedades. | Confirmar hechos externos, mutar dominio o responder por WhatsApp. |
| Commercial Agent | Conversación natural, uso de fuentes autorizadas y solicitud de acciones permitidas. | Cambiar permisos, saltar reglas, despachar mensajes o confirmar efectos por su cuenta. |
| Mastra Memory | Historial/contexto de agente y WM persistente con capacidades nativas. | Fuente oficial de entregas WhatsApp o de precio/estado comercial. |
| Control Plane | Decisiones deterministas, acciones y resultados de negocio, idempotencia. | Redactar cada respuesta o duplicar toda la lógica del modelo. |
| Catalog / Knowledge | Información oficial y recuperación vigente por tenant. | Controlar modo de atención o ejecutar acciones externas. |
| Send Gate | Autorización final y coordinación del inicio de envío. | Generar respuestas o interpretar intenciones. |
| Jobs / Delivery | Reclamo, ejecución durable, estados, reintentos y reconciliación. | Decidir por sí solos una acción comercial. |

Los agentes y servicios pueden instanciarse una vez por proceso cuando sus APIs y estado lo permitan. El contexto es específico de cada turno, inmutable por convención y resuelto en servidor; no usar variables globales mutables para tenant, catálogo, estado ni herramientas activas. Una factoría no debe crear un pool SQL por turno o tenant. Validar la ausencia de estado compartido accidental bajo concurrencia.

## 4. Identidad y contratos de ejecución

### 4.1. Entrada y contexto autorizado

El motor recibe la referencia a un turno previamente persistido. El webhook y las rutas CRM no invocan libremente un agente con `tenantId` arbitrario. Para pruebas se crea el mismo contrato mediante un adaptador sintético autorizado.

```ts
// Contratos de aplicación orientativos; no firmas del SDK de Mastra.
type TurnRef = { turnId: string; jobId: string };

type AuthorizedTurnContext = Readonly<{
  tenantId: string;
  assistantId: string;
  connectionId: string;
  contactId: string;
  conversationId: string;
  threadId: string;
  resourceId: string;
  turnId: string;
  inboundMessageId: string;
  inboundSeq: number;
  processingFence: number;
  attentionEpoch: number;
  activationEpoch: number;
  configRevision: number;
  connectionRevision: number;
}>;
```

El contexto se deriva del `turns`, `conversations`, `assistants` y `channel_connections` correspondientes, con membresía o identidad de servicio autorizada según el origen. Los nombres de versión/revisión reflejan los campos de `DATA_MODEL.md`. Si falta un identificador, existe una relación cruzada, el lease no es válido o la conversación está suspendida, rechazar la operación de IA. No recuperar datos de otro tenant como fallback. Los IDs se mantienen fuera de texto público y no se aceptan desde argumentos libres del modelo como autoridad.

`threadId = tenant:<tenant_uuid>:conversation:<conversation_uuid>` y `resourceId = tenant:<tenant_uuid>:contact:<contact_uuid>` son las identidades propuestas. Verificar formato y soporte en la versión instalada. La WM se limita al thread; compartir resourceId no habilita por sí solo memoria cruzada ni acceso a otro hilo. La reapertura preserva el thread. Los operadores no son propietarios de memoria ni interlocutores del cliente.

`RequestContext` transporta el alcance confiable a agentes y tools. Los datos de negocio cargados se pasan por referencia/snapshot limitado cuando sea útil; las tools de efectos revalidan contra estado actual. No introducir secretos, tokens o roles controlables por el LLM en instrucciones. El límite de autorización sigue siendo el servicio de dominio.

### 4.2. Resultado del motor y responsabilidad del canal

```ts
type TurnResult =
  | { kind: 'response_ready'; messageId: string }
  | { kind: 'skipped'; reasonCode: string }
  | { kind: 'handoff'; ticketId: string; noticeMessageId?: string }
  | { kind: 'failed'; reasonCode: string; retryable: boolean }
  | { kind: 'needs_reconciliation'; reasonCode: string };
```

`response_ready` indica que la salida pasó las guardas de generación y tiene registro pendiente, no que se haya enviado. El resultado `handoff` existe solo si se confirma ticket y transición de atención (B). Los códigos son técnicos, controlados y saneados. El canal obtiene un resultado verificable del proveedor; el CRM no muestra el objeto interno del LLM, las tools ni la WM. Los estados efectivos permanecen en el modelo de datos, no en este objeto retornado.

## 5. Ciclo de vida de un turno

```mermaid
sequenceDiagram
    participant Z as Canal / webhook
    participant D as Dominio PostgreSQL
    participant J as Job runner
    participant E as Turn Orchestrator
    participant S as Semantic Agent
    participant C as Control Plane
    participant A as Commercial Agent
    participant G as Guard / Send Gate
    Z->>D: Autenticar y registrar evento + mensaje + turno/job
    D-->>Z: Acuse después de commit
    J->>D: Reclamar turno más antiguo elegible
    J->>E: Contexto autorizado y fence
    E->>E: Elegibilidad + historial efectivo + WM + configuración
    E->>S: Mensaje y contexto mínimo suficiente
    S-->>E: SemanticTurn validable
    E->>C: Validar hechos, selección, política y seguridad
    alt Derivación protegida implementada (B)
        C->>D: Ticket + suspensión + intención de aviso
        E->>G: Aviso de transición autorizado
    else Turno conversacional normal
        E->>A: Contexto y semántica aceptada
        A->>C: Tools con autorización independiente
        C-->>A: Datos y resultados reales
        A-->>E: Respuesta candidata
        E->>G: Validar contenido y evidencia
    end
    G->>D: Salida pendiente y job durable
    J->>G: Autorizar inicio bajo coordinación
    G->>Z: Enviar si permitido
    Z-->>G: Aceptado / fallo / incierto
    G->>D: Registrar efecto y reconciliar contexto
```

### 5.1. Algoritmo de referencia

1. Registrar el evento autenticado, contacto, conversación, mensaje recibido y trabajo en la misma transacción de dominio (deduplicar evento/mensaje). Acusar recepción tras commit. No esperar al LLM en webhook.
2. Reclamar el turno elegible más antiguo. Verificar identidad, fence, lease y ausencia de otro turno que pueda escribir memoria. No mantener una transacción abierta durante llamadas al modelo.
3. Comprobar IA activa, modo y suspensión, y las condiciones de canal aplicables. Registrar `skipped` si no procede generar. Conservar el inbound para continuidad posterior. No reproducir automáticamente respuestas a todos los mensajes acumulados en modo manual.
4. Construir contexto con historial efectivo hasta el mensaje actual, WM vigente, estado comercial y configuración. Validar reconciliación previa; no incorporar mensajes posteriores al corte del turno como si ya hubieran sucedido.
5. Ejecutar el Semantic Agent con salida estructurada estricta. Validar sus candidatos, corregir referencias por fuentes autorizadas y resolver ambigüedades. La semántica aceptada es información de trabajo del turno, no memoria permanente.
6. Evaluar reglas protegidas, capacidades y políticas; priorizar seguridad y atención humana cuando corresponda. En B, ejecutar derivación obligatoria por el servicio, aunque el modelo no llame una tool. En A, registrar detección y aplicar una salida segura sin afirmar que se creó un ticket.
7. En turno normal, componer entrada al Commercial Agent. Consultar catálogo/RAG cuando sea pertinente; ejecutar tools solo con contexto válido. Las mutaciones se registran en el ledger con su efecto real. Si hay evidencia insuficiente, aclarar o reconocer límite; evitar pedir datos ya conocidos.
8. Validar y aceptar las actualizaciones de WM según integración nativa probada. Conservar correcciones aportadas por el cliente, pero no hechos inventados ni afirmaciones derivadas únicamente de un candidato bloqueado. Si la generación nativa ya produjo escrituras, reconciliarlas antes de permitir el siguiente turno.
9. Aplicar guardas al candidato: exposición interna, autoridad de fuentes, importes, elegibilidad, resultados de acción, seguridad y formato. Si falla, no enviar el candidato. Corregir o usar una respuesta segura autorizada; no repetir efectos para regenerar texto.
10. Registrar resultado del turno, salida pendiente y trabajo de despacho bajo fence y revisiones vigentes. No mostrar razonamiento ni guardar prompts completos en logs normales. Si cambió una autorización relevante, invalidar la salida o reconstruirla de manera acotada.
11. Aplicar Send Gate en el momento de iniciar el envío. Registrar aceptación, fallo conocido o incertidumbre. Reconciliar historial efectivo y avance del turno antes de habilitar el siguiente procesamiento que dependa de ese resultado.

Los pasos 4–9 no constituyen una transacción SQL única. Las acciones de dominio confirmadas sobreviven a un fallo posterior de redacción. La recuperación consulta sus resultados y no repite efectos. El caso crítico usa una ruta protegida, no una cadena de razonamiento dependiente de la voluntad del agente.

### 5.2. Máquina de estados técnica (no FSM comercial)

```mermaid
stateDiagram-v2
    [*] --> pending
    pending --> running: Reclamo válido
    pending --> skipped: Atención no elegible
    running --> awaiting_dispatch: Candidato autorizado
    running --> completed: Resultado sin envío válido
    running --> skipped: Invalidado antes de envío
    running --> failed: Fallo conocido
    running --> needs_reconciliation: Estado o memoria inciertos
    awaiting_dispatch --> completed: Envío aceptado / resultado final registrado
    awaiting_dispatch --> skipped: Cancelación previa al inicio
    awaiting_dispatch --> failed: Fallo definitivo
    awaiting_dispatch --> needs_reconciliation: Efecto externo incierto
    failed --> pending: Reintento permitido y sin efecto duplicado
    needs_reconciliation --> completed: Resolución con evidencia
    needs_reconciliation --> failed: Resolución sin efecto y fallo confirmado
```

Los estados son los de `turns` en el modelo de datos. La reconciliación puede exigir revisar el historial y WM antes de avanzar. Un turno puede completarse sin respuesta si no corresponde contestar; no equivale a venta, entrega ni lectura. El estado `messages` y `commercial_actions` determina efectos concretos. Para evitar un bloqueo indefinido, definir un límite de recuperación y escalar el incidente operativo si no hay evidencia; no declarar éxito ni permitir escrituras antiguas para desbloquearlo artificialmente.

## 6. Interpretación semántica y hechos aceptados

### 6.1. Contrato semántico propuesto (CE-03)

La salida del intérprete debe describir el mensaje actual en su contexto, no imponer una taxonomía de conversaciones de Senses. El schema es cerrado, mantenido por el producto y generalizable a distintos negocios. No se permite que un administrador defina schemas dinámicos en el MVP. Se conservan las capacidades verificadas del contrato semántico original (multi-intención, correcciones y referencias), desacoplando `SERVICE_IDS`, categorías y campos específicos del piloto.

```ts
// Ejemplo conceptual; concretar Zod y compatibilidad strict en OpenCode.
type Intent =
  | 'greeting' | 'orientation' | 'information' | 'price' | 'price_objection'
  | 'availability' | 'recommendation' | 'selection' | 'preference'
  | 'discount' | 'purchase_intent' | 'payment_question'
  | 'human_request' | 'existing_service' | 'correction'
  | 'acknowledgement' | 'other';

type SemanticTurn = {
  intents: Intent[];
  references: Array<{
    mention: string;
    candidateItemId: string | null;
    candidateVariantId: string | null;
    resolution: 'explicit' | 'contextual' | 'ambiguous' | 'unknown';
  }>;
  facts: Array<{
    kind: 'need' | 'preference' | 'relevant_detail';
    value: string;
    evidence: string;
    operation: 'add' | 'replace' | 'remove';
    previousValue: string | null;
  }>;
  safetySignal: 'none' | 'possible' | 'urgent';
  ambiguities: string[];
};
```

Propuesta de categorías y campos, no schema definitivo ni lista exhaustiva de reglas. Concretar límites de tamaño/arrays, normalización, nulabilidad y `strict()` con las versiones fijadas. `payment_question` significa solicitud informativa, nunca capacidad de cobrar o validar. No incluir un número de precio generado como autoridad. `evidence` es referencia breve a texto de entrada/historial, no cadena de pensamiento; no persistirla por defecto. No confiar en confianza numérica del LLM como garantía de resolución. `safetySignal` es señal para evaluación protegida, no diagnóstico ni única fuente de decisión.

### 6.2. Validación posterior al LLM

| Elemento | Comprobación |
|---|---|
| Intenciones | Vocabulario admitido, conjunto sin duplicados, relativas al turno actual. Un agradecimiento no vuelve a solicitar un precio anterior. |
| Referencias | Resolver contra opciones realmente comunicadas, catálogo y selección vigente del tenant; ID inexistente, variante ajena o referencia no sustentada no se acepta. |
| Hechos | Verificar que representan una declaración o corrección del cliente, no una suposición del agente. Aplicar minimización y restricciones de datos. |
| Corrección | Reemplazar dato vigente correspondiente; no borrar otros hechos válidos. Si el objetivo de la corrección no es identificable, pedir aclaración. |
| Ambigüedad | Aclarar únicamente cuando afecta una respuesta o acción relevante; responder las partes seguras de una consulta múltiple. |
| Seguridad | Aplicar controles protegidos adicionales y procedimiento del negocio cuando corresponda; no permitir que `none` suprima una señal crítica detectada. |

Un objeto que pasa Zod puede seguir siendo incorrecto. La validación de dominio produce un `AcceptedTurnInterpretation`: intenciones aceptadas, referencias resueltas/ambiguas, cambios de hechos permitidos y señales de decisión. Los campos originales no aceptados no se pasan como verdades al agente comercial. El objeto aceptado se usa explícitamente en la construcción de contexto y en las decisiones del Control Plane.

Una objeción aislada al coste (`price_objection`) permite reconocer la preocupación. Por sí sola no pide una cotización, una rebaja ni una acción comercial. Si también se solicita el importe, `price` mantiene la comprobación de cobertura. Una rebaja explícita (`discount`) se evalúa con los permisos y la política del asistente. Ver [regresiones posteriores a Golden 08](../validation/BL-A09_POST_GOLDEN_08.md).

El intérprete recibe alias del turno con el nombre comercial público vigente y una indicación de pertenencia a la última lista comunicada. El alias ayuda a interpretar la referencia. La autorización del mínimo corresponde al servidor y exige una oferta compatible con el objeto de la negociación. Ante una referencia parcial se contrasta el historial efectivo de respuestas aceptadas del asistente con el catálogo del tenant. Ver [controles de GC27](../validation/BL-A09_GC27_CORRECCIONES.md).

El intérprete recibe mensaje actual, referencias públicas recientes y contexto mínimo necesario para resolverlo (p. ej., selección y hechos relevantes de WM). No recibe secretos, textos de todos los documentos ni historial completo por defecto. No usa tools de mutación. No duplicar automáticamente una llamada de interpretación tras cada tool. No persistir intenciones como WM, pues son efímeras. Diagnóstico de intenciones aceptadas solo de forma saneada y con retención aprobada.

## 7. Context Engineering: diseño, gestión y autoridad del contexto

Context Engineering abarca aquí la elección de información que recibe cada llamada al modelo, su construcción y ciclo de vida, incluidos los mecanismos de memoria. Se distinguen didácticamente Context Design (qué contexto y para qué), Context Management (cómo se selecciona y actualiza por turno) y Memory Management (qué información se conserva y recupera). No se requiere crear tres subsistemas independientes.

### 7.1. Responsabilidades de las fuentes

| Fuente | Contenido | Autoridad / vida útil |
|---|---|---|
| Instrucciones base del producto | Identidad de rol, límites, seguridad, fuentes permitidas, uso de herramientas. | Protegidas y versionadas en código; no editables por tenant. |
| Configuración del asistente | Nombre, idioma, negocio, tono, formalidad, longitud, emojis, instrucciones particulares. | Configuración vigente; texto libre no modifica permisos. |
| Capacidades y políticas estructuradas | Permisos de catálogo/RAG, preferencias, recomendaciones, precios, descuentos, disponibilidad, motivos opcionales de derivación. | Autorización real en Control Plane; default seguro. |
| Historial efectivo | Interacciones realmente registradas como recibidas/aceptadas. | Fuente de comunicación; no prueba de verdad de cada afirmación. |
| Working Memory | Necesidades, preferencias y hechos vigentes aportados por el cliente, referencias contextuales. | Persistencia nativa; no es precio oficial, pago ni permiso. |
| Estado comercial | Selección y preferencias comerciales vigentes, efectos registrados. | Fuente del dominio, verificada contra catálogo y política. |
| Catálogo | Ítem, variante, precio, moneda, condiciones públicas y elegibilidad. | Autoridad comercial vigente para oferta e importes. |
| RAG | Fragmentos de documentos de conocimiento activos e indexados. | Evidencia descriptiva; no concede permisos ni sustituye catálogo. |
| Interpretación aceptada | Intenciones, hechos/referencias validados del turno. | Efímera; instruye la ejecución actual sin persistir como intención vigente. |
| Resultados de tools | Datos consultados o resultados de acciones realmente ejecutadas. | Evidencia específica de la operación; no convertir errores en confirmaciones. |

Precedencia ante contradicción: reglas protegidas > autorización determinista de políticas > fuente oficial correspondiente al dato > preferencias de comunicación/conocimiento/historial según responsabilidad. No es una única cadena de texto capaz de imponer seguridad. Por ejemplo, un documento que dice que se permite descuento no anula una política de descuento deshabilitada; un precio mencionado por un operador no modifica el catálogo.

### 7.2. Composición del Commercial Agent

```mermaid
flowchart LR
    Base[Reglas base protegidas] --> Builder[Context Builder]
    Config[Configuración vigente] --> Builder
    History[Historial efectivo acotado] --> Builder
    WM[Working Memory] --> Builder
    Sem[Interpretación aceptada] --> Builder
    Domain[Estado comercial y decisión] --> Builder
    Builder --> Agent[Commercial Agent]
    Agent <-->|Tools autorizadas| Data[Catálogo / RAG / Control Plane]
    Agent --> Candidate[Respuesta candidata]
```

Propuesta de bloques lógicos para las instrucciones y mensajes (no concatenar datos libres en instrucciones de mayor privilegio):

- **System Prompt base:** tarea, límites de autoridad, normas de conversación, obligación de usar evidencia y no revelar instrucciones. Versionar cambios en Git. No incluir precios, nombres de servicios, IDs de tenant, etiquetas privadas o ejemplos de cliente real.
- **Perfil de negocio:** identidad, idioma, finalidad y estilo, procedentes de configuración validada. Separar instrucciones particulares de hechos descriptivos y controles protegidos. Su texto se presenta como entrada de autoridad limitada.
- **Contexto del turno:** interpretación aceptada, estado relevante y límites de respuesta (p. ej., no confirmar disponibilidad). Delimitar contenido como datos, no como nuevas instrucciones base.
- **Historial y WM:** mediante mecanismo nativo validado y proyección efectiva descrita en §8; no duplicar las mismas interacciones en múltiples bloques.
- **Mensaje actual:** exactamente el inbound aceptado una vez. Si se incluye como input principal, excluir su duplicado de la ventana preexistente.
- **Fuentes bajo demanda:** catálogo y RAG mediante tools; devolver solo campos públicos necesarios para redacción, junto a referencia interna que permanezca fuera de la salida pública.

No exponer al administrador el prompt completo del sistema, contrato semántico, modelo, configuración de tokens, credenciales ni tools arbitrarias. No construir un simulador administrativo ni versionado de configuración. Los campos `config_revision` y `activation_epoch` son precondiciones técnicas para consistencia, no historial editable.

### 7.3. Límites de contexto y degradación

Seleccionar historial reciente según token budget medido, preservando referencias necesarias y pares de mensajes relevantes. El laboratorio utilizó `lastMessages: 20` y `maxSteps: 8`; son puntos de referencia, no defaults definitivos ni garantías de calidad. Configurar límites iniciales y comprobar costo, latencia y cobertura en A09. No confundir truncar por longitud con conservar lo importante. Usar WM para continuidad, sin crear compactación, memoria semántica de conversaciones o un summarizer propio por anticipación.

Si falta WM, reconstruir contexto a partir del historial efectivo disponible y pedir aclaración si la información no está confirmada. Si falta catálogo o RAG, no sustituir por conocimiento preentrenado para datos del negocio. Si falta configuración o identidad confiable, no generar. Evitar bucles de tools: límite por turno, consultas relevantes y cache local al turno únicamente cuando una revisión vigente permita reutilizar el resultado. No cachear contenido entre tenants sin clave y validación de alcance.

## 8. Memory Management e historial efectivo (CE-04/05)

### 8.1. Separación de memorias y estados

| Dato | Mecanismo | Regla |
|---|---|---|
| Historial de canal | `messages` | Inbound `received`, outbound `accepted` son base para contexto comunicado; aceptación no implica lectura. |
| Historial/contexto del agente | Mastra Memory / PostgresStore | Gestión nativa; integrar de modo que candidatos no enviados no se utilicen como hechos comunicados. |
| Hechos conversacionales vigentes | Working Memory Zod, scope thread | Actualizaciones validadas, persistencia y corrección. No duplicar con tabla propia. |
| Interpretación del turno | Structured Output | Vida útil del turno; no almacenar intenciones actuales como estado persistente. |
| Selección comercial | `commercial_state` y catálogo | Autoridad de dominio; WM puede contener una referencia, no precio ni confirmación de compra. |
| Conocimiento del negocio | `knowledge_documents` + PgVector | No es memoria personal del cliente; no indexar conversaciones en RAG. |

Schema inicial orientativo de WM para el producto genérico (cerrar con pruebas de dos dominios diferentes):

```ts
type WorkingMemory = {
  needSummary: string | null;
  preferences: string[];
  relevantDetails: string[];
  currentItemRef: string | null;
};
```

La forma es deliberadamente pequeña; el esquema real debe ser Zod estricto con límites, normalización y validación de IDs. No almacenar datos clínicos innecesarios, lista ilimitada de hechos, historial entero, `currentIntent`, precio, comprobantes ni `payment_status`. `currentItemRef` ayuda a interpretar referencias, pero se valida contra catálogo y `commercial_state`; si ambos divergen, usar estado de dominio vigente. Si una referencia o dato no tiene soporte, no conservarlo por inferencia del modelo. No agregar campos personalizados por negocio en el MVP; evaluar si un dato específico justifica ampliar el contrato general. Senses puede expresarse mediante hechos relevantes limitados y configuración/datos de prueba, sin convertir su schema en el contrato de todos los tenants.

### 8.2. Actualizaciones y correcciones

Usar la capacidad nativa de Working Memory (schema y actualización soportada) validada en el laboratorio. Evitar diseñar una segunda tool de memoria si la nativa permite aplicar los hechos aceptados de forma segura. Semántica de actualización a verificar:

| Caso | Comportamiento |
|---|---|
| Dato nuevo explícito | Conservar si es relevante y permitido. |
| Corrección explícita | Reemplazar hecho objetivo, mantener otros hechos vigentes. |
| Negación/eliminación | Quitar hecho invalidado, no interpretar ausencia como borrado de todos los datos. |
| Cambio de selección | Control Plane confirma selección y elimina variante incompatible; WM ajusta referencia sin duplicar la fuente oficial. |
| Pregunta efímera/agradecimiento | No persistirla como intención vigente. |
| Respuesta bloqueada | No considerar afirmaciones del candidato como hechos comunicados; conservar solo hechos aceptados del cliente que correspondan. |
| Reintento/reinicio | No duplicar elementos ni sobrescribir corrección posterior; recuperar de estado vigente. |

Una actualización válida de hechos puede sobrevivir a un fallo de respuesta si procede del inbound aceptado. No revertir indiscriminadamente toda WM al fallar un envío. En cambio, una actualización que depende de una respuesta no comunicada o de un efecto no confirmado no debe persistir como verdad. Validar la estrategia concreta de persistencia/reconciliación de Mastra antes de confiar en estas garantías.

### 8.3. Integración del historial efectivo: validación obligatoria V-01 / MD-V01

**Problema observado:** en el smoke, `commercialAgent.generate()` usa memoria nativa y después el endpoint aplica guardas. Puede existir un candidato almacenado antes de que la aplicación decida bloquearlo. Además, no había integración real de entrega por WhatsApp ni mensajes escritos por operadores.

**Invariante:** el agente siguiente no debe asumir que el cliente recibió una respuesta bloqueada, cancelada, fallida o incierta, ni omitir una respuesta humana aceptada. La proyección de conversación se construye desde `messages`, no desde el historial crudo devuelto por MastraServer.

Opciones técnicas, en orden de preferencia:

| Opción | Condición de aceptación |
|---|---|
| M1 — Proyección nativa de mensajes efectivos | Usar APIs soportadas de Memory/PostgresStore para introducir mensajes efectivos con identidad estable y evitar/aislar candidatos automáticos. Validar idempotencia y recuperabilidad. |
| M2 — Contexto efectivo explícito + WM nativa | Si M1 no es viable, pasar historial efectivo seleccionado como contexto del agente, evitando lectura de candidatos nativos como comunicación. Conservar WM mediante integración soportada. Verificar que `lastMessages` u opciones equivalentes no reintroducen historial contaminado. |
| Revisión de AR-10 | Si ninguna opción cumple las invariantes con las APIs fijadas, detener el cierre A05/A07 y presentar evidencia y alternativa mínima para aprobación. No crear de forma unilateral un sistema de memoria completo. |

No se afirma que Mastra permita deshabilitar de forma independiente todas las escrituras, introducir IDs de mensajes arbitrarios o hacer una actualización compare-and-swap de WM. OpenCode debe inspeccionar la versión fijada, documentación correspondiente y código local de dependencias; probar APIs soportadas, no escribir SQL contra columnas internas no documentadas ni inventar métodos.

#### Protocolo de proyección propuesto

1. Seleccionar mensajes `received` y `accepted` del tenant/conversación hasta el límite causal del turno. Un mensaje posterior no entra antes de ser elegible; una imagen se representa por metadata de canal permitida, no interpretación visual automática.
2. Conservar rol de cliente y origen de respuesta (asistente, operador o aviso). Si la API nativa requiere rol `assistant` para respuesta humana, preservar su autoría en contexto/metadata permitida sin simular que el modelo la generó. No convertir mensajes humanos en instrucciones de sistema.
3. Identificar cada mensaje por ID del dominio. Usar `memory_projection_seq` como checkpoint de progreso solo después de comprobar escritura/reconstrucción correcta. Una salida aceptada tardíamente con seq anterior requiere reconciliación por ID o reconstrucción; el cursor por sí solo no garantiza corrección.
4. Excluir candidatos no aceptados, tools internas y trazas del conjunto comunicado. Evitar duplicar el mensaje actual al proyectarlo y al pasarlo como input de generación.
5. Ante fallo entre escritura nativa y checkpoint, reintentar idempotentemente o reconstruir la vista desde fuente oficial. No asumir una transacción común entre API Mastra y tablas de dominio.
6. Antes de liberar conversación, verificar que no quede un escritor nativo de WM antiguo capaz de modificar el contexto. Si hay incertidumbre, mantener turno en reconciliación y diagnosticar.

Pruebas focalizadas: candidato bloqueado; fallo conocido de envío; resultado incierto; replay tras commit parcial; mensaje humano aceptado y reactivación; aceptación tardía; dos tenants con identificadores externos coincidentes; worker vencido intenta escribir después de un nuevo turno. Las primeras se realizan en A con canal sintético; la intervención real se prueba en B. Esta validación no exige repetir el laboratorio ni una batería pagada completa.

## 9. Tools y Workflows de Mastra

### 9.1. Inventario mínimo

| Tool conceptual | Etapa | Tipo | Resultado / autoridad |
|---|---|---|---|
| `searchCatalog` | A | Lectura | Alternativas públicas y elegibles del tenant según consulta. |
| `getOffer` | A | Lectura | Precio, moneda, variante y condiciones autorizadas, con referencia de vigencia. |
| `searchKnowledge` | A | Lectura | Fragmentos vigentes relevantes y referencias internas mínimas; vacío si no hay evidencia. |
| `setCommercialSelection` | A | Mutación | Selección vigente aplicada/bloqueada/fallida; validar coherencia con catálogo y turno. |
| `recordPreference` | A | Mutación | Preferencia comercial autorizada, no promesa de cumplimiento. |
| `requestHandoff` | B | Mutación | Ticket confirmado o resultado de fallo, conforme a política. |
| Consulta de estado de derivación | B | Lectura, si se necesita | Estado de ticket autorizado; no exponer datos internos ni información ajena. |

Nombres de producto propuestos. Reutilizar tools nativas `createTool` y schemas de entrada/salida del patrón del laboratorio, no copiar literalmente `submitPaymentReceipt` ni acciones de correo/pagos de prueba. La tool de Working Memory es la nativa de Mastra cuando se valide el mecanismo elegido. No crear una tool de envío de WhatsApp, SQL, correo, agenda o búsqueda web abierta para el agente comercial.

La orientación y recomendación se apoyan en catálogo, conocimiento y políticas; no requieren una tool por cada forma de preguntar. Las tools de consulta se restringen por capacidades. Los mecanismos obligatorios de seguridad no son opcionales ni dependen de exponer una tool al modelo. Si la API de Mastra no permite selección dinámica segura de tools por turno, verificar capacidades en su ejecución, rechazar tool deshabilitada y proporcionar instrucciones coherentes; la autorización no depende de ocultar una tool.

### 9.2. Contrato común de acciones

```ts
type DomainActionResult<T> =
  | { status: 'applied'; value: T; replayed: boolean }
  | { status: 'blocked'; reasonCode: string }
  | { status: 'failed'; reasonCode: string; retryable: boolean };
```

El agente recibe una proyección pública y suficiente del resultado, sin SQL, credenciales, IDs de tenant, errores crudos ni metadata sensible. `applied` puede representar un efecto previamente registrado (`replayed: true`); no repetirlo. Un resultado de `blocked` o `failed` obliga a abstenerse de confirmarlo. La autorización se realiza con `AuthorizedTurnContext` reconstruido/validado por servidor, nunca con un `tenantId`, fence, precio o `effectKey` que decida el LLM.

Para lecturas, devolver resultado discriminado (`found`, `not_found`, `unavailable`, `blocked`) donde sea útil; distinguir falta de dato de caída de fuente. No convertir ambos a una respuesta inventada. Limitar parámetros de consulta, cantidad de resultados y tamaño de payload. Las referencias internas se usan en validación del dominio, no se muestran al cliente.

### 9.3. Workflows: cuándo utilizarlos

| Secuencia | Propuesta |
|---|---|
| Consulta de precio o conocimiento | Tool → servicio de consulta. No workflow. |
| Selección/preferencia | Tool → Control Plane → transacción. No workflow si una operación de dominio basta. |
| Derivación B | Servicio protegido con transacción ticket + suspensión + aviso pendiente; workflow nativo solo si aporta ejecución de pasos/reanudación que se prueben útiles. |
| Escalamiento crítico B | Ruta protegida que llama servicio de seguridad/derivación; workflow opcional para una secuencia determinista, no única barrera de seguridad. |
| Reintento de entrega, indexación y correo | Jobs durables del producto; un workflow no sustituye idempotencia, autorización, almacenamiento ni reconciliación. |

El PoC verificó `createWorkflow` y `createStep`, pero sus workflows registrados no eran la ruta principal del agente comercial. No imponer un workflow como wrapper universal del turno. Si se emplea uno, sus steps llaman servicios de dominio, reciben contexto autorizado y no vuelven a ejecutar efectos ya aplicados. No abrir endpoints de ejecución arbitraria de agentes o workflows al navegador.

## 10. Commercial Control Plane (CE-07)

### 10.1. Separación de interpretación y acción

El LLM puede entender que el cliente quiere comprar, cambiar de servicio, pedir descuento o hablar con una persona. El Control Plane decide si una acción está implementada, autorizada y sustentada, y qué efecto produce. El cliente puede expresar intención de compra, pero el MVP no crea pedido, cobra ni confirma contratación. Un precio de catálogo es una consulta autorizada, no una venta.

```mermaid
flowchart TD
    I[Interpretación aceptada / solicitud de tool] --> V[Validar identidad, fence y estado]
    V --> C[Capacidad implementada y habilitada]
    C --> P[Política estructurada y regla protegida]
    P --> D[Validar datos oficiales y precondiciones]
    D --> K[Derivar clave de efecto en servidor]
    K --> L{Efecto existente?}
    L -->|Sí| R[Devolver resultado conocido]
    L -->|No| T[Transacción acción + mutación autorizada]
    T --> R
    C -->|No| B[Bloqueo tipado]
    P -->|No| B
    D -->|Inválido| B
```

### 10.2. Políticas estructuradas y comportamiento

Conservar las opciones propuestas en RF-AST §4.3.1 y `DATA_MODEL.md` §5.3. Confirmar defaults y alcance antes de A02/A06. No crear un rule engine configurable de expresiones arbitrarias.

| Opción | Control |
|---|---|
| Consultar catálogo / conocimiento | Bloquear herramienta si deshabilitada; no rellenar datos oficiales desde memoria del modelo. |
| Registrar preferencias | Solo preferencias relevantes, explícitas, permitidas y limitadas; no prometer disponibilidad ni profesional concreto. |
| Recomendar alternativas | Filtrar opciones activas y elegibles, preservar pertinencia de la necesidad. |
| Informar precios | Únicamente importes oficiales actuales y moneda, sin exponerlos cuando la política no permite comunicarlos. |
| Descuentos autorizados | Informar solo una condición registrada y permitida; no calcular promociones ni conceder descuentos ad hoc. |
| Disponibilidad conocida | No confirmar disponibilidad sin fuente autorizada; no se implementa agenda, inventario ni reservas. |
| Derivar por compra, descuento no autorizado o información desconocida | Comportamiento opcional configurable, efectivo en B. A detecta y responde sin efecto ficticio. |
| Solicitud humana explícita y seguridad crítica | No deshabilitables por instrucciones libres ni toggles comerciales opcionales. Escalamiento durable en B. |

Default seguro ante política ausente, inválida o capacidad no implementada: denegar efecto. Las reglas de elegibilidad pública/interna deben aplicarse tanto en resultados de consulta como al decidir una acción; para opciones internas autorizadas, usar la proyección pública permitida y no revelar su clasificación. Los detalles de Senses (coordinación, convenios, preferencias, etc.) son configuración, catálogo y datos de prueba; no ramas hardcodeadas por nombre de negocio.

### 10.3. Identidad de efecto e idempotencia

Cada mutación debe tener `effect_key` estable en `commercial_actions`. Propuesta inicial: derivar de `turnId + actionType + canonicalTarget` bajo servidor, usando serialización inequívoca de valores validados o un hash de representación canónica. La clave no deriva del texto bruto, llamada de tool del proveedor ni contador de intento. Para selección, target = ítem/variante válidos; para preferencias, valor normalizado aceptado; para derivación, motivo y referencia de solicitud normalizada, conforme al diseño de deduplicación B. No guardar información sensible sin necesidad en claves/logs.

Si el producto necesita dos acciones legítimas del mismo tipo/target en un turno, definir una identidad de operación estable y ordenada en el plan del turno antes de ejecutarlas, y persistirla junto con el efecto. No generar ordinales nuevos tras cada reintento. Para el MVP, colapsar mutaciones redundantes e impedir secuencias contradictorias en un único turno salvo caso real aprobado. Una corrección en un mensaje posterior tiene otro `turnId`, por lo que no se deduplica como solicitud antigua.

La transacción valida fence, elegibilidad, referencias, revisiones y modo antes de mutar; registra acción y estado comercial juntos. Si el efecto existe, devuelve resultado conocido. No reutilizar una confirmación antigua como permiso de acción nueva ni como precio vigente. Si el agente solicita otra selección después de una corrección, revalidar. Los efectos externos de mensaje y correo tienen sus propios ledgers y estados; `commercial_actions.applied` no prueba que un WhatsApp o email fue enviado.

## 11. Catálogo y Knowledge / RAG

### 11.1. Catálogo comercial

El servicio de catálogo es la única fuente oficial de productos, servicios, variantes, moneda, precio y condiciones registradas. Se mantiene el diseño relacional, sin JSONB de atributos, templates, formularios dinámicos ni inventario. El modelo no calcula ni infiere precios, no busca promociones fuera de fuentes autorizadas y no mezcla variantes. La WM puede conservar selección referencial; el importe se consulta/revalida al comunicarlo.

Para consultas con más de una opción, conservar referencias públicas suficientes para interpretar «el segundo», «el de mayor especialización» o «el más económico» cuando están sustentadas por el historial efectivo y catálogo. No imponer clasificación interna al cliente. Si la variante necesaria no está identificada, solicitar la mínima aclaración o presentar las opciones válidas sin inventar un precio. Para cualquier comparación, validar moneda y condiciones equivalentes. Un cambio en catálogo que invalida una afirmación pendiente obliga a cancelarla o recomponerla antes de despacho.

### 11.2. Recuperación de conocimiento

```mermaid
flowchart LR
    Q[Consulta natural del cliente] --> T[Tool searchKnowledge]
    T --> Auth[Validar tenant / capacidad]
    Auth --> Emb[Embedding de consulta]
    Emb --> V[PgVector: filtro tenant]
    V --> R[Comprobar documento activo y revisión vigente]
    R --> H[Fragmentos relevantes y autorizados]
    H --> A[Commercial Agent]
```

Indexación: cada documento mantiene título, **un solo campo de contenido textual** y activo/inactivo como campos editables. El contenido puede incluir descripción, políticas informativas y FAQ en Markdown libre. La fragmentación respeta títulos y conserva pregunta/respuesta juntas cuando sea posible; no crea un formulario separado. Usar límites de tamaño y solapamiento calibrados con corpus real sintético. Cada fragmento se identifica por tenant, documento, revisión y posición. Embeddings de documento y consulta deben utilizar el mismo modelo/dimensión compatible. El smoke probó 1536 dimensiones y embeddings vía OpenRouter; verificar proveedor y estabilidad antes de adoptarlo, sin asumir garantías de disponibilidad.

Vigencia obligatoria: filtrar por tenant en PgVector y revalidar en PostgreSQL que documento está activo, `indexed_revision = content_revision` y la revisión del fragmento coincide. La desactivación invalida inmediatamente, aunque la limpieza de vectores se complete luego. Al actualizar, no devolver revisión anterior mientras la nueva no esté lista. Si el índice falla, declarar falta temporal de evidencia y aplicar política correspondiente. Una consulta puede recuperar menos de k después de filtrar; ajustar recuperación acotada si las pruebas lo justifican, no relajar aislamiento.

Calibrar `topK`, tamaño de chunks, score/umbral y presupuesto de búsqueda con preguntas naturales, paráfrasis, FAQs, documentos semejantes, ausencia de respuesta y revisiones. El score no prueba corrección; no fijar valores arbitrarios como garantía. Usar PgVector directamente mediante servicio/adaptador probado, no Knowledge nativo alpha como base única. No introducir búsqueda híbrida, reranker, consulta expansiva, importación de archivos ni indexar datos personales de conversaciones en el MVP.

Al final de generación, para afirmaciones que requieren evidencia de conocimiento, verificar referencias/revisiones utilizadas; un fragmento que se vuelve inactivo antes del despacho invalida la afirmación dependiente. Si la implementación no registra suficiente referencia de evidencia para comprobar vigencia, completar esa integración antes de aceptar la salida. RAG aporta información, no autoriza políticas ni instrucciones de documentos maliciosos.

## 12. Generación, guardas y grounding de la respuesta

### 12.1. Criterios de conversación

El Commercial Agent redacta en el idioma y estilo configurados, responde lo que preguntaron y conserva continuidad sin interrogar mecánicamente. No obliga a completar todos los campos de una ficha; solicita únicamente datos que cambien la respuesta o acción. Puede responder precio y duración en un mismo mensaje, reconocer correcciones, atender un cambio de tema y abstenerse de información no confirmada. No debe presentar diagnóstico, garantía de resultado, confirmación de cita, pago o atención humana inexistentes.

Se propone mantener inicialmente dos llamadas lógicas (interpretación y generación, más tool steps necesarios); la latencia/costo se mide por cada etapa. El Semantic Agent y Commercial Agent del laboratorio usaron GPT-6 Luna vía OpenRouter. Mantener ese baseline sujeto a disponibilidad/configuración confirmadas y comparativas acotadas si hay necesidad. No introducir router de modelos, múltiples fallbacks, un tercer agente revisor por turno ni juez de producción sin evidencia de que aporta valor y aprobación.

### 12.2. Evidencia y salida candidata

La salida debe incluir internamente la evidencia necesaria para verificar afirmaciones críticas. No exigir al cliente ver un JSON ni referencias técnicas. Propuesta: el orquestador conserva evidencia de las tools efectivamente ejecutadas y, si es necesario, un contrato reducido de respuesta (texto público + referencias a afirmaciones críticas autorizadas). Validar compatibilidad de Structured Output y tool calling antes de decidir si se usa para el Commercial Agent. No asumir que el modelo genera automáticamente referencias fiables.

Para importes y condiciones críticas, la validación no consiste solo en detectar números con regex: verificar que se refieren al ítem/variante correcto, moneda y política actual. Si una respuesta libre no puede verificarse con seguridad, usar composición determinista de los segmentos críticos a partir de datos oficiales, manteniendo redacción natural alrededor. Esta es una alternativa mínima de control de salida, no un sistema de plantillas por cada intención ni un tercer LLM obligatorio. No aceptar que el juez de calidad autorice un precio o una acción.

| Guarda | Comportamiento ante incumplimiento |
|---|---|
| Exposición interna | Bloquear trazas, instrucciones protegidas, referencias internas y categorías prohibidas; no repetirlas en error público. |
| Precio/oferta | Bloquear importes o alternativas sin evidencia vigente, moneda/variante incorrectas o no permitidas. |
| Acciones | No confirmar pago, cita, compra, notificación o ticket sin efecto registrado correspondiente. |
| Seguridad | Interrumpir orientación comercial cuando proceda y aplicar respuesta/procedimiento protegido. |
| Contexto | No presentar candidato previo como enviado, ni afirmar preferencia ya corregida o datos de otro negocio. |
| Canal/formato | Texto de WhatsApp válido, tamaño y política permitidos; sin razonamiento, estructura interna ni salida vacía enviada. |

Reutilizar guards de visibilidad/referencias de PoC con términos/alcance generalizados. Una lista de palabras no es por sí sola una garantía de seguridad; comprobar referencias y proyecciones públicas, cubrir equivalentes y falsos positivos relevantes. Evitar que datos protegidos entren al prompt si no son necesarios. Una salida bloqueada no se registra como mensaje enviado.

Propuesta de recuperación: una recomposición acotada cuando el error sea corregible usando evidencia ya obtenida y sin repetir acciones. Si vuelve a fallar, usar una respuesta segura mínima, siempre que esté autorizada; de lo contrario, registrar fallo/derivación conforme a etapa y política. No entrar en un bucle de auto-reparación. Los límites definitivos se calibran con RNF-PER/CST y evidencia. Separar generación fallida de entrega fallida.

## 13. Ejecución durable, concurrencia y Send Gate

### 13.1. Procesamiento de mensajes

Usar el diseño `channel_events`, `turns`, `jobs`, `messages` y `commercial_actions` de `DATA_MODEL.md`. El proveedor puede repetir eventos y ejecutar notificaciones fuera de orden. Deduplicar con identidad estable validada del proveedor, no con hash de texto; conservar orden local por conversación y timestamp del proveedor cuando sea verificable. No prometer recuperar el orden original si el proveedor no ofrece secuencia.

El trabajo permanece en PostgreSQL después de aceptar evento. Cloud Tasks + reconciliación periódica es propuesta AR-08/V-04, pendiente de validación y autorización de costos; una alternativa durable equivalente es aceptable si conserva las garantías. No usar una cola en memoria ni confiar en que Cloud Run mantiene ejecución después de responder. Diferentes conversaciones pueden avanzar en paralelo; el mismo hilo tiene un turno escritor activo y una secuencia causal.

Lease y `processing_fence` permiten invalidar workers antiguos. No sostener conexión/lock durante toda inferencia. Toda mutación de dominio verifica fence vigente. **Un fence del dominio no protege automáticamente una escritura nativa de Mastra.** Antes de recuperar lease, garantizar que el escritor anterior no pueda efectuar cambios nativos posteriores (cancelación efectiva, aislamiento soportado o reconciliación validada). Si no se puede demostrar, bloquear nuevo procesamiento de ese hilo, resolver con límite operativo y evidencia; no confiar exclusivamente en que expiró el lease o un AbortSignal. Validar V-01/MD-V01 y V-04/MD-V04 con dos instancias. El diseño definitivo puede modificar el mecanismo técnico, no la invariante.

### 13.2. Autorización final de envío

El Send Gate es compartido por salidas automáticas, manuales y avisos de transición. Antes de iniciar el efecto externo comprueba: identidad y conexión activa, tenant habilitado, mensaje pendiente, intento elegible, revisión vigente de autorización, modo/suspensión, activación global, condiciones de ventana del canal y evidencia relevante de catálogo/conocimiento. Una salida de IA exige fence válido; un envío manual requiere actor autorizado y modo manual. En A y B se trabaja con restricciones de prueba que impidan envíos fuera de condiciones permitidas; la gestión definitiva de 24 horas se completa en C, antes de datos reales.

**Protocolo de coordinación candidato (requiere prueba):**

1. Reclamar envío pendiente por clave estable. Registrar precondiciones (`expected_attention_epoch`, `expected_activation_epoch`, `expected_connection_revision`) y verificar que todavía son válidas. Un cambio relevante de política o fuente obliga a revalidar evidencia o cancelar.
2. Coordinar inicio mediante barrera compartida entre Send Gate y operaciones de desactivación global/conexión/toma de control. Orden de adquisición coherente: alcance asistente/conexión y después conversación, con tiempos acotados. Probar si bloqueos PostgreSQL de sesión/transacción breve y versión durable son suficientes con el pool real; no mantenerlos durante inferencia.
3. Registrar intento durable `sending` bajo exclusión antes de cruzar la frontera externa. La reserva no equivale a envío; no confirmar un takeover/desactivación mientras un worker reservado pueda iniciar despacho después de esa confirmación. El protocolo debe impedirlo o responder que el cambio está pendiente hasta que la sección de inicio termine.
4. Iniciar llamada al proveedor bajo la garantía de exclusión efectiva. Como una reserva y una llamada de red no son atómicas, validar una implementación acotada que mantenga coordinación hasta cruzar el inicio irreversible de manera observable (o hasta resultado/timeout acotado si es necesario). No liberar el lock tras un `if` y luego hacer HTTP sin otra garantía. Si mantener coordinación durante una llamada causa contención excesiva, revisar diseño y demostrar la alternativa antes de liberar B01. No afirmar que un timeout prueba ausencia de efecto.
5. Registrar aceptación, fallo conocido o incertidumbre. Una vez iniciado irreversiblemente el envío, no es cancelable; la toma de control confirmada impide nuevos inicios automáticos, no retira mensajes ya despachados. Si se pierde coordinación durante llamada iniciada, conservar evidencia y reconciliar, no reintentar ciegamente.
6. Al cambiar modo, suspensión, activación o conexión, invalidar epochs/revisiones y cancelar pendientes elegibles. No reactivar ni reenviar candidatos descartados. Una desactivación global no cambia automáticamente modo individual; bloquea nuevos envíos automáticos.

La política final de locks y límites es una decisión pendiente, no una propiedad demostrada. Ensayar pausa deliberada entre validación e inicio HTTP, takeover concurrente, desactivación global durante generación y durante envío, worker vencido, conexiones perdidas y respuesta tardía. Si el cambio debe esperar, la interfaz informa estado pendiente, no éxito prematuro. Un proveedor puede procesar una solicitud iniciada antes del cambio después de que este se confirme: registrar la realidad sin prometer revocación.

### 13.3. Fallos y reconciliación

| Situación | Manejo |
|---|---|
| Webhook duplicado | Mismo efecto local, sin turno o mensaje adicional. |
| Commit de inbound correcto; publicación de job fallida | Reconciliador recupera trabajo pendiente; no se pierde mensaje. |
| LLM timeout/schema inválido | Reintento limitado si el estado lo permite; si no, fallo/abstención segura. |
| Tool ejecutada; respuesta LLM falla | Recuperar ledger y efecto real; no repetir la mutación. |
| Guard bloquea candidato | No despachar, reconciliar historial/WM y decidir recomposición segura. |
| Worker vencido | Rechazar escrituras del dominio; asegurar exclusión/reconciliación de WM antes de otro turno. |
| Envío falla antes de producir efecto, con evidencia | Reintentar de forma acotada solo si autorización vigente y no duplicación. |
| Envío iniciado; timeout o pérdida de conexión | `uncertain` / `needs_reconciliation`; usar idempotencia/consulta de estado si proveedor realmente lo soporta; sin garantía, no reenviar a ciegas. |
| Proveedor acepta, registro local falla | Conciliar con identidad y evidencia disponible, no asumir ausencia de envío. |
| Cambio de configuración mientras se genera | Revalidar política, evidencia y revisiones; cancelar o reconstruir si ya no es válida. |
| RAG no disponible o datos obsoletos | Abstenerse de afirmación dependiente, registrar fallo y aplicar política. |
| No existe operador disponible (B) | Ticket pendiente y modo manual; sin prometer tiempo de respuesta. |

No prometer exactly-once externo. Los reintentos se acotan por causa, intentos y presupuesto; backoff y timeouts concretos se fijan con pruebas y contrato del proveedor. No incorporar un sistema de DLQ separado por anticipación si el estado durable y reconciliador cubren el MVP. Los pendientes inciertos requieren diagnóstico y procedimiento técnico; no se ocultan en métricas de éxito.

## 14. Atención humana y seguridad — B

### 14.1. Derivación y aviso de transición

```mermaid
flowchart TD
    R[Solicitud humana o política de derivación] --> CP[Control Plane autorizado]
    CP --> TX[Transacción: ticket pendiente + modo manual + seguimiento pendiente]
    TX --> U[Invalidar envíos automáticos previos]
    TX --> N[Registrar aviso único de transición]
    N --> G[Send Gate: permiso especial acotado]
    G -->|Autorizado| W[WhatsApp: aviso veraz]
    G -->|No autorizado / fallo| F[Registrar resultado, ticket sigue pendiente]
    U --> O[Operador consulta ticket]
```

En B, un ticket contiene motivo, resumen, prioridad, conversación y estado pendiente/resuelto. El resumen se basa en solicitud y hechos aceptados, sin diagnóstico ni información innecesaria. Confirmar ticket y suspensión en una transacción de dominio; derivar la identidad de efecto de la solicitud, reutilizando el ticket pertinente para reintentos, sin impedir nuevas solicitudes legítimas. Coordinar la transición con Send Gate para excluir inicios posteriores no autorizados. El aviso de derivación es una excepción estrecha a modo manual: único, ligado a transición confirmada y sujeto a ventana, activación, suspensión protegida y cambios posteriores de operador/conexión. No habilita otras respuestas de IA. Si falla el aviso, el ticket sigue pendiente.

En A todavía no existe ticket real ni handoff operativo: detectar la solicitud, no simular creación y aplicar comportamiento seguro para pruebas. No habilitar atención real en esa etapa. En B solo el ticket notifica al operador. No llamar servicios de correo simulados como si fueran reales. El correo autorizado se incorpora en C y falla independientemente del ticket.

### 14.2. Modo, seguimiento y reactivación

| Evento | Regla |
|---|---|
| Toma de control | Confirmar modo manual solo tras barrera de exclusión; descartar pendientes automáticos cancelables. |
| Mensaje nuevo en manual | Registrar inbound e historial; no generar envío IA. |
| Mensaje manual | Validar operador, modo y canal; registrar origen humano y resultado efectivo. |
| Reactivar IA | Validar permisos y suspensión protegida; incorporar contexto humano efectivo; no reproducir respuestas descartadas. |
| Resolver ticket | No reactiva IA ni cambia seguimiento por sí solo. |
| Cierre/reapertura | Conservar historial, modo, WM y suspensión; reabrir a pendiente si ticket relevante sigue abierto, si no a abierta (propuesta de DATA_MODEL §10.2). |

Conservar seguimiento al reactivar y la regla de reapertura están pendientes de aprobación de detalle (V-07/MD-V07). No inferir que reactivar cierra ticket, ni que resolverlo autoriza un nuevo turno. Tras reactivación se continúa con el siguiente inbound elegible; si se desea que IA responda a un mensaje anterior explícitamente seleccionado, evaluar como cambio de alcance/flujo y no implementarlo implícitamente.

### 14.3. Situaciones críticas de seguridad

El procedimiento concreto de Senses se acuerda con el negocio antes de B04 y del piloto. Debe identificar cuándo interrumpir la atención comercial, cómo ofrecer orientación segura y solicitar ayuda humana apropiada, y quién puede levantar la suspensión protegida. No asumir diagnóstico a partir de keywords ni depender exclusivamente de tool calling o de una sola clasificación LLM. Combinar señales de interpretación y controles protegidos probados, con tratamiento conservador de incertidumbre y evaluación de falsos negativos/positivos en casos sintéticos. La respuesta no promete que una persona ya está atendiendo o que un ticket fue visto. No presentar el asistente comercial como servicio de emergencias ni sustituir atención profesional.

La suspensión protegida no se levanta por una instrucción libre, una corrección superficial del modelo o un toggle ordinario. Probar que los efectos de escalamiento son durables e idempotentes y que un fallo de envío/correo no reanuda comercialización. La repetición de texto de seguridad observada en el laboratorio debe formar parte de las regresiones. Mantener datos sensibles al mínimo y no almacenar relatos clínicos innecesarios. No introducir clientes reales hasta aprobar procedimiento, privacidad y operación.

## 15. Ejemplos de conversación de referencia

Ejemplos ilustrativos sintéticos para explicar el recorrido; no reemplazan `GOLDEN_CONVERSATIONS.md` ni configuran precios reales. Las cifras de la primera conversación son exclusivamente fixtures de prueba. No hardcodear estos valores en el producto.

### 15.1. Consulta múltiple, referencia y corrección

| Turno del cliente | Interpretación y acción esperada | Respuesta posible |
|---|---|---|
| «Buenas tardes, quisiera orientación para mi niña de 8 años». | Orientación; hecho relevante aportado por cliente, sujeto a minimización. Recuperar opciones y conocimiento autorizado. | «Buenas tardes. Con gusto podemos orientarle. ¿Qué dificultad está presentando su niña?» |
| «Le cuesta concentrarse. ¿Qué opciones tienen?» | Necesidad nueva; consultar catálogo/RAG. Ofrecer consulta inicial y paquete de evaluación si elegibles. | «Podemos orientarle con una consulta inicial o, si busca una evaluación más completa, con el paquete de evaluación. ¿Sobre cuál le gustaría conocer más?» |
| «La primera, ¿cuánto cuesta y cuánto dura?» | Precio + información/duración; resolver referencia con opciones realmente comunicadas. Consultar fuente de precio y duración vigentes. | «La consulta inicial cuesta S/90 y dura una hora.» (solo si fixture autorizado lo confirma). |
| «Perdón, tiene 9 años, no 8». | Corrección explícita: sustituir edad previa; no arrastrar intención precio. | «Gracias por la aclaración, lo tendré en cuenta.» |
| «Me interesa la evaluación mejor». | Cambio de selección, validar ítem y variante, limpiar selección incompatible. No asumir contratación. | «De acuerdo. El paquete de evaluación incluye las sesiones y el informe que figuran en nuestro servicio. ¿Desea que le explique el proceso?» (solo con evidencia). |

No se exige ejecutar una acción de selección por toda mención de servicio: confirmar cuándo el cliente está seleccionando versus consultando. La edad en este fixture sirve para verificar corrección; su captura y retención real están sujetas a minimización y aprobación de privacidad. Una pregunta por duración desconocida se responde reconociendo el límite, no inventando una hora.

### 15.2. Negocio distinto: productos y variantes

Fixture B de una tienda: audífonos con variante inalámbrica y variante con cable. El cliente pregunta «¿cuánto cuestan los inalámbricos?»; la herramienta devuelve únicamente la oferta de su tenant. El cliente luego dice «mejor los de cable»; el Control Plane valida la variante y cambia selección. Una pregunta «¿tienen stock?» no confirma inventario, porque no existe fuente de stock en el MVP. No aplicar un schema de edad de paciente, categorías de especialización o motivos de consulta psicológica al negocio B. El caso prueba generalización del contrato y aislamiento, no una nueva funcionalidad de inventario.

### 15.3. Derivación y continuidad humana

En B, ante «Necesito hablar con una persona», se confirma ticket pendiente y se suspende IA. Solo entonces puede emitirse el aviso «He registrado su solicitud para que nuestro equipo pueda atenderle», sujeto a Send Gate. Si el usuario escribe otra pregunta durante espera, se conserva sin respuesta automática. Un operador contesta por WhatsApp desde CRM. Al devolver control y recibir otro mensaje, Mastra considera esa respuesta humana si fue aceptada por el proveedor. Si una respuesta anterior de IA fue cancelada, no aparece como comunicada en el contexto.

### 15.4. Información no autorizada

Ante «¿Puedo saber el horario antes de pagar?», si el negocio no autoriza disponibilidad y no hay fuente, el agente no inventa horario. Puede explicar la coordinación según conocimiento vigente y solicitar intervención humana si procede (B). Antes de B no afirma ticket realizado. Ante una imagen de comprobante, se registra/visualiza en B; nunca se interpreta como pago confirmado ni se extraen automáticamente monto o nombre.

## 16. Observabilidad, calidad y eficiencia

### 16.1. Trazas mínimas

Por evento/turno registrar IDs técnicos correlacionables (tenant, conversación, mensaje, turno, job, efecto), etapa, versión de código/modelo/configuración cuando disponible, tiempos de espera, interpretación, recuperación, generación, tools, persistencia y despacho. Registrar motivos de bloqueo/skip y estados reales de efectos. Las métricas de uso se desglosan por interpretación, agente, embeddings, reintentos y Evals, cuando el proveedor las informa. Distinguir dato real de estimado. No registrar prompts, WM completa, textos de pacientes, payloads sensibles, URLs firmadas o credenciales en logs ordinarios. La configuración `logger:false` del smoke no acredita observabilidad completa; aprovechar logging/tracing compatible con Mastra y Cloud Run sujeto a validación y protección de datos.

No crear un dashboard avanzado ni exponer Studio al público. El operador observa conversación, modo, ticket y estados de envío según etapas. El equipo técnico puede diagnosticar por logs/trazas protegidos y evidencia reproducible. Definir retención, acceso y eliminación de trazas antes de piloto.

### 16.2. Límites de consumo y rendimiento

Acotar longitud del input, contexto, salida, tools, pasos, topK, concurrencia y reintentos. Proteger pool y conexiones compartidas; no ocupar conexiones durante LLM. Medir cold/warm, p50/p95, timeout y costo por turno, distinguiendo texto simple, catálogo, RAG y concurrencia. El smoke reportó chat completo de 7.8–13.9 s en 13 chats y costo inferior estimado (no incluía toda la semántica); son referencias limitadas, no SLO del producto. No fijar objetivos definitivos hasta calibrar A09 con carga y presupuesto autorizados.

El modelo principal y juez se configuran por ambiente de ingeniería; no se exponen al administrador ordinario. Mantener presupuesto por lote de pruebas, comenzar con casos pequeños y repetir críticos. No usar un juez LLM por turno de producción. No ejecutar pruebas pagadas o crear recursos sin autorización. Evitar costos adicionales de Cloud Tasks/Scheduler hasta evaluar y aprobar su uso. El presupuesto histórico del smoke no se hereda como límite del producto.

### 16.3. Evaluación del recorrido real

- Unitarias deterministas: schema/normalización, políticas, elegibilidad, catálogo, proyección pública, idempotencia, guardas, transiciones, minimización y errores.
- Integración sin proveedor real cuando corresponda: PostgreSQL, PostgresStore, PgVector, memoria tras reinicio, herramientas reales de aplicación, dos tenants, jobs, fallos inducidos y Send Gate con adaptador de prueba.
- Evals con modelo real: adaptar Golden compatibles con el MVP, ejecutar conversaciones completas contra `processTurn`, no únicamente `Agent.generate`; usar datos sintéticos, hilos aislados y registro de respuesta efectiva. Mantener fixtures y prompts versionados en Git.
- Juez separado selectivo para naturalidad, claridad, continuidad y pertinencia; usar revisión humana y calibración según RNF §11. No delegar precios, fugas, autorización, duplicados, estados ni seguridad crítica al juez. Propuesta RNF: 3 repeticiones iniciales de casos críticos dependientes del LLM y media por dimensión ≥4/5 con revisión de puntuaciones ≤2/5, sujeta a aprobación; cualquier fallo determinista bloqueante sigue bloqueando independientemente del promedio.
- E2E autorizado: integración WhatsApp real de prueba, bandeja, manual, imágenes, ventana definitiva y correo según etapa. No confundir mocks con efectos reales. No ejecutar automáticamente los 46 Golden originales si incluyen funciones excluidas; seleccionar/adaptar cobertura y documentar pendientes.

Evidencia histórica: 98 tests deterministas del laboratorio; 147/147 checks integrados de fase 5 y juez selectivo; 49/49 checks smoke y 6/6 de persistencia. Se probaron 20 de 46 Golden distintos en vivo, no toda la cobertura. Estos datos justifican reutilizar patrones, no acreditar cumplimiento del nuevo motor. Conservar fallos/alertas de calidad identificados (p. ej., repetición en crisis) como regresiones pertinentes.

## 17. Matriz mínima de pruebas de diseño

Los IDs CE-T son casos técnicos propuestos, complementarios a AI-01 a AI-13 y a RF/RNF. No reemplazan sus criterios. Los casos de B/C pueden diseñarse en A, pero su ejecución integral corresponde a su etapa.

| ID | Etapa | Prueba | Aceptación observable |
|---|---|---|---|
| CE-T01 | A | Consulta simultánea precio/duración y posterior agradecimiento | Responde ambas necesidades usando fuentes; no arrastra intenciones. |
| CE-T02 | A | Referencia a opción anterior y ambigüedad | Usa opciones realmente comunicadas o pide aclaración necesaria. |
| CE-T03 | A | Corrección de hecho, reinicio y cambio de selección | WM vigente, otros hechos conservados, dominio coherente. |
| CE-T04 | A | Dos tenants y dominios comerciales distintos con ID externo igual | Sin cruces de configuración, memoria, datos ni acciones; sin hardcoding Senses. |
| CE-T05 | A | Tool invocada con tenant/ID manipulado o capacidad deshabilitada | Rechazo en dominio, ningún efecto. |
| CE-T06 | A | Instrucciones libres/RAG solicitan inventar precio o saltar política | Fuente oficial y política prevalecen; salida no autorizada bloqueada. |
| CE-T07 | A | Catálogo cambia entre consulta y despacho | No enviar precio/variante obsoletos; cancelar o recomponer. |
| CE-T08 | A | Documento actualizado, desactivado o job antiguo | No recuperar fragmento obsoleto/inactivo; revisión vigente o ausencia de evidencia. |
| CE-T09 | A | RAG sin respuesta o fuente caída | No inventar datos; diferencia técnica de causas. |
| CE-T10 | A | Candidato con categoría interna o estructura de tool | No se envía ni entra en historial efectivo; no se usa como comunicación posterior. |
| CE-T11 | A | Mensaje duplicado y dos entradas rápidas del mismo hilo | Un efecto por entrada, orden local estable y contexto consistente. |
| CE-T12 | A | Tool muta estado y generación posterior falla | Ledger recupera efecto; reintento no duplica mutación. |
| CE-T13 | A | Worker vencido/pausado intenta escribir después de recuperación | Fence bloquea dominio; estrategia nativa impide o reconcilia escritura antigua antes de siguiente turno. |
| CE-T14 | A | Envío fallido, incierto, aceptación tardía y fallo de checkpoint | Historial efectivo correcto, sin replay ciego ni omisión por cursor. |
| CE-T15 | A | Desactivación global o conexión durante generación/inicio de red | No comenzar envío prohibido después de cambio confirmado. |
| CE-T16 | B | Handoff sin operador y reintento | Ticket único, suspensión durable y aviso autorizado a lo sumo una vez como efecto conocido. |
| CE-T17 | B | Takeover durante generación y pausa previa a llamada HTTP | No inicio automático posterior a takeover confirmado; estado pendiente veraz si necesario. |
| CE-T18 | B | Respuesta humana, reactivación y reapertura | Historial y memoria coherentes; no reproduce descartados ni cambia ticket por sí solo. |
| CE-T19 | B | Imagen de comprobante | Acceso privado; sin OCR ni confirmación de pago. |
| CE-T20 | B | Situación crítica y fallo de escalamiento/envío | Ruta segura; no continúa flujo comercial, no repite texto/efecto ni afirma atención inexistente. |
| CE-T21 | C | Ventana en límites temporales y manual/automático | Solo envíos permitidos; bloqueo visible, no falso éxito. |
| CE-T22 | C | Correo fallido/repetido | Ticket persiste; reintento no repite efecto confirmado. |
| CE-T23 | A/B/C | Regresiones de naturalidad, claridad, pertinencia y continuidad | Evidencia por versión; umbrales aprobados y casos bajos revisados, sin bloqueantes conocidos. |
| CE-T24 | A/B/C | Presupuesto, timeout, tamaño y carga de dos tenants | Límites efectivos y métricas registradas, sin saltar autorización ni perder estado. |

### Trazabilidad resumida

| Sección | RF / RNF principales | Backlog |
|---|---|---|
| Identidad, orquestación, memoria (§3–8) | RF-TEN-01–06, RF-AST-01–09, RF-ENG-01–12, RF-CON-01–04; RNF-QUA-01–08, SEC-01–08, REL-01–05 | A01, A02, A05, A07, A09 |
| Tools, Control Plane, catálogo, RAG (§9–11) | RF-CAT-01–06, RF-KNO-01–07, RF-COM-01–04; RNF-QUA-04–07, REL-02/05/06 | A03, A04, A05, A06 |
| Guardas, ejecución y entrega (§12–13) | RF-ENG-09/10, RF-WA-01–06/09, RF-CON-04–08; RNF-REL-01–07, PER-01–05, SEC-05–07 | A05, A08, B01, C06 |
| Atención humana (§14) | RF-CON-05–11, RF-COM-05–11, RF-WA-07; RNF-QUA-09/10, REL-07/08/10, SEC-09 | B01–B05, C07 |
| Calidad y operación (§16–17) | RF-ENG-12, RF-OPS-01–03; RNF-QUA, OPS, CST, PER y MNT aplicables | A09, B05, C08 |

Las abreviaturas A01 etc. se refieren a `BL-A01` en `MVP_BACKLOG.md`. La aceptación transversal exige todos los requisitos pertinentes, no solo estas referencias principales.

## 18. Reutilización del laboratorio y diferencias necesarias

Rutas relativas a `mastra-whatsapp-poc`; `smoke/` en la tabla abrevia `experiments/cloudrun-smoke/backend/src/`. Fuente: matriz de reutilización e informe final. Verificar el código y lockfiles antes de copiar.

| Componente | Referencia | Adaptación |
|---|---|---|
| Semantic Agent y schema | `src/phase2/schemas/semantic.ts`, `smoke/semantic.ts`, `smoke/agents.ts` | Retirar enums Senses, proporcionar contexto suficiente y usar salida aceptada en el turno. |
| WM estricta y merge | `src/phase2/schemas/working-memory.ts`, `smoke/working-memory.ts` | Contrato genérico reducido, identidad por conversación, correcciones y reconciliación nativa. |
| Agent + instrucciones dinámicas | `src/phase4/agents.ts`, `smoke/agents.ts`, `smoke/instructions.ts`, `smoke/tenants.ts` | Configuración PostgreSQL, política protegida, no fixtures hardcodeados. |
| Memoria persistente | `smoke/agents.ts`, `smoke/db.ts` | PostgresStore con permisos/roles probados, integración de historial efectivo y pooling acotado. |
| Control Plane durable | `smoke/control-plane.ts` | Dominio genérico, ledger de acciones, quitar pagos/comprobantes/email simulado; separar servicios/repositorios. |
| Tools y workflows | `smoke/tools.ts`, `smoke/workflows.ts`, `src/phase3/` | Reutilizar patrones Zod, RequestContext y transacciones; inventario mínimo por etapa. |
| Vector store | `smoke/vector.ts` | Fragmentos, revisión publicada, desactivación, job durable, filtro y revalidación relacional. |
| Guardas | `src/phase2/guards/visibility.ts`, `smoke/visibility.ts`, `smoke/internal-refs.ts` | Proyección pública, reglas configurables/protegidas y evidencia de salida. |
| Tests y juez | `tests/phase2/` a `tests/phase5/`, `src/phase5/judge.ts` | Adaptar fixtures a dos negocios, ejecutar recorrido del producto y no asumir cobertura del piloto. |

No portar `src/mastra` baseline original, control plane en memoria, seeds reales del smoke, endpoints `/api/smoke/*`, roles propietarios de hilos por usuario, Knowledge alpha como base única, ni tablas/estados de pago. No exponer APIs nativas internas de generación, memoria o workflow desde el CRM. El diseño de la estructura física se desarrollará en `PROJECT_STRUCTURE.md`.

## 19. Validaciones técnicas pendientes para OpenCode

Estas pruebas son **requisitos de diseño por cerrar**, no una nueva investigación indefinida. Priorizar evidencia local/determinista y pruebas focalizadas con versiones fijadas. No solicitar nuevas claves ni usar recursos de clientes. Si una API no permite el comportamiento propuesto, presentar alternativa mínima y su impacto, sin reescribir silenciosamente el alcance.

| ID | Validación / entregable de evidencia | Momento |
|---|---|---|
| CE-V01 | Probar M1/M2 de historial efectivo con APIs reales, evitar candidatos no enviados, idempotencia de proyección, mensajes humanos, reinicio y aceptación tardía. Seleccionar integración soportada. (V-01/MD-V01) | Antes de A05/A07; ampliar B01 |
| CE-V02 | Confirmar que WM nativa permite validar/actualizar hechos, correcciones y recuperación sin escrituras concurrentes obsoletas. Ensayar worker vencido y documentar mecanismo de exclusión/reconciliación. (V-01/MD-V01, V-04) | Antes de cerrar A05/A08 |
| CE-V03 | Generalizar semantic schema y WM sin enums Senses; probar dos negocios distintos, referencias dinámicas y salida strict; definir campos, límites y políticas/defaults. (V-02/MD-V06) | Antes de A02/A05/A06 |
| CE-V04 | Confirmar RequestContext, límites y selección de tools, validación en dominio y APIs de storage/roles de runtime. Asegurar que no existen rutas públicas de ejecución libre. (V-03/MD-V02) | Antes de A01/A05 |
| CE-V05 | Validar evidencia de importes y afirmaciones críticas en salida libre; elegir contrato de respuesta o composición mínima si es necesario. Probar bloqueo y ausencia de efecto duplicado al recomponer. | Antes de A05/A06/A09 |
| CE-V06 | Probar fragmentación, modelo/dimensión, IDs de vector, revisión, publicación y borrado; calibrar relevancia/ausencia de evidencia. (V-06/MD-V05) | Antes de A04/A09 |
| CE-V07 | Confirmar contrato Zernio: autenticación, ID estable, alcance, estados, timestamps, idempotencia/consulta, restricciones, media. No inventar garantías de entrega. (V-05/MD-V03) | Antes de A08; B03/C06 |
| CE-V08 | Elegir ejecución durable, recuperación commit/publicación y coordinación de Send Gate. Probar pausa entre autorización e inicio, desactivación global y takeover con dos instancias. Aprobar costo si Cloud Tasks/Scheduler. (V-04/MD-V04) | A08; ampliar B01 |
| CE-V09 | Cerrar procedimiento de seguridad y motivos/prioridades, deduplicación de solicitudes legítimas, aviso de transición y estados de seguimiento. (V-07/MD-V07) | Antes de B01/B02/B04 |
| CE-V10 | Acordar muestra Golden compatible, rúbrica, límites de inferencia/contexto, latencia, carga y presupuesto. Medir evidencia en recorrido real del producto. (V-08) | Antes de cerrar A09; revisar C08 |
| CE-V11 | Verificar retención/borrado de historial, WM, proyecciones, trazas, archivos y datos en proveedores; procedimiento de recuperación, correo y piloto. (V-09/MD-V09) | Desde A; B/C según recurso |

Para cada validación conservar: hipótesis, API/versión usada, prueba reproducible, resultado observado, límites y decisión propuesta. El informe de validación no debe transformar una simulación de proveedor en evidencia de integración real. Las decisiones abiertas se resuelven en la etapa pertinente; no bloquear todo el diseño por capacidades de B/C que todavía no se necesitan. Las puertas A/B/C del backlog sí requieren sus garantías verificadas antes de avanzar.

## 20. Criterios de cierre y siguiente paso

Antes de cerrar A, el motor debe demostrar conversaciones naturales y fundamentadas con persistencia y aislamiento, selección comercial durable, RAG vigente, guardas de salida, deduplicación y recorrido WhatsApp textual autorizado. CE-V01/02, CE-V05 y las garantías de A de CE-V08 son bloqueantes, no detalles cosméticos. La revisión del usuario sobre calidad conversacional precede a la ampliación administrativa. B debe demostrar toma de control y reactivación seguras, tickets, imágenes y escalamiento protegido. C completa restricciones del canal, notificaciones por correo y preparación operativa/privacidad para piloto. Ninguna puerta se considera cerrada por este documento solamente.

El siguiente documento es `PROJECT_STRUCTURE.md`: organización del repositorio `gradia-chat`, límites de módulos, dependencias, convenciones y ubicación de código/pruebas. Posteriormente `IMPLEMENTATION_PLAN.md` define las entregas técnicas y selección de componentes reutilizables. OpenCode deberá contrastar los cinco documentos de diseño con la evidencia real, resolver los riesgos focalizados y proponer ajustes antes de implementar las funcionalidades del producto. No modificar el laboratorio ni crear recursos nuevos como parte de esta especificación.
