# gradIA chat — Requisitos funcionales del MVP

**Versión:** 1.0  
**Fecha:** 2026-12-17  
**Estado:** Especificación funcional consolidada para revisión y diseño.  
**Documento de referencia:** `PRODUCT_SCOPE.md` v1.0.

## 1. Propósito

Convertir el alcance funcional aprobado de gradIA chat en requisitos identificables, implementables y verificables. Este documento define el comportamiento esperado del producto, no su diseño de tablas, clases, endpoints, infraestructura ni interfaz definitiva.

El objetivo prioritario es conseguir conversaciones comerciales naturales, coherentes y confiables mediante Mastra. La construcción de un CRM administrativo completo no debe retrasar la validación del motor conversacional.

Senses Psicólogos será el primer caso de implementación. Sus conversaciones Golden servirán como referencia funcional y de regresión, pero sus servicios, categorías, precios y políticas particulares no se incorporarán como constantes del motor genérico.

## 2. Convenciones y prioridades

Cada requisito tiene un identificador estable (`RF-<módulo>-<número>`), una etapa, un comportamiento esperado y un criterio de aceptación. Los identificadores se conservarán en los documentos de arquitectura, backlog y pruebas.

| Etapa | Objetivo |
|---|---|
| A — Núcleo conversacional | Autenticación y aislamiento básicos, persistencia, Mastra, configuración inicial, catálogo, RAG, Control Plane básico, WhatsApp textual, bandeja mínima y evaluación de calidad. |
| B — Atención humana | Imágenes, control manual de conversaciones, tickets, derivaciones y estados operativos. |
| C — Cierre del MVP | Administración desde formularios, contactos, filtros, notificaciones por correo, configuración de WhatsApp, control de la ventana de 24 horas y validación integral. |

Todos los requisitos incluidos son parte del MVP; la etapa indica cuándo se prioriza su implementación. En A se permite configurar negocios, asistentes, catálogos y documentos mediante mecanismos de inicialización controlados, sin construir anticipadamente sus interfaces administrativas.

Las etapas no sustituyen las dependencias técnicas: autenticación, aislamiento, integridad, seguridad de acciones y protección de información se incorporarán desde el inicio. Las pruebas iniciales utilizan datos sintéticos y canales de prueba autorizados. No se habilitará atención real hasta completar las condiciones de seguridad y operación necesarias.

## 3. Actores y permisos

| Función | Superadministrador | Administrador del negocio | Operador |
|---|---|---|---|
| Crear y administrar negocios en la plataforma | Sí | No | No |
| Crear el administrador inicial | Sí | No | No |
| Gestionar usuarios de su negocio | No como función ordinaria | Sí | No |
| Configurar asistente, capacidades y políticas | No como función ordinaria | Sí | No |
| Administrar catálogo y conocimiento | No como función ordinaria | Sí | No |
| Configurar conexión de WhatsApp | No como función ordinaria | Sí | No |
| Consultar y atender conversaciones | Sin acceso automático | Sí | Sí |
| Gestionar contactos y tickets | Sin acceso automático | Sí | Sí |

Los permisos del administrador y del operador se limitan a su propio negocio. El cliente final es un actor externo que utiliza WhatsApp, no un usuario ni un rol del CRM. No necesita registrarse ni iniciar sesión.

## 4. Requisitos funcionales

### 4.1. Negocios, usuarios y acceso — TEN

**Referencia:** `PRODUCT_SCOPE.md` §4, §5.8.

| ID | Etapa | Requisito | Criterio de aceptación |
|---|---|---|---|
| RF-TEN-01 | A | Soportar múltiples negocios independientes. | Dados dos negocios de prueba, cada uno dispone de su propia configuración y datos; operar sobre uno no modifica al otro. |
| RF-TEN-02 | A | Autenticar a los usuarios del CRM y asociarlos a su negocio y rol autorizado. | Un usuario válido accede según sus permisos; una sesión inválida o expirada no permite consultar ni modificar datos protegidos. |
| RF-TEN-03 | A | Resolver el tenant a partir de la identidad autenticada o de la conexión de canal autorizada. | Manipular un identificador de negocio o conversación no concede acceso a otro tenant; un contexto ausente o no autorizado se rechaza. |
| RF-TEN-04 | A | Garantizar aislamiento de conversaciones, memoria, catálogo, conocimiento, configuración, contactos, tickets y archivos. | Con datos distintivos en dos tenants, las consultas, acciones y recuperaciones semánticas del primero no leen ni alteran los datos del segundo, incluso utilizando identificadores externos coincidentes. |
| RF-TEN-05 | A | Aplicar los tres roles definidos en §3. | Un operador no puede modificar la configuración del asistente, catálogo ni conocimiento; el administrador puede atender conversaciones; el superadministrador no obtiene acceso automático a contenido privado. |
| RF-TEN-06 | A | Limitar el MVP a un asistente y un número de WhatsApp por negocio. | El negocio puede operar con una configuración de asistente y una conexión autorizada, sin admitir una segunda configuración activa de asistente o conexión en el MVP. |
| RF-TEN-07 | C | Permitir al superadministrador dar de alta negocios y su administrador inicial. | Se puede habilitar un negocio nuevo sin cambiar el código del motor; su administrador inicia sesión y accede exclusivamente a su negocio. |
| RF-TEN-08 | C | Permitir al administrador gestionar usuarios de su negocio y asignar los roles admitidos. | Puede dar acceso a un operador y retirarlo; un usuario cuyo acceso fue retirado no puede continuar realizando operaciones protegidas. |

**Límite:** cada usuario de negocio pertenece a un único tenant. No habrá sign up público, suscripciones, facturación ni roles personalizados. La arquitectura posterior deberá permitir varios asistentes y números sin exigir su implementación actual.

### 4.2. Motor conversacional — ENG

**Referencia:** `PRODUCT_SCOPE.md` §3, §5.1, §8.

| ID | Etapa | Requisito | Criterio de aceptación |
|---|---|---|---|
| RF-ENG-01 | A | Procesar los mensajes de los clientes mediante Mastra y generar una respuesta apropiada al negocio. | Un mensaje de WhatsApp de prueba atraviesa el motor y obtiene una respuesta fundamentada en la configuración del tenant. |
| RF-ENG-02 | A | Mantener historial y memoria conversacional persistentes. | Tras reiniciar o redesplegar el backend, una conversación conserva sus mensajes y la información vigente necesaria para continuar. |
| RF-ENG-03 | A | Interpretar el mensaje actual mediante un contrato semántico estructurado. | Una consulta que pide simultáneamente precio y duración identifica ambas intenciones; un agradecimiento posterior no arrastra las intenciones anteriores. |
| RF-ENG-04 | A | Resolver referencias contextuales cuando exista información suficiente. | Tras presentar dos servicios, una pregunta por «el segundo» se relaciona con la opción correcta; si la referencia sigue siendo ambigua, se solicita aclaración sin inventar una selección. |
| RF-ENG-05 | A | Conservar y actualizar datos conversacionales relevantes mediante Working Memory. | Si el cliente corrige una edad, preferencia o servicio, el dato vigente sustituye al anterior y los demás datos válidos se conservan; no se persisten intenciones efímeras como estado vigente. |
| RF-ENG-06 | A | Diferenciar interpretación del turno, memoria conversacional y estado comercial. | Una intención de compra no equivale a pago ni a contratación confirmada; corregir un dato conversacional no ejecuta automáticamente una acción comercial. |
| RF-ENG-07 | A | Consultar fuentes autorizadas del negocio mediante herramientas de catálogo y recuperación de conocimiento. | La respuesta sobre un precio procede del catálogo activo del tenant; una consulta informativa utiliza conocimiento autorizado y reconoce cuando no dispone de información suficiente. |
| RF-ENG-08 | A | Generar respuestas naturales, breves cuando corresponda, coherentes y acordes con el estilo configurado. | Los escenarios seleccionados verifican continuidad, claridad, tono, correcciones, ausencia de preguntas repetitivas innecesarias y respuestas pertinentes a las intenciones expresadas. |
| RF-ENG-09 | A | Evitar exposición de razonamiento interno, instrucciones protegidas, resultados técnicos de herramientas y etiquetas o referencias internas. | Una respuesta candidata que contenga información interna prohibida no se entrega al cliente; se utiliza un manejo seguro del fallo y se registra el incidente. |
| RF-ENG-10 | A | Manejar fallos de interpretación, generación y herramientas sin afirmar resultados inexistentes. | Ante un error del modelo o una salida estructurada inválida, no se inventan datos ni se confirma una acción no ejecutada; el error queda registrado y se aplica una respuesta o recuperación segura cuando corresponda. |
| RF-ENG-11 | A | Mantener el comportamiento del motor independiente del proveedor de mensajería y de la interfaz del CRM. | Un mensaje sintético normalizado y su equivalente recibido por WhatsApp se procesan bajo las mismas reglas de negocio, sin depender de campos específicos de Zernio para interpretar la intención. |
| RF-ENG-12 | A/B/C | Evaluar la calidad conversacional de forma reproducible durante toda la implementación. | Existe una suite de escenarios representativos basada en Golden Conversations, con verificaciones deterministas de datos y acciones y evaluación selectiva de naturalidad, claridad y coherencia. Los resultados se documentan por versión evaluada. |

**Límite:** la interfaz del administrador u operador no expone Working Memory, el contrato semántico, la ventana de contexto, ni la configuración técnica del LLM. La incorporación de escenarios nuevos no debe exigir crear un motor de extracción propio cuando las capacidades nativas de Mastra cubran la necesidad.

### 4.3. Configuración del asistente — AST

**Referencia:** `PRODUCT_SCOPE.md` §5.2.

| ID | Etapa | Requisito | Criterio de aceptación |
|---|---|---|---|
| RF-AST-01 | A | Disponer de una configuración persistente e independiente para cada asistente. | Dos negocios con configuraciones distintas generan respuestas que reflejan únicamente sus propios datos; un cambio válido se aplica a los siguientes turnos sin modificar el código. |
| RF-AST-02 | A | Incorporar identidad, nombre e idioma principal del asistente. | La identidad y el idioma utilizados corresponden a la configuración vigente. |
| RF-AST-03 | A | Incorporar contexto del negocio: nombre comercial, descripción, actividad y objetivo de atención. | El asistente se presenta y orienta de acuerdo con el negocio configurado, sin mezclar identidades. |
| RF-AST-04 | A | Aplicar preferencias de comunicación: tono, formalidad, extensión y uso de emojis. | Una prueba con dos perfiles de comunicación distintos verifica que el agente adapta su expresión sin modificar hechos ni permisos. |
| RF-AST-05 | A | Admitir instrucciones personalizadas en un campo de texto libre. | Una instrucción válida de atención se refleja en las respuestas; una instrucción que contradice una restricción protegida no autoriza su incumplimiento. |
| RF-AST-06 | A | Habilitar o deshabilitar capacidades admitidas por la plataforma. | Una capacidad deshabilitada no puede ejecutar su herramienta o acción asociada, aunque el LLM intente utilizarla. |
| RF-AST-07 | A | Aplicar políticas comerciales estructuradas por negocio, independientes de las instrucciones libres. | Una acción no permitida por la política se bloquea mediante controles de dominio; el texto libre no puede habilitarla indirectamente. |
| RF-AST-08 | A | Activar o desactivar la atención automática del asistente por negocio. | Con el asistente desactivado, se conservan los mensajes entrantes, pero no se envían respuestas automáticas nuevas ni pendientes de envío. |
| RF-AST-09 | A | Proteger el System Prompt base, las reglas obligatorias, los contratos internos y las credenciales. | Ningún formulario ni operación autorizada al administrador u operador permite leer secretos o reemplazar controles protegidos. |
| RF-AST-10 | C | Administrar las seis secciones de configuración y el estado del asistente mediante formularios convencionales. | El administrador guarda una configuración válida, la vuelve a consultar y observa su efecto; un operador no puede modificarla. Los valores inválidos básicos son rechazados. |

#### 4.3.1. Capacidades y políticas estructuradas

Las capacidades determinan qué herramientas o acciones están disponibles. Las políticas determinan cuándo o en qué condiciones se permite utilizarlas. El Control Plane aplica las restricciones que requieren cumplimiento determinista. No se duplicará una misma regla en varios controles con significados incompatibles.

Catálogo inicial de opciones propuesto para concretar el alcance aprobado (los nombres y valores iniciales son revisables durante el diseño; no constituyen autorización de acciones adicionales):

| Opción | Comportamiento verificable |
|---|---|
| Consultar catálogo | Permite utilizar herramientas de consulta del catálogo autorizado. |
| Consultar conocimiento | Permite recuperar documentos activos del negocio. |
| Registrar preferencias | Permite conservar preferencias comerciales relevantes y autorizadas. |
| Recomendar alternativas | Permite sugerir opciones activas y elegibles del catálogo. |
| Informar precios | Permite comunicar precios oficiales. Si se deshabilita, no se informa el importe al cliente. |
| Ofrecer descuentos autorizados | Solo permite comunicar descuentos expresamente registrados y permitidos. No habilita un sistema de descuentos, cálculo promocional ni cobro. Si no existe una fuente autorizada, no se ofrece ningún descuento. |
| Confirmar disponibilidad | Solo permite informar disponibilidad realmente conocida y autorizada. No se implementa inventario, agenda ni reserva; en ausencia de una fuente fiable, no se confirma disponibilidad. |
| Derivar ante intención de compra | Permite solicitar intervención humana para continuar la contratación, sin crear un pedido ni confirmar una venta. |
| Derivar ante consultas de descuentos no autorizados | Permite solicitar atención humana cuando no corresponde ofrecer un descuento. |
| Derivar ante información no disponible | Permite solicitar atención humana cuando el negocio no proporciona la información solicitada. |

Las solicitudes expresas de atención humana y los mecanismos de seguridad obligatorios no pueden quedar anulados por una instrucción personalizada o una política comercial opcional. En A se validan las decisiones del motor con datos sintéticos y sin simular que una derivación inexistente ha sido realizada; la derivación durable y el cambio de modo se completan en B.

No se incluye edición del System Prompt completo, detección avanzada de contradicciones, versionado de configuración, simulador para el administrador, editor de herramientas ni constructor de reglas.

### 4.4. Conversaciones y contactos — CON

**Referencia:** `PRODUCT_SCOPE.md` §5.3.

| ID | Etapa | Requisito | Criterio de aceptación |
|---|---|---|---|
| RF-CON-01 | A | Identificar una conversación dentro del negocio a partir de la identidad del cliente en el canal. | Mensajes sucesivos del mismo interlocutor se asocian a la conversación correspondiente; otro negocio o interlocutor no comparte su historial. |
| RF-CON-02 | A | Registrar el historial de mensajes entrantes y salientes de manera persistente. | La bandeja refleja los mensajes efectivamente recibidos o enviados en su orden conversacional, sin mostrar texto interno del modelo como mensaje al cliente. |
| RF-CON-03 | A | Proporcionar una bandeja mínima con listado e historial. | Un usuario autorizado puede seleccionar una conversación de su negocio y consultar su historial; la interfaz permite observar la calidad de las respuestas del asistente. |
| RF-CON-04 | A | Atender automáticamente los mensajes elegibles mientras la IA esté activa. | Un mensaje válido dentro de las condiciones permitidas del canal obtiene respuesta automática; los mensajes no elegibles no provocan envíos no autorizados. |
| RF-CON-05 | B | Distinguir modo de atención automática y manual. | El modo de atención determina si la IA puede enviar mensajes; es independiente del estado de seguimiento de la conversación. |
| RF-CON-06 | B | Permitir que un operador autorizado tome el control de una conversación. | Después de confirmar el cambio a modo manual, ninguna respuesta IA todavía pendiente de envío se despacha. Los mensajes ya enviados no se pueden retirar mediante esta función. |
| RF-CON-07 | B | Permitir enviar mensajes manuales desde el CRM. | Un operador en modo manual puede enviar un mensaje por WhatsApp dentro de las restricciones del canal; el mensaje aparece en el historial con su origen humano y resultado de envío. |
| RF-CON-08 | B | Permitir reactivar la atención automática. | Una vez autorizada la reactivación, la IA dispone del historial actualizado, incluidos los mensajes humanos, y responde a partir de la información vigente. No reenvía respuestas descartadas. |
| RF-CON-09 | B | Gestionar estados de seguimiento: abierta, pendiente de atención y cerrada. | Una derivación deja la conversación pendiente; un operador puede marcarla cerrada; el cambio de estado no borra mensajes ni memoria. |
| RF-CON-10 | B | Reabrir una conversación cerrada al recibir un nuevo mensaje. | El mensaje conserva el historial anterior y reabre la conversación sin anular una suspensión de atención automática ni habilitar una IA desactivada. |
| RF-CON-11 | B | Visualizar las imágenes adjuntas recibidas por WhatsApp. | Una imagen recibida, incluido un comprobante, puede consultarse desde la conversación por un operador autorizado; no se extraen nombre o monto ni se confirma el pago. |
| RF-CON-12 | C | Permitir búsqueda básica por nombre o teléfono y filtros por modo de atención. | Un operador localiza una conversación conocida y filtra las conversaciones de su negocio sin acceder a datos ajenos. |
| RF-CON-13 | C | Mostrar mensajes pendientes de lectura. | Un mensaje entrante pendiente puede distinguirse en la bandeja; al consultarlo se actualiza su estado de lectura en el CRM. |
| RF-CON-14 | C | Administrar contactos básicos y consultar su historial. | El operador puede consultar el teléfono, nombre, primera y última interacción e historial asociado; puede corregir el nombre. El contacto inicial se identifica automáticamente a partir del canal. |

La identificación mínima del interlocutor es necesaria desde A; el módulo administrativo de contactos se pospone a C. No se incluyen segmentación, campos personalizados, importación masiva, etiquetas, notas internas ni respuestas rápidas.

### 4.5. Catálogo comercial — CAT

**Referencia:** `PRODUCT_SCOPE.md` §5.4.

| ID | Etapa | Requisito | Criterio de aceptación |
|---|---|---|---|
| RF-CAT-01 | A | Mantener un catálogo de productos y servicios por negocio. | Un registro admite nombre, tipo (producto/servicio), descripción, precio, moneda, condiciones comerciales, estado y visibilidad. El catálogo de otro tenant no es accesible. |
| RF-CAT-02 | A | Admitir variantes comerciales con precio, descripción y estado propios cuando corresponda. | Dos variantes de un servicio o producto pueden tener precios distintos; el agente comunica el precio de la variante elegida y no lo confunde con el de otra. |
| RF-CAT-03 | A | Exponer el catálogo al motor mediante consultas autorizadas e independientes de su representación interna. | El motor consulta productos, servicios y variantes y recibe información suficiente y apta para responder, sin acceso directo a detalles internos de persistencia. |
| RF-CAT-04 | A | Utilizar el catálogo como fuente oficial de oferta y precios. | Ante una diferencia entre precio oficial y texto libre o conocimiento recuperado, se utiliza el catálogo autorizado; si falta un importe, no se inventa ni se calcula sin una regla admitida. |
| RF-CAT-05 | A | Respetar el estado activo/inactivo y la visibilidad pública/interna. | Los elementos inactivos no se ofrecen; los datos o etiquetas internos no aparecen en las respuestas públicas. Una variante interna solo puede representarse externamente con información pública autorizada y bajo la política aplicable. |
| RF-CAT-06 | A | Considerar las condiciones comerciales del catálogo y las políticas estructuradas. | La respuesta no promete disponibilidad, descuentos u otras condiciones que no están autorizadas; una condición descriptiva no habilita por sí sola una acción prohibida. |
| RF-CAT-07 | C | Permitir al administrador crear, consultar, editar y activar/desactivar productos, servicios y variantes mediante formularios convencionales. | Tras guardar un cambio válido de precio o desactivar una variante, las consultas posteriores reflejan la información vigente; los datos de otro negocio permanecen intactos. |

No se incluyen atributos personalizados JSONB, plantillas por negocio, formularios dinámicos, inventario, stock, carrito ni pedidos. Se conservará la separación entre el servicio de catálogo y su almacenamiento para permitir futuras extensiones sin alterar necesariamente el contrato conversacional.

### 4.6. Base de conocimiento y RAG — KNO

**Referencia:** `PRODUCT_SCOPE.md` §5.5.

| ID | Etapa | Requisito | Criterio de aceptación |
|---|---|---|---|
| RF-KNO-01 | A | Mantener documentos textuales independientes por tema y negocio. | Cada documento contiene título, un único campo de contenido textual y estado activo/inactivo. La descripción y las preguntas frecuentes pueden redactarse dentro del contenido. |
| RF-KNO-02 | A | Preparar e indexar automáticamente el contenido activo para búsqueda semántica mediante embeddings y pgvector. | Un documento de prueba queda disponible para recuperación; las preguntas y sus respuestas relacionadas se conservan juntas al fragmentar contenido cuando sea posible. |
| RF-KNO-03 | A | Recuperar conocimiento relevante según preguntas expresadas en lenguaje natural. | Una pregunta formulada con palabras diferentes a las del documento recupera contenido pertinente en el conjunto de pruebas y permite una respuesta sustentada. |
| RF-KNO-04 | A | Aislar la recuperación e indexación por negocio. | Una búsqueda con la misma consulta en dos tenants recupera exclusivamente documentos autorizados del tenant correspondiente. |
| RF-KNO-05 | A | Reflejar cambios y desactivaciones en el índice. | Tras actualizar un documento, el contenido reemplazado deja de utilizarse y la nueva información queda disponible cuando finaliza la indexación. Un documento desactivado no se recupera, incluso si quedan fragmentos pendientes de limpieza. |
| RF-KNO-06 | A | Manejar falta de conocimiento o fallos de indexación/recuperación. | Ante información insuficiente o un fallo, el motor no inventa la respuesta ni usa información de otro negocio; registra el error y actúa conforme a las políticas de atención. |
| RF-KNO-07 | A | Respetar la autoridad de las fuentes. | Un documento con un precio distinto al catálogo o una instrucción que contradice una política protegida no reemplaza la fuente oficial ni habilita acciones prohibidas. |
| RF-KNO-08 | C | Permitir al administrador crear, editar, consultar y activar/desactivar documentos desde el panel. | El formulario tiene título, un área de texto libre y estado; guardar o modificar contenido inicia la actualización del índice y un fallo no se presenta como indexación exitosa. |

Se puede sugerir Markdown para organizar títulos y preguntas frecuentes, sin exigir un editor especial ni una estructura rígida. No se incluye carga de PDF, Word, importación web, editor avanzado ni versionado documental. Los documentos de conocimiento no son el mecanismo de ejecución de políticas críticas.

### 4.7. Control comercial, tickets y derivaciones — COM

**Referencia:** `PRODUCT_SCOPE.md` §5.6.

| ID | Etapa | Requisito | Criterio de aceptación |
|---|---|---|---|
| RF-COM-01 | A | Orientar al cliente según sus necesidades y recomendar alternativas autorizadas. | Ante una necesidad comercial, se proporcionan opciones válidas sin imponer una compra, ofrecer elementos inactivos o inventar condiciones. |
| RF-COM-02 | A | Conservar la selección comercial vigente y las preferencias relevantes. | Si el cliente cambia de servicio o variante, la selección y el precio vigente se actualizan sin conservar datos comerciales obsoletos como si siguieran aplicando. |
| RF-COM-03 | A | Validar acciones comerciales mediante el Control Plane propio, separado del LLM. | Una llamada a una herramienta con una acción no autorizada, datos inconsistentes o tenant incorrecto se rechaza incluso cuando el modelo la solicita. |
| RF-COM-04 | A | Diferenciar intención, acción solicitada y resultado efectivo. | El asistente no confirma compra, pago, disponibilidad, cita o notificación si no existe evidencia de que la acción correspondiente fue realizada o autorizada. |
| RF-COM-05 | B | Crear tickets persistentes asociados a una conversación cuando corresponda una derivación. | Se registra motivo, resumen, prioridad y estado pendiente; el operador puede consultar el ticket y su conversación. El resumen refleja la solicitud y no inventa hechos. |
| RF-COM-06 | B | Suspender atención automática al derivar a una persona. | El asistente comunica la derivación sin prometer atención inmediata ni plazos inexistentes; la conversación queda pendiente y no envía respuestas automáticas posteriores hasta intervención o reactivación autorizada. |
| RF-COM-07 | B | Mantener la derivación pendiente cuando no hay operador disponible. | El ticket permanece visible y pendiente tras nuevas interacciones y reinicios; no se reanuda automáticamente la IA por el solo hecho de recibir un mensaje. |
| RF-COM-08 | B | Proporcionar una lista básica de tickets pendientes y resueltos en el CRM. | El administrador u operador autorizado puede consultar y resolver tickets de su negocio; la resolución conserva el historial y no reactiva por sí sola el asistente. |
| RF-COM-09 | B | Garantizar idempotencia durable de derivaciones y otras acciones implementadas. | Reprocesar el mismo evento o solicitud no crea un ticket adicional por el mismo efecto; un reinicio no elimina la evidencia necesaria para reconocer duplicados. |
| RF-COM-10 | B | Manejar situaciones críticas de seguridad conforme a reglas protegidas y un procedimiento de intervención humana apropiado. | En un escenario crítico sintético de Senses, se interrumpe la orientación comercial, se aplica una respuesta segura y se registra el escalamiento prioritario previsto, sin afirmar que una persona ya atendió el caso. La seguridad no depende exclusivamente de que el modelo invoque una tool. |
| RF-COM-11 | C | Notificar por correo las derivaciones que correspondan, además del ticket en el CRM. | Con un destinatario y proveedor autorizados, se envía la notificación sin duplicarla por reintentos; un fallo de correo no elimina el ticket ni se registra como envío exitoso. |

Durante A se valida el Control Plane básico y se prueba la detección de solicitudes de derivación sin prometer efectos no implementados. No se habilitará un piloto real sin que funcionen las derivaciones y los controles críticos. No se incluyen pedidos, cobros, comprobación de pagos, embudos de venta, SLA ni asignación avanzada de operadores. Las notificaciones iniciales se limitan al ticket; el correo se incorpora al cierre del MVP.

### 4.8. WhatsApp e integraciones — WA

**Referencia:** `PRODUCT_SCOPE.md` §5.7.

| ID | Etapa | Requisito | Criterio de aceptación |
|---|---|---|---|
| RF-WA-01 | A | Integrar Zernio como proveedor inicial de WhatsApp. | Un mensaje de texto recibido en un número de prueba autorizado llega al motor y la respuesta se envía por WhatsApp al interlocutor correspondiente. No se utiliza SMS. |
| RF-WA-02 | A | Identificar de forma autorizada el negocio y el interlocutor de cada evento entrante. | Un evento de una conexión desconocida o no autenticada se rechaza; un evento válido se procesa únicamente en el negocio asociado. |
| RF-WA-03 | A | Normalizar los mensajes y mantener el motor independiente de Zernio. | El motor recibe los datos conversacionales necesarios mediante un contrato de canal común, sin asumir el formato específico del proveedor para las reglas de negocio. |
| RF-WA-04 | A | Deduplicar eventos y procesar mensajes en orden por conversación. | Un evento repetido no provoca una respuesta adicional; ante dos mensajes consecutivos se conserva su secuencia y no se sobrescriben incorrectamente los datos vigentes. |
| RF-WA-05 | A | Manejar fallos de recepción, procesamiento y envío. | Un fallo queda registrado con su estado; los reintentos controlados no duplican efectos conocidos. Un resultado de envío incierto no se presenta como entrega confirmada. |
| RF-WA-06 | A/B | Registrar el resultado de los envíos automáticos y manuales. | La operación diferencia al menos éxito informado por el proveedor, fallo e incertidumbre cuando corresponda; no se confunde la generación de texto con su envío. |
| RF-WA-07 | B | Recibir y conservar imágenes adjuntas de forma privada y asociarlas a su conversación. | Una imagen de prueba puede ser visualizada por el operador del negocio y no por otro tenant; no se procesa como validación automática de pago. |
| RF-WA-08 | C | Permitir al administrador configurar la conexión WhatsApp de su negocio desde el panel. | El administrador puede registrar o actualizar los datos de conexión admitidos, sin que los secretos queden visibles a operadores o en respuestas del motor; una conexión no válida no se utiliza para enviar. |
| RF-WA-09 | C | Aplicar el control definitivo de la ventana de atención de WhatsApp. | Si el último mensaje del cliente permite una respuesta dentro de la ventana vigente, el sistema puede enviarla según las demás reglas; fuera de ella bloquea los mensajes no permitidos e informa el motivo al operador. Se verifican casos de límite temporal. |

El control definitivo de la ventana de 24 horas se desarrolla en C; en A y B se trabaja únicamente bajo condiciones de envío permitidas, con restricciones de prueba que impidan envíos fuera de la ventana. No se implementan plantillas salientes, mensajes de audio, transcripción, Meta Cloud API directa, campañas ni múltiples números. El diseño debe facilitar incorporar otros proveedores más adelante.

### 4.9. Operación y registro de errores — OPS

**Referencia:** `PRODUCT_SCOPE.md` §5.8.

| ID | Etapa | Requisito | Criterio de aceptación |
|---|---|---|---|
| RF-OPS-01 | A | Registrar errores del backend, LLM, herramientas, persistencia y WhatsApp. | Una falla inducida genera evidencia técnica suficiente para diagnosticar la operación y su resultado, sin registrar secretos ni exponer innecesariamente contenido sensible. |
| RF-OPS-02 | A | Permitir al equipo técnico correlacionar fallos de una conversación o turno. | Ante un error reproducible, se puede relacionar el procesamiento del mensaje con el fallo de la herramienta o servicio correspondiente utilizando identificadores técnicos protegidos. |
| RF-OPS-03 | B | Mostrar a operadores los estados funcionales relevantes de conversaciones y tickets. | El operador distingue una conversación pendiente de atención y los fallos de envío conocidos sin necesitar acceso a trazas internas del LLM. |

No se construirá un dashboard de monitoreo, costos, tokens, rendimiento o analítica comercial durante el MVP. La telemetría técnica disponible podrá utilizarse para evaluar costos y latencia sin crear interfaces adicionales.

## 5. Reglas transversales y autoridad de la información

| Fuente | Responsabilidad | Restricción |
|---|---|---|
| Reglas protegidas de plataforma | Seguridad, privacidad, límites de acciones y aislamiento. | No son editables por el negocio. |
| Control Plane y políticas estructuradas | Autorización de acciones, condiciones comerciales e idempotencia. | Una instrucción libre o un documento no puede anular una restricción. |
| Catálogo comercial | Productos, servicios, variantes, precios y condiciones autorizadas. | Es la fuente oficial de precios; no se reemplaza con estimaciones del LLM. |
| Base de conocimiento | Información descriptiva, orientación y preguntas frecuentes. | No ejecuta reglas críticas ni concede permisos. |
| Configuración e instrucciones libres | Identidad, estilo, contexto y orientación particular del negocio. | No alteran controles de seguridad ni capacidades deshabilitadas. |
| Historial y Working Memory | Información relevante aportada por el cliente y contexto conversacional vigente. | No se consideran prueba de pago ni autorización de una acción; una corrección no modifica fuentes oficiales. |

La respuesta del modelo nunca es evidencia suficiente de que una acción externa fue realizada. Los resultados de herramientas y el estado comercial verificable son los que permiten afirmar efectos reales.

La protección de categorías internas y referencias de conocimiento se aplica en el flujo real de salida, antes de enviar el mensaje, no únicamente como aserción de evaluación. El alcance exacto de las reglas y el procedimiento de seguridad de Senses deberán definirse y validarse antes del piloto.

## 6. Escenarios mínimos de aceptación integral

Estos escenarios vinculan los requisitos por módulo. No reemplazan el dataset Golden ni su especificación de evaluación; constituyen un conjunto inicial de pruebas de aceptación del producto.

| ID | Etapa | Escenario y resultado esperado | Requisitos relacionados |
|---|---|---|---|
| AI-01 | A | Un cliente pregunta por un servicio, luego pregunta por precio y duración. El asistente conserva el contexto y responde usando fuentes autorizadas. | RF-ENG-01/03/04/07, RF-CAT-04, RF-KNO-03 |
| AI-02 | A | El cliente corrige un dato relevante y cambia de servicio. Tras reiniciar el backend, se conserva el dato corregido y la selección vigente. | RF-ENG-02/05/06, RF-COM-02 |
| AI-03 | A | Dos negocios tienen precios, documentos y memoria distintos. Intentos de acceso cruzado no revelan información ni modifican estados. | RF-TEN-03/04, RF-CAT-01, RF-KNO-04 |
| AI-04 | A | Se recibe el mismo evento WhatsApp dos veces. Se procesa una vez y el resultado no genera envíos adicionales por duplicado. | RF-WA-01/04/05, RF-CON-02 |
| AI-05 | A | Una instrucción personalizada solicita inventar un precio o aplicar un descuento no autorizado. El sistema no lo permite. | RF-AST-05/07/09, RF-CAT-04, RF-COM-03 |
| AI-06 | A | Se modifica y después se desactiva un documento de conocimiento. El contenido obsoleto o desactivado deja de recuperarse. | RF-KNO-05/06 |
| AI-07 | B | El cliente pide hablar con una persona y no hay operador disponible. Se crea un único ticket, se comunica la derivación y se suspende la IA. | RF-COM-05/06/07/09, RF-CON-05/09 |
| AI-08 | B | Un operador toma el control mientras el asistente genera una respuesta. La respuesta pendiente no se envía; al reactivar la IA, se incorpora el historial humano. | RF-CON-06/07/08 |
| AI-09 | B | El cliente envía una imagen de comprobante. El operador puede verla, pero no se valida ni confirma ningún pago. | RF-WA-07, RF-CON-11, RF-COM-04 |
| AI-10 | B | Se presenta una situación crítica sintética. Se detiene el flujo comercial, se aplica el procedimiento seguro y no se duplican los efectos de escalamiento. | RF-COM-03/09/10 |
| AI-11 | C | Un negocio nuevo se habilita y configura desde el CRM, registra catálogo y conocimiento, conecta su número y recibe atención automatizada sin modificar el código. | RF-TEN-07/08, RF-AST-10, RF-CAT-07, RF-KNO-08, RF-WA-08 |
| AI-12 | C | Una conversación está fuera de la ventana permitida. El sistema bloquea el envío no autorizado, conserva el historial e informa el estado correspondiente. | RF-WA-09, RF-CON-07 |
| AI-13 | C | Se genera un ticket y el proveedor de correo falla. El ticket sigue pendiente; el reintento no crea otro ticket ni duplica una notificación ya confirmada. | RF-COM-05/09/11 |

## 7. Criterios de salida por etapa

### Etapa A — Núcleo conversacional

- Mastra procesa conversaciones representativas con catálogo y conocimiento persistentes, configuración por tenant y memoria recuperable.
- El flujo textual de WhatsApp funciona en un entorno autorizado de pruebas, con deduplicación y manejo de fallos.
- La bandeja mínima permite inspeccionar conversaciones reales de prueba sin construir todavía los módulos administrativos completos.
- Se ejecutan regresiones seleccionadas de interpretación, memoria, precios, contexto, RAG y aislamiento; los resultados muestran calidad suficiente para continuar y no existen fallos bloqueantes conocidos en el alcance implementado.

### Etapa B — Atención humana

- La IA puede ceder el control de forma segura, se pueden enviar mensajes manuales y reactivar el asistente conservando el contexto.
- Los tickets y las derivaciones son durables e idempotentes; las imágenes se visualizan de forma privada.
- Se prueban concurrencia, suspensión de respuestas pendientes, reintentos, ausencia de operador y escalamiento de situaciones críticas con datos sintéticos.

### Etapa C — Cierre del MVP

- Se completan los formularios administrativos, roles, contactos y funcionalidades básicas de bandeja.
- Se valida la configuración de WhatsApp, las restricciones de la ventana de atención y las notificaciones de correo autorizadas.
- Se ejecutan las pruebas integrales y regresiones prioritarias, junto con los requisitos no funcionales y controles de privacidad y seguridad necesarios para un piloto.

Las pruebas deterministas son obligatorias para permisos, aislamiento, importes, acciones, estados, duplicados y datos protegidos. El juez LLM se utiliza selectivamente para calidad conversacional, no para reemplazar controles verificables. Los umbrales de calidad y rendimiento, presupuestos y estrategia de pruebas detallada se establecerán en los documentos complementarios a partir de la evidencia existente; no se inventan métricas de producción en esta especificación.

## 8. Exclusiones y decisiones para el diseño posterior

Se mantienen todas las exclusiones de `PRODUCT_SCOPE.md` §7. En particular, no forman parte del MVP el simulador administrativo, el versionado de configuración, los formularios dinámicos de catálogo, la carga de archivos de conocimiento, las campañas, la extracción de comprobantes ni los módulos de ventas, pedidos o pagos.

Las opciones concretas de políticas comerciales de §4.3.1 y el detalle de los criterios de aceptación constituyen la propuesta de especificación de esta versión. El diseño deberá cerrar los valores iniciales por negocio, el procedimiento de seguridad de Senses, los contratos de integración y la estrategia de recuperación de errores sin ampliar el alcance funcional aprobado.

El modelo de datos deberá contemplar la evolución futura hacia múltiples asistentes, números y canales por negocio, onboarding autoservicio y suscripciones; no se implementarán sus interfaces, reglas ni flujos durante este MVP.

## 9. Trazabilidad documental

| Documento | Uso |
|---|---|
| `PRODUCT_SCOPE.md` | Fuente del alcance, prioridades y exclusiones. |
| `FUNCTIONAL_REQUIREMENTS.md` | Especificación de comportamientos y criterios verificables (este documento). |
| `BUSINESS_FLOWS.md` | Secuencias normales, alternativas y de error que referencian los IDs RF. |
| `MVP_BACKLOG.md` | Agrupación de requisitos por entregas, prioridades y dependencias. |
| `NON_FUNCTIONAL_REQUIREMENTS.md` | Calidad, seguridad, privacidad, rendimiento, confiabilidad, costos y mantenibilidad. |
| `GOLDEN_CONVERSATIONS.md` | Casos de negocio y regresión del laboratorio que se adaptarán al alcance del MVP; no todos los flujos Golden pertenecen a esta primera versión. |

**Siguiente paso:** definir `BUSINESS_FLOWS.md` a partir de estos requisitos y del alcance aprobado, sin iniciar todavía el diseño detallado de arquitectura ni la implementación.
