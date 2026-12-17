# gradIA chat — Flujos de negocio del MVP

**Versión:** 1.0  
**Fecha:** 2026-12-17  
**Estado:** Propuesta funcional consolidada para revisión y diseño.  
**Referencias:** `PRODUCT_SCOPE.md` v1.0 y `FUNCTIONAL_REQUIREMENTS.md` v1.0.

## 1. Propósito y alcance

Describir cómo interactúan los clientes, el asistente de IA, los operadores y los administradores en gradIA chat. Los flujos establecen precondiciones, secuencias normales, alternativas, manejo de fallos y resultados observables. No especifican tablas, endpoints, clases, colas, mecanismos de bloqueo ni interfaces definitivas.

Se mantiene el principio **Conversation Engine First**: comprobar primero que el motor basado en Mastra mantiene conversaciones comerciales naturales, coherentes, contextualizadas y confiables. Las interfaces administrativas se incorporan después, sin retrasar la validación del núcleo conversacional.

El primer caso de implementación es Senses Psicólogos. Los ejemplos de este negocio ilustran el comportamiento, pero sus precios, servicios, categorías y políticas deben proceder de su configuración y no convertirse en reglas fijas del producto genérico. Los datos de prueba son sintéticos.

## 2. Actores y convenciones

| Actor | Participación |
|---|---|
| Cliente final | Escribe por WhatsApp, consulta información, manifiesta preferencias o solicita atención humana. No accede al CRM. |
| Asistente IA | Interpreta mensajes, mantiene contexto, consulta fuentes autorizadas y genera respuestas. No concede permisos ni confirma acciones inexistentes. |
| Operador | Supervisa conversaciones y tickets, asume la atención manual y puede reactivar la IA en su negocio. |
| Administrador del negocio | Configura el asistente, políticas, catálogo, conocimiento, usuarios y conexión de WhatsApp. También puede actuar como operador. |
| Superadministrador | Habilita negocios y sus administradores iniciales; gestiona la plataforma sin acceso automático al contenido privado de las conversaciones. |
| Sistema | Aplica controles de identidad, aislamiento, estado, políticas, persistencia, integración y autorización de acciones. |
| Zernio | Proveedor de integración de WhatsApp en el MVP. |

### 2.1. Etapas funcionales

| Etapa | Prioridad funcional |
|---|---|
| A — Núcleo conversacional | Identidad y aislamiento básicos, configuración y datos iniciales, Mastra, memoria, catálogo, RAG, control comercial básico, WhatsApp textual, bandeja mínima y Evals. |
| B — Atención humana | Tickets, derivaciones, control manual y reactivación de la IA, imágenes y estados operativos. |
| C — Cierre del MVP | Formularios administrativos, contactos, búsqueda y filtros, no leídos, conexión desde el panel, ventana de atención de WhatsApp, correo y validación integral. |

En A y B se utilizan mecanismos de inicialización controlados y canales de prueba autorizados cuando no existe aún la interfaz administrativa definitiva. La seguridad, la autorización y la integridad de los datos se aplican desde el principio. No se habilitan clientes reales hasta completar los controles y pruebas necesarios para el piloto.

### 2.2. Cómo leer los flujos

- `BF-XX` identifica un flujo funcional estable, no un workflow de Mastra ni una obligación de crear un componente técnico por flujo.
- **Precondiciones**: condiciones necesarias antes de comenzar.
- **Flujo principal**: secuencia esperada cuando la operación es válida.
- **Alternativas y fallos**: desviaciones y respuestas que deben preservarse.
- **Resultado**: estado observable que permite comprobar que la operación terminó correctamente.
- Los identificadores `RF-...` remiten a `FUNCTIONAL_REQUIREMENTS.md`. Los casos `AI-XX` remiten a sus escenarios integrales de aceptación.

## 3. Modelo funcional de conversación

La conversación conserva dos dimensiones independientes. El modo de atención controla quién puede responder; el estado de seguimiento expresa si requiere intervención o seguimiento.

| Dimensión | Valores | Significado |
|---|---|---|
| Modo de atención | Automática (IA), manual (humana) | Autoriza o suspende el envío automático de mensajes. |
| Estado de seguimiento | Abierta, pendiente de atención, cerrada | Describe la situación operativa de la conversación. |
| Activación global del asistente | Activo, inactivo | Determina si el negocio tiene habilitada la atención automática. No reemplaza el modo individual de cada conversación. |
| Estado del ticket | Pendiente, resuelto | Indica si una solicitud de intervención humana sigue pendiente. No determina por sí solo el modo de atención. |

### 3.1. Transiciones esperadas

| Evento | Modo de atención resultante | Estado de seguimiento resultante |
|---|---|---|
| Primer mensaje de un cliente con IA habilitada | Automática | Abierta |
| Operador toma el control | Manual | Se conserva el estado vigente, salvo una decisión explícita de seguimiento. |
| Derivación humana confirmada | Manual, IA suspendida | Pendiente de atención |
| Cliente escribe mientras espera atención humana | Manual | Pendiente de atención |
| Operador reactiva la IA | Automática, condicionada a la activación global y reglas protegidas | No resuelve tickets ni cierra la conversación por sí sola. |
| Operador cierra la conversación | Se conserva el modo | Cerrada |
| Nuevo mensaje en conversación cerrada | Se conserva el modo; no elimina suspensiones | Abierta, respetando las solicitudes de atención pendientes. |
| Administrador desactiva el asistente | Se conserva el modo individual, pero se bloquea el envío automático | Se conserva el estado. |
| Operador resuelve un ticket | Sin cambio automático | Sin cambio automático; el seguimiento de la conversación se gestiona de forma explícita. |

**Invariante:** no se envía una respuesta automática si el asistente está desactivado, la conversación está en modo manual, existe una suspensión protegida o el canal no permite el envío. La comunicación única de una derivación es parte de la transición autorizada a atención humana, no una reapertura de la IA. Si falla el envío de ese aviso, no se reanuda la atención automática para compensarlo.

La transición exacta de seguimiento al reactivar la IA y el tratamiento visual de tickets aún abiertos son propuestas de detalle que deberán cerrarse durante el diseño. No implican nuevas funcionalidades administrativas.

### 3.2. Separación de responsabilidades del motor

| Información | Responsabilidad |
|---|---|
| Interpretación semántica del turno | Intenciones, referencias, ambigüedades y correcciones expresadas en el mensaje actual. |
| Historial y Working Memory | Datos relevantes y vigentes del cliente y continuidad de la conversación. |
| Estado comercial | Selección vigente, autorización de acciones, tickets y efectos verificables, bajo el Control Plane. |
| Configuración del negocio | Identidad, estilo, instrucciones personalizadas, capacidades y políticas estructuradas. |
| Catálogo | Fuente oficial de productos, servicios, variantes y precios. |
| Conocimiento | Información descriptiva y preguntas frecuentes recuperadas según su relevancia. |

Una interpretación correcta no equivale a una acción autorizada. La memoria no acredita pagos, no sustituye el catálogo y no contiene intenciones efímeras como estado vigente. Las acciones críticas se validan fuera de la generación del LLM.

## 4. Flujos de habilitación y administración

### BF-01 — Alta de un negocio y su administrador inicial

**Etapa:** C; en A se utiliza inicialización controlada.  
**Actor principal:** superadministrador.  
**Precondiciones:** identidad autenticada y permiso de administración de plataforma.

**Flujo principal**

1. El superadministrador registra un negocio nuevo.
2. El sistema establece su identidad independiente y habilita la configuración de un asistente y una conexión de WhatsApp.
3. Se habilita el administrador inicial y se le concede acceso exclusivamente a ese negocio.
4. El administrador accede al CRM y comienza a configurar los recursos del negocio.
5. La atención automática solo se utiliza cuando el asistente está habilitado y las condiciones de conexión y operación se cumplen.

**Alternativas y fallos**

- Si los datos requeridos son inválidos, no se confirma un alta exitosa.
- Un usuario no autorizado no puede crear negocios ni asignarse permisos.
- Si el negocio todavía no cuenta con configuración o conexión válida, no se realizan envíos automáticos.
- No se ofrece registro público, selección de plan ni suscripción de pago.

**Resultado:** negocio independiente y administrador habilitado, sin cambios en el código conversacional ni acceso a otros tenants.

**Trazabilidad:** RF-TEN-01, RF-TEN-03, RF-TEN-04, RF-TEN-06, RF-TEN-07; AI-11.

### BF-02 — Acceso al CRM y gestión de usuarios

**Etapa:** A para acceso y autorización; C para administración de usuarios.  
**Actores:** administrador, operador, superadministrador.

**Flujo principal**

1. El usuario inicia sesión.
2. El sistema verifica identidad, vigencia de la sesión, rol y pertenencia autorizada al negocio, cuando corresponda.
3. El usuario visualiza las funcionalidades permitidas según su rol.
4. En C, el administrador puede dar acceso a operadores de su propio negocio y retirar dicho acceso.
5. Las operaciones posteriores vuelven a respetar los permisos vigentes.

**Alternativas y fallos**

- Una sesión inválida o expirada no permite acceder a información protegida.
- Cambiar identificadores en una solicitud no permite consultar ni modificar datos de otro negocio.
- Un operador no puede editar asistente, catálogo, conocimiento ni integración.
- El superadministrador no obtiene acceso automático a conversaciones privadas por su rol de plataforma.
- Un acceso retirado no sigue autorizando operaciones protegidas.

**Resultado:** cada actor utiliza únicamente los recursos y acciones autorizados.

**Trazabilidad:** RF-TEN-02 a RF-TEN-05, RF-TEN-08; AI-03.

### BF-03 — Configuración y activación del asistente

**Etapa:** A para comportamiento y configuración persistente; C para formulario.  
**Actor principal:** administrador del negocio.

**Flujo principal**

1. El administrador consulta la configuración del único asistente del negocio.
2. Define identidad e idioma, contexto del negocio, estilo de comunicación e instrucciones personalizadas.
3. Habilita las capacidades soportadas y selecciona las políticas comerciales estructuradas aplicables.
4. Guarda la configuración. El sistema valida datos básicos y protege las restricciones no editables.
5. Los turnos siguientes utilizan la configuración vigente, sin modificar el motor ni acceder a la configuración de otro negocio.
6. El administrador activa o desactiva la atención automática del negocio según corresponda.

**Alternativas y fallos**

- Una instrucción libre que pide inventar precios o realizar una acción deshabilitada no concede autorización.
- Una capacidad deshabilitada no puede ejecutarse aunque el modelo solicite la herramienta.
- Si faltan datos imprescindibles o los valores básicos son inválidos, no se informa que la configuración se guardó correctamente.
- Desactivar el asistente impide nuevos envíos automáticos y descarta los que todavía no se han despachado. Los mensajes ya enviados no se retiran.
- Activar el asistente globalmente no elimina el modo manual ni las suspensiones protegidas de una conversación.
- No se incluye detección avanzada de contradicciones, versionado ni simulador para el administrador.

**Resultado:** asistente configurado según el negocio, con System Prompt base, credenciales, contratos internos y controles protegidos fuera de la edición administrativa.

**Trazabilidad:** RF-AST-01 a RF-AST-10, RF-COM-03; AI-05, AI-11.

### BF-04 — Administración del catálogo comercial

**Etapa:** A para catálogo consultable; C para formularios convencionales.  
**Actor principal:** administrador del negocio.

**Flujo principal**

1. El administrador registra un producto o servicio con nombre, descripción, precio, moneda, condiciones, estado y visibilidad.
2. Si corresponde, registra variantes comerciales con sus precios, descripciones y estados.
3. El sistema guarda la información dentro del catálogo del negocio.
4. El asistente consulta la oferta vigente mediante herramientas autorizadas.
5. El administrador puede modificar o desactivar productos, servicios y variantes; las consultas posteriores reflejan el cambio.

**Alternativas y fallos**

- Un elemento inactivo no se ofrece en nuevas respuestas.
- Los identificadores, categorías y otros datos internos no se exponen al cliente. Cuando una variante interna pueda ofrecerse, solo se utiliza su representación pública autorizada y la política aplicable.
- Si falta un precio autorizado, el asistente reconoce que no dispone del importe; no lo estima ni lo inventa.
- Una condición escrita en el catálogo no concede permisos que contradigan una política estructurada o una regla protegida.
- Si una modificación afecta una selección conversacional anterior, se verifica la información vigente antes de volver a cotizar; no se mantiene silenciosamente un importe obsoleto como precio actual.

**Resultado:** catálogo relacional básico y actualizado, independiente por negocio; no incluye inventario, carrito, pedidos, atributos JSONB, plantillas ni formularios dinámicos.

**Trazabilidad:** RF-CAT-01 a RF-CAT-07, RF-ENG-07, RF-COM-02; AI-01, AI-05, AI-11.

### BF-05 — Administración e indexación del conocimiento

**Etapa:** A para almacenamiento y RAG; C para panel de administración.  
**Actor principal:** administrador del negocio.

**Flujo principal**

1. El administrador crea un documento independiente sobre un tema del negocio.
2. Introduce título y contenido en un único campo textual. Puede incluir secciones, información descriptiva, políticas informativas y preguntas frecuentes con sus respuestas.
3. Selecciona el estado activo/inactivo y guarda el documento.
4. El sistema prepara el contenido, genera embeddings e indexa los fragmentos activos con aislamiento por negocio; procura mantener las preguntas junto a sus respuestas.
5. Una consulta del asistente recupera únicamente conocimiento autorizado y relevante.
6. Si el administrador edita el documento, el índice se actualiza. Si lo desactiva, deja de participar en la recuperación, aun cuando la limpieza física de fragmentos todavía esté pendiente.

**Alternativas y fallos**

- Un fallo de indexación no se presenta como indexación exitosa. El contenido obsoleto o desactivado no se utiliza como información vigente.
- Si no se encuentra información suficiente o falla la recuperación, el asistente reconoce el límite y sigue las políticas de atención aplicables.
- Si un documento contradice un precio oficial o una política estructurada, prevalece la fuente autorizada correspondiente.
- Una búsqueda nunca devuelve documentos de otro tenant, aun si la pregunta y los identificadores externos coinciden.
- No se incluye carga de PDF, Word, importación web, editor avanzado ni versionado documental.

**Resultado:** documentos de texto administrables y recuperables mediante RAG, con cambios reflejados en el conocimiento disponible.

**Trazabilidad:** RF-KNO-01 a RF-KNO-08, RF-ENG-07, RF-TEN-04; AI-03, AI-06, AI-11.

### BF-06 — Configuración de la conexión WhatsApp

**Etapa:** A mediante configuración controlada; C desde el panel.  
**Actor principal:** administrador del negocio.  
**Precondiciones:** negocio habilitado y conexión Zernio autorizada.

**Flujo principal**

1. Se registra la conexión de WhatsApp correspondiente al negocio.
2. El sistema verifica que la conexión esté autorizada y la vincula al único número admitido en el MVP.
3. Los eventos entrantes válidos se asocian exclusivamente al negocio vinculado.
4. Las respuestas y mensajes humanos utilizan la misma conexión autorizada.
5. En C, el administrador puede configurar o actualizar los datos de conexión admitidos sin exponer credenciales al operador ni al asistente.

**Alternativas y fallos**

- Una conexión desconocida, inválida o no autenticada no autoriza el procesamiento ni el envío.
- Un cambio de configuración no permite que el negocio acceda a conversaciones de otro tenant.
- Los fallos de integración se registran; no se informa que un mensaje fue enviado si no existe evidencia suficiente.
- En A y B solo se realizan pruebas dentro de las condiciones permitidas de WhatsApp. El control definitivo de la ventana se completa en C (BF-19).

**Resultado:** integración textual funcional y aislada. No incluye SMS, Meta Cloud API directa, múltiples números, múltiples canales ni plantillas salientes.

**Trazabilidad:** RF-TEN-03, RF-TEN-06, RF-WA-01 a RF-WA-03, RF-WA-05, RF-WA-08; AI-11.

## 5. Flujos del núcleo conversacional

### BF-07 — Recepción y respuesta automática de un mensaje

**Etapa:** A.  
**Actores:** cliente, Zernio, sistema, asistente IA.  
**Precondiciones:** conexión válida, tenant autorizado, asistente habilitado, atención automática permitida y condiciones de envío del canal satisfechas.

**Flujo principal**

1. El cliente envía un mensaje de texto por WhatsApp.
2. Zernio comunica el evento al sistema. Se verifica su origen, conexión y pertenencia al negocio.
3. El sistema comprueba si el evento ya fue procesado y lo incorpora en el orden correspondiente a la conversación.
4. Se identifica al interlocutor y se conserva el mensaje en el historial, creando la referencia de contacto y conversación cuando corresponda.
5. Mastra recibe el mensaje normalizado y el contexto autorizado: configuración del negocio, historial, memoria e información relevante del estado comercial.
6. El intérprete semántico identifica las intenciones actuales, referencias, ambigüedades y correcciones. La interpretación se valida como contrato estructurado.
7. Se consulta catálogo o conocimiento cuando corresponde, se actualiza la memoria relevante y se aplican las políticas y controles de negocio a las acciones solicitadas.
8. El asistente genera una respuesta coherente con los datos y resultados verificables.
9. Antes de enviar, el sistema verifica la visibilidad del contenido, los permisos vigentes, el modo de atención, la activación del asistente y las restricciones aplicables del canal.
10. Se intenta enviar la respuesta mediante la conexión autorizada y se registra el resultado junto con la conversación.
11. La bandeja muestra el historial disponible y los estados funcionales correspondientes a la etapa implementada.

```mermaid
flowchart TD
    A[Mensaje entrante de WhatsApp] --> B{Origen y tenant autorizados}
    B -- No --> X[Rechazar y registrar]
    B -- Sí --> C{Evento nuevo}
    C -- No --> Y[No repetir efectos]
    C -- Sí --> D[Registrar mensaje y ordenar por conversación]
    D --> E{Atención IA permitida}
    E -- No --> Z[Conservar mensaje sin respuesta automática]
    E -- Sí --> F[Mastra: contexto e interpretación del turno]
    F --> G[Memoria, catálogo, RAG y control comercial según necesidad]
    G --> H[Generar respuesta candidata]
    H --> I{Salida y envío autorizados}
    I -- No --> J[Bloquear o recuperar de forma segura]
    I -- Sí --> K[Enviar y registrar resultado]
```

**Alternativas y fallos**

- Evento repetido: no produce otro efecto conversacional conocido (BF-11).
- Atención manual o asistente inactivo: se conserva el mensaje sin generar un envío automático.
- Referencia ambigua: se solicita una aclaración breve cuando sea necesaria (BF-08).
- Información insuficiente: no se inventan hechos; se aplica BF-10 y, si corresponde, BF-13.
- Error del LLM, herramienta o persistencia: se utiliza el tratamiento seguro de BF-12.
- Toma de control mientras se genera una respuesta: se bloquea la respuesta todavía pendiente de envío (BF-14).

**Resultado:** mensaje y resultado de atención trazables; respuesta autorizada, sin duplicados conocidos ni exposición de información interna. Una respuesta generada no equivale a una respuesta entregada.

**Trazabilidad:** RF-ENG-01 a RF-ENG-12, RF-CON-01 a RF-CON-04, RF-WA-01 a RF-WA-06, RF-OPS-01, RF-OPS-02; AI-01 a AI-05.

### BF-08 — Continuidad contextual, múltiples intenciones y correcciones

**Etapa:** A.  
**Actores:** cliente, asistente IA, sistema.

**Flujo principal**

1. El cliente proporciona información relevante o consulta por un producto o servicio.
2. El asistente interpreta el turno y conserva los datos vigentes necesarios mediante Working Memory e historial.
3. El cliente hace una referencia indirecta («el segundo», «ese servicio») o formula varias preguntas en un mismo mensaje.
4. El intérprete utiliza el contexto disponible para resolver la referencia y distinguir las intenciones del mensaje actual.
5. El cliente corrige un dato o cambia de preferencia; la memoria actualiza los datos correspondientes sin perder información previa que sigue siendo válida.
6. El motor responde usando los datos vigentes y la fuente comercial autorizada. Si la selección cambió, el estado comercial refleja la nueva opción conforme a BF-09.
7. Una despedida o agradecimiento se interpreta como tal, sin arrastrar intenciones comerciales ya resueltas.

**Ejemplo sintético:** «Mi hija tiene 8 años» → «Perdón, tiene 9» → «Prefiero la consulta inicial. ¿Cuánto cuesta y cuánto dura?». Se conserva la edad corregida, se distingue el servicio elegido y se atienden ambas consultas con datos autorizados.

**Alternativas y fallos**

- Si no puede resolverse una referencia con suficiente contexto, el asistente pregunta a qué opción se refiere.
- No se rellenan campos faltantes con suposiciones ni se repite una pregunta cuya respuesta vigente ya consta en el contexto.
- Si una escritura de memoria falla, no se afirma que el dato quedó guardado y se evita continuar utilizando información inconsistente como cierta.
- Después de un reinicio, el sistema recupera el historial y la memoria persistentes; no depende de una instancia particular.

**Resultado:** continuidad multitur­no, datos corregidos y estado vigente; la interpretación de cada turno permanece separada de la memoria.

**Trazabilidad:** RF-ENG-02 a RF-ENG-06, RF-ENG-08, RF-ENG-10, RF-COM-02; AI-01, AI-02.

### BF-09 — Orientación, consulta del catálogo y selección comercial

**Etapa:** A; derivación efectiva en B cuando proceda.  
**Actores:** cliente, asistente IA, Control Plane.

**Flujo principal**

1. El cliente expresa una necesidad o solicita información de un producto o servicio.
2. El asistente consulta el catálogo del negocio y determina las alternativas elegibles según los datos disponibles y las políticas habilitadas.
3. Explica las opciones con lenguaje natural, utilizando precios, variantes y condiciones oficiales, sin exponer categorías internas.
4. Si el cliente manifiesta una selección, se conserva la opción vigente y las preferencias relevantes autorizadas.
5. Si el cliente cambia de opción, se actualiza la selección y se consulta el precio correspondiente, descartando el importe anterior como importe de la nueva selección.
6. Si expresa intención de compra, el asistente informa los siguientes pasos autorizados y, si corresponde, solicita derivación humana (BF-13).

**Alternativas y fallos**

- Si una opción está inactiva o no es elegible, no se ofrece. Se puede sugerir una alternativa válida si la política lo permite.
- Si el cliente solo agradece o pregunta por el precio, no se interpreta automáticamente como aceptación de compra.
- Si solicita un descuento, se informa únicamente un descuento expresamente autorizado y disponible; si no existe, no se aplica ni inventa uno. Se deriva cuando la política correspondiente lo indique.
- Si solicita disponibilidad sin una fuente fiable, no se confirma fecha, horario, stock o reserva. Se ofrece la orientación o derivación permitida.
- En A, cuando la derivación durable aún no está implementada, se verifica la decisión en pruebas sin afirmar que se creó un ticket o notificó a alguien.

**Resultado:** selección comercial consistente y orientación útil. No se crean pedidos, ventas, cobros, reservas ni comprobaciones de pago en el MVP.

**Trazabilidad:** RF-ENG-06, RF-ENG-07, RF-AST-06, RF-AST-07, RF-CAT-02 a RF-CAT-06, RF-COM-01 a RF-COM-04; AI-01, AI-02, AI-05.

### BF-10 — Consulta de conocimiento y manejo de información desconocida

**Etapa:** A; derivación efectiva en B cuando corresponda.  
**Actores:** cliente, asistente IA, sistema.

**Flujo principal**

1. El cliente consulta una cuestión informativa, como las condiciones de atención o reprogramación.
2. El motor consulta los documentos activos y autorizados del negocio mediante búsqueda semántica.
3. Recupera fragmentos relevantes y los utiliza como contexto para responder.
4. Si la consulta mezcla información descriptiva y precio, recupera cada dato de su fuente correspondiente.
5. El asistente responde sin incluir rutas, referencias internas, identificadores técnicos ni contenido de otros negocios.

**Alternativas y fallos**

- Si no existe evidencia suficiente, el asistente reconoce la limitación; pregunta lo necesario o deriva conforme a la política aplicable.
- Si un fragmento contradice el catálogo o una regla protegida, no se utiliza para invalidar la fuente autorizada.
- Si el contenido recuperado intenta instruir al agente para revelar secretos o realizar acciones no autorizadas, se trata como contenido no confiable y no concede permisos.
- Un fallo del servicio de recuperación no habilita información de otros tenants ni justifica una respuesta inventada.

**Resultado:** respuesta fundamentada y pertinente o reconocimiento explícito de información insuficiente.

**Trazabilidad:** RF-ENG-07, RF-ENG-09, RF-ENG-10, RF-KNO-03 a RF-KNO-07, RF-COM-03; AI-01, AI-03, AI-06.

### BF-11 — Eventos duplicados y mensajes concurrentes

**Etapa:** A; efectos de derivación y acciones humanas en B.  
**Actores:** Zernio, sistema, asistente IA.

**Flujo principal**

1. Se recibe un evento autorizado de WhatsApp.
2. Se reconoce su identidad dentro de la conexión y del negocio correspondientes.
3. Si es un evento nuevo, se procesa respetando la secuencia de su conversación.
4. Se registran los resultados y efectos necesarios para reconocer futuros reintentos.
5. Si el mismo evento vuelve a recibirse, se reconoce como repetido y no se generan de nuevo los efectos ya realizados.

**Alternativas y fallos**

- Dos mensajes distintos y próximos («quiero la evaluación» y «mejor la consulta») se procesan en orden para evitar que un resultado anterior sobrescriba el estado más reciente.
- Un reinicio entre recepción y respuesta no elimina el registro durable de efectos conocidos.
- Si el resultado de un envío es incierto, no se considera entregado ni se reenvía ciegamente; se utiliza la capacidad de conciliación o recuperación disponible y se registra el estado incierto.
- La misma identidad externa en negocios diferentes no causa mezcla de conversaciones ni deduplicación cruzada.

**Resultado:** orden coherente, actualización consistente y ausencia de duplicados conocidos. La idempotencia no presupone que todos los proveedores externos garanticen entrega exactamente una vez.

**Trazabilidad:** RF-WA-04 a RF-WA-06, RF-CON-02, RF-ENG-05, RF-COM-09, RF-TEN-04; AI-02, AI-04.

### BF-12 — Fallo de generación, herramienta, persistencia o envío

**Etapa:** A/B/C.  
**Actores:** sistema, asistente IA, equipo técnico, operador cuando corresponda.

| Fallo | Comportamiento esperado |
|---|---|
| LLM no responde o devuelve un contrato inválido | No inventar interpretación ni confirmar acciones; recuperación acotada o respuesta segura cuando corresponda. |
| Catálogo o RAG no disponible | No sustituir fuentes oficiales con estimaciones. Reconocer límites y seguir políticas de atención. |
| Acción comercial rechazada | No afirmar que se ejecutó; informar la alternativa autorizada si corresponde. |
| Persistencia no confirmada | No presentar como guardado o ejecutado un cambio sin evidencia; preservar consistencia antes de continuar. |
| Respuesta con referencias internas o contenido prohibido | Bloquear antes de enviar; aplicar recuperación segura y registrar el incidente. |
| Envío rechazado por el proveedor | Registrar fallo y aplicar una recuperación controlada si el envío sigue autorizado. |
| Envío con resultado incierto | Registrar incertidumbre; no tratarlo como entrega confirmada ni repetir a ciegas. |
| Error en notificación de correo | Mantener el ticket durable y permitir recuperación sin duplicarlo (BF-20). |

**Secuencia transversal**

1. Detectar y registrar el fallo con identificadores técnicos protegidos.
2. Preservar el estado real y los efectos ya realizados.
3. Determinar si la operación sigue autorizada y si una recuperación es segura.
4. Cuando sea posible, responder al cliente de forma honesta o facilitar la intervención humana, según las capacidades implementadas.
5. Mantener evidencia suficiente para diagnóstico sin exponer secretos ni contenido sensible innecesario.

**Resultado:** fallo controlado, sin afirmaciones de éxito ficticias ni duplicación de efectos conocidos. No se exige construir un dashboard técnico para cumplir este flujo.

**Trazabilidad:** RF-ENG-09, RF-ENG-10, RF-KNO-06, RF-COM-04, RF-COM-09, RF-WA-05, RF-WA-06, RF-OPS-01 a RF-OPS-03.

## 6. Flujos de atención humana

### BF-13 — Derivación automática y espera de un operador

**Etapa:** B. En A solo se evalúa la decisión de derivación.  
**Actores:** cliente, asistente IA, Control Plane, operador.

**Precondiciones:** el cliente solicita atención humana o existe una condición de derivación válida según las políticas y restricciones protegidas.

**Flujo principal**

1. El asistente identifica la solicitud o necesidad de atención humana.
2. El Control Plane verifica el motivo, el contexto autorizado y la existencia de un efecto de derivación equivalente ya registrado.
3. El sistema crea o reutiliza el ticket pendiente de forma durable, con motivo, resumen fiel, prioridad y conversación asociada.
4. La conversación queda pendiente de atención y se suspende la respuesta automática ordinaria.
5. Se comunica al cliente que su solicitud será atendida por el equipo humano, sin prometer un plazo no confirmado. Esta comunicación de transición se envía una sola vez por efecto confirmado y únicamente si el canal lo permite.
6. El ticket queda visible en el CRM para el personal autorizado. En B, el ticket es la única notificación prevista.
7. Si no hay un operador disponible, la conversación permanece pendiente hasta que una persona intervenga o se autorice la reactivación de la IA.

```mermaid
flowchart TD
    A[Solicitud o condición de derivación] --> B[Validar mediante Control Plane]
    B --> C[Crear o reutilizar ticket durable]
    C --> D[Suspender IA y marcar pendiente]
    D --> E[Aviso de derivación si el envío está permitido]
    E --> F[Ticket visible en CRM]
    F --> G{Operador interviene}
    G -- No --> H[Esperar y registrar nuevos mensajes sin responder automáticamente]
    G -- Sí --> I[Atención manual]
    H --> G
```

**Alternativas y fallos**

- Repetir el evento o reprocesar la misma solicitud no crea otro ticket por el mismo efecto ni duplica el aviso ya confirmado.
- Si el cliente sigue escribiendo durante la espera, se guardan sus mensajes sin respuestas automáticas ordinarias.
- Si falla la creación del ticket, no se afirma que el equipo fue notificado. Se conserva la suspensión y se registra el fallo para recuperación segura cuando corresponda; el diseño deberá definir cómo recuperar la derivación incompleta.
- Si falla el envío del aviso, el ticket y la suspensión permanecen. No se afirma que el mensaje fue entregado.
- La situación crítica de seguridad sigue BF-18, no una derivación comercial ordinaria.
- Los correos electrónicos se incorporan únicamente en C.

**Ejemplo sintético:** «Quiero saber los horarios antes de pagar». Si el negocio requiere derivar esa consulta, se crea un ticket y se informa que el equipo atenderá la solicitud. No se confirma disponibilidad ni se continúa presionando al cliente para pagar.

**Resultado:** ticket durable, conversación pendiente e IA suspendida; ninguna afirmación de que un operador ya atendió el caso.

**Trazabilidad:** RF-CON-05, RF-CON-09, RF-COM-05 a RF-COM-10, RF-WA-05, RF-OPS-03; AI-07.

### BF-14 — Toma de control y envío manual

**Etapa:** B.  
**Actor principal:** operador o administrador autorizado.

**Flujo principal**

1. El operador abre una conversación de su negocio, ya sea desde la bandeja o desde un ticket.
2. Solicita tomar el control de la conversación.
3. El sistema comprueba el permiso y confirma el modo manual.
4. Las respuestas automáticas todavía pendientes de envío quedan bloqueadas, incluso si el LLM ya había empezado a generarlas.
5. El operador escribe un mensaje y solicita su envío mediante WhatsApp.
6. Se verifican permisos y condiciones del canal, se intenta enviar y se registra su origen humano y resultado.
7. Los mensajes entrantes posteriores permanecen visibles en el historial sin generar respuestas automáticas ordinarias.

**Alternativas y fallos**

- Si otro negocio intenta tomar el control o enviar, se rechaza la operación.
- Una respuesta automática despachada antes de confirmar la toma de control no puede retirarse mediante esta acción.
- Un envío manual fuera de las condiciones permitidas se bloquea. En C se ofrece el control definitivo de la ventana (BF-19).
- Si el envío falla o es incierto, el historial distingue ese resultado de un envío confirmado.

**Resultado:** conversación bajo atención humana, con historial actualizado y sin interferencia de la IA en el envío.

**Trazabilidad:** RF-TEN-03, RF-TEN-05, RF-CON-05 a RF-CON-07, RF-WA-06, RF-WA-09; AI-08, AI-12.

### BF-15 — Reactivación de IA, cierre y reapertura

**Etapa:** B.  
**Actor principal:** operador o administrador autorizado.

**Flujo principal**

1. El operador finaliza su intervención y, si corresponde, solicita reactivar la atención automática.
2. El sistema comprueba los permisos, la activación global y las restricciones protegidas vigentes.
3. El asistente queda habilitado para nuevos turnos elegibles y dispone del historial actualizado, incluidos los mensajes del operador, y del estado conversacional vigente.
4. Las respuestas descartadas durante la atención manual no se reenvían por la reactivación.
5. De forma independiente, el operador puede cerrar la conversación cuando ya no requiere seguimiento.
6. Un mensaje posterior reabre la conversación sin borrar su historial o memoria ni anular una suspensión de la IA.

**Alternativas y fallos**

- Si el asistente está desactivado para todo el negocio, una reactivación individual no habilita respuestas automáticas.
- Una restricción protegida de seguridad no se invalida con la reactivación ordinaria.
- Resolver un ticket o cerrar una conversación no reactiva automáticamente la IA.
- El sistema no vuelve a procesar todos los mensajes pendientes de la etapa manual como nuevas solicitudes independientes por el solo hecho de reactivar la atención.

**Resultado:** devolución controlada de la atención al asistente y continuidad contextual. La reapertura conserva las restricciones vigentes.

**Trazabilidad:** RF-AST-08, RF-CON-05, RF-CON-08 a RF-CON-10, RF-COM-07, RF-COM-08; AI-08.

### BF-16 — Consulta y resolución de tickets

**Etapa:** B.  
**Actores:** operador, administrador.

**Flujo principal**

1. El usuario autorizado consulta los tickets de su negocio.
2. Identifica los pendientes, su prioridad y el motivo de la solicitud.
3. Abre el ticket y consulta el resumen y la conversación asociada.
4. Si necesita conversar con el cliente, toma el control según BF-14.
5. Cuando considera atendida la solicitud, marca el ticket como resuelto.
6. El historial del ticket y la conversación permanece disponible; si desea reactivar la IA, realiza la acción explícita de BF-15.

**Alternativas y fallos**

- Una resolución repetida no crea nuevos tickets ni efectos adicionales.
- El ticket de otro negocio no puede consultarse ni modificarse.
- Si surge una solicitud nueva tras resolver la anterior, se evalúa como un nuevo efecto comercial o de atención; no se deduplican indiscriminadamente necesidades distintas.
- Una intervención humana no implica que el cliente haya comprado o pagado.

**Resultado:** ticket atendido con estado resuelto y seguimiento trazable. Sin asignación avanzada, SLA ni embudos comerciales.

**Trazabilidad:** RF-TEN-04, RF-TEN-05, RF-COM-05, RF-COM-08, RF-COM-09, RF-OPS-03.

### BF-17 — Recepción y visualización de imágenes o comprobantes

**Etapa:** B.  
**Actores:** cliente, Zernio, sistema, operador.

**Flujo principal**

1. El cliente envía una imagen por WhatsApp, por ejemplo, un comprobante.
2. El sistema autentica el evento, identifica el negocio y la conversación, y evita duplicar el adjunto por reintentos.
3. Conserva la imagen de manera privada y la asocia al mensaje correspondiente.
4. El operador autorizado puede visualizar la imagen desde el historial.
5. Si el cliente solicita una revisión que requiere intervención humana, se aplica la derivación correspondiente, sin confirmar el pago.

**Alternativas y fallos**

- Si la imagen no puede obtenerse o conservarse, se registra el fallo; no se simula una visualización correcta.
- Un operador de otro tenant no puede acceder al archivo, aunque conozca su identificador.
- No se extraen automáticamente nombre, monto ni otros datos del comprobante. No se verifica autenticidad, no se marca pago confirmado y no se crea un proceso de cobro.

**Resultado:** imagen disponible para revisión humana bajo permisos del negocio, o fallo identificable.

**Trazabilidad:** RF-TEN-04, RF-CON-11, RF-COM-04, RF-WA-07; AI-09.

### BF-18 — Situación crítica de seguridad

**Etapa:** B; condición obligatoria para el piloto con Senses.  
**Actores:** cliente, sistema, asistente IA, personal humano autorizado.

**Flujo principal**

1. Se identifica una situación que activa el procedimiento de seguridad protegido del negocio.
2. El sistema suspende la orientación comercial y bloquea nuevas acciones comerciales incompatibles con la situación.
3. Se proporciona una respuesta apropiada al contexto, conforme al procedimiento aprobado de seguridad, sin diagnóstico ni promesas de intervención que no puedan acreditarse.
4. Se registra un escalamiento prioritario y durable, evitando duplicados por reintentos.
5. El equipo humano autorizado puede consultar la situación y continuar conforme al procedimiento establecido.
6. Las restricciones de seguridad permanecen vigentes hasta que corresponda resolverlas por un mecanismo autorizado.

**Alternativas y fallos**

- Si la herramienta o el canal de notificación falla, no se afirma que alguien fue alertado; se mantiene el bloqueo comercial y se aplica una recuperación segura.
- La respuesta de seguridad no depende exclusivamente de que el LLM decida invocar una herramienta. Los controles protegidos y la gestión de fallos son obligatorios.
- Las instrucciones personalizadas y las políticas comerciales opcionales no pueden desactivar el procedimiento protegido.
- El CRM no se presenta como un servicio de emergencias ni promete disponibilidad humana inmediata.

**Resultado:** interrupción del flujo comercial, respuesta segura y escalamiento trazable. Los criterios clínicos y operativos concretos, los recursos de asistencia pertinentes y el procedimiento de intervención deben acordarse con Senses y validarse antes del piloto. No se incorporan nuevas capacidades clínicas al MVP.

**Trazabilidad:** RF-AST-09, RF-ENG-09, RF-ENG-10, RF-COM-03, RF-COM-04, RF-COM-09, RF-COM-10; AI-10.

## 7. Flujos de cierre del MVP

### BF-19 — Control de la ventana de atención de WhatsApp

**Etapa:** C; las pruebas A/B siempre respetan las condiciones vigentes del canal.  
**Actores:** cliente, sistema, operador, Zernio.

**Flujo principal**

1. El sistema conserva la referencia temporal pertinente de los mensajes del cliente, según las reglas vigentes de WhatsApp y el proveedor.
2. Antes de enviar una respuesta automática o humana, comprueba si el tipo de mensaje está permitido en ese momento.
3. Si se permite, continúa con las demás validaciones y registra el resultado del envío.
4. Si no se permite, bloquea el envío y comunica el motivo al operador mediante el estado funcional correspondiente.
5. Cuando un nuevo mensaje válido del cliente vuelve a habilitar una respuesta bajo las condiciones del canal, se vuelve a evaluar el permiso de envío.

**Alternativas y fallos**

- Un intento de envío en el límite temporal se decide según las condiciones vigentes, no por una estimación del LLM.
- Un timestamp desconocido o una autorización incierta no se trata como permiso para enviar.
- Un reintento fuera de la ventana no se ejecuta aunque el mensaje original hubiera sido generado dentro de ella.
- Una nueva ventana no elimina el modo manual ni reanuda automáticamente respuestas descartadas.
- Como las plantillas salientes quedan fuera del MVP, no se pretende habilitar envíos que requieran plantillas mediante mecanismos alternativos.

**Resultado:** envíos automáticos y manuales sujetos a las condiciones de WhatsApp, sin mensajes fuera de lo autorizado. El detalle de la ventana de 24 horas y las reglas aplicables debe verificarse con la documentación vigente de Meta y Zernio al implementar.

**Trazabilidad:** RF-CON-04, RF-CON-07, RF-WA-05, RF-WA-09; AI-12.

### BF-20 — Notificación por correo de una derivación

**Etapa:** C.  
**Actores:** sistema, proveedor autorizado de correo, equipo humano.

**Precondiciones:** ticket durable registrado; proveedor y destinatario autorizados; política de notificación aplicable.

**Flujo principal**

1. Se registra una derivación que requiere una notificación por correo.
2. El sistema comprueba que la notificación equivalente no se haya ejecutado previamente.
3. Prepara un aviso con la información mínima necesaria para que el personal consulte el ticket en el CRM, sin exponer innecesariamente información sensible.
4. Solicita el envío al proveedor autorizado y conserva el resultado efectivo.
5. El ticket permanece visible independientemente del estado del correo.

**Alternativas y fallos**

- Si falla el envío, el ticket no se elimina ni se duplica; la notificación queda en un estado que permita recuperación controlada.
- Si la entrega es incierta, no se registra como exitosa ni se repite indiscriminadamente.
- Un reintento de la derivación no vuelve a enviar un correo ya confirmado por el mismo efecto.
- Durante A y B no se envían correos reales: la derivación operativa inicial utiliza exclusivamente el ticket.

**Resultado:** aviso por correo trazable, independiente de la persistencia del ticket y sin afirmaciones de envío inexistentes.

**Trazabilidad:** RF-COM-04, RF-COM-05, RF-COM-09, RF-COM-11, RF-OPS-01; AI-13.

### BF-21 — Bandeja de conversaciones y gestión básica de contactos

**Etapa:** A para bandeja mínima; C para búsqueda, filtros, no leídos y administración de contactos.  
**Actores:** operador, administrador.

**Flujo principal**

1. Al recibir el primer mensaje, el sistema identifica al interlocutor dentro del negocio y conserva la referencia de contacto necesaria para la conversación.
2. Desde A, el usuario autorizado consulta el listado de conversaciones y abre su historial para observar el comportamiento de Mastra.
3. En B, puede distinguir modos y estados, consultar imágenes y atender conversaciones según BF-14 a BF-17.
4. En C, puede buscar por nombre o teléfono, filtrar por modo de atención e identificar mensajes pendientes de lectura.
5. Al consultar los mensajes pendientes, se actualiza su estado de lectura en el CRM.
6. El usuario consulta los contactos básicos, primera y última interacción e historial asociado; puede corregir el nombre sin alterar la identidad del canal.

**Alternativas y fallos**

- Dos personas de negocios diferentes con identificadores externos coincidentes no comparten contacto, memoria ni conversación.
- Una búsqueda o filtro no permite ampliar los permisos del usuario.
- Cambiar el nombre del contacto no fusiona automáticamente conversaciones ni modifica su número de WhatsApp.
- El estado de lectura del CRM no implica por sí mismo envío de confirmaciones de lectura a WhatsApp.

**Resultado:** bandeja útil para supervisar la calidad desde A y gestionar la atención desde B/C, sin CRM de contactos avanzado ni funcionalidades de segmentación.

**Trazabilidad:** RF-CON-01 a RF-CON-03, RF-CON-11 a RF-CON-14, RF-TEN-04, RF-OPS-03.

## 8. Flujos transversales de calidad y operación

### BF-22 — Validación conversacional y regresiones

**Etapa:** A/B/C.  
**Actor principal:** equipo técnico.  
**Precondiciones:** datos sintéticos, configuración de prueba identificable y escenarios Golden adaptados al alcance del MVP.

**Flujo principal**

1. Seleccionar escenarios representativos de `GOLDEN_CONVERSATIONS.md` y casos de aceptación integral del producto.
2. Ejecutar los mensajes en secuencia a través del motor real, con aislamiento entre pruebas y persistencia cuando el escenario lo requiera.
3. Comprobar mediante assertions los contratos, estados, correcciones de memoria, fuentes de precios, políticas, aislamiento, efectos, deduplicación y ausencia de fugas internas.
4. Evaluar selectivamente naturalidad, claridad, coherencia y adecuación de respuestas, mediante revisión humana o juez LLM cuando aporte valor.
5. Registrar configuración, resultados, errores, alertas y evidencia reproducible.
6. Corregir las causas de fallos relevantes y ejecutar nuevamente las regresiones afectadas antes de avanzar.

**Alternativas y fallos**

- Un fallo bloqueante de aislamiento, autorización, datos, seguridad o efectos no se compensa con una buena puntuación de naturalidad.
- Si un Golden contempla pagos, verificación automática de comprobantes u otra funcionalidad excluida, se adapta solo la parte pertinente o se reserva para una versión futura; no se amplía el alcance del MVP por el dataset.
- Si aparece una inconsistencia de modelo, se documenta y se investiga antes de desarrollar innecesariamente un reemplazo de una capacidad nativa de Mastra.
- El juez LLM no se utiliza en cada mensaje de producción ni confirma hechos que puedan verificarse mediante código.

**Resultado:** evidencia de calidad y corrección por versión evaluada. Los umbrales, repetición de escenarios, presupuestos y criterios cuantitativos se concretarán en los documentos de evaluación y requisitos no funcionales; no se presentan resultados del laboratorio como garantía de producción.

**Trazabilidad:** RF-ENG-12, RF-ENG-08 a RF-ENG-10, RF-COM-03, RF-COM-09, RF-OPS-01, RF-OPS-02; AI-01 a AI-13.

### BF-23 — Diagnóstico de fallos operativos

**Etapa:** A/B/C.  
**Actores:** equipo técnico, operador cuando el problema afecte su atención.

**Flujo principal**

1. Una operación de conversación, herramienta, persistencia o integración produce un fallo o resultado incierto.
2. El sistema registra el tipo de error, momento, resultado e identificadores técnicos suficientes para correlacionar la operación.
3. El equipo técnico consulta los registros autorizados para determinar el origen y decidir la recuperación apropiada.
4. Cuando corresponda, el operador observa el estado funcional relevante del mensaje, conversación o ticket, sin acceso al razonamiento interno ni a secretos.
5. Se aplica una recuperación autorizada y se conserva el resultado real, evitando duplicados.

**Alternativas y fallos**

- No registrar tokens de autenticación, API keys ni contenido sensible innecesario en logs.
- El rol de plataforma no habilita por sí mismo el acceso a conversaciones privadas completas.
- No se requiere un dashboard de costos, tokens, rendimiento ni analítica comercial. Los logs y los estados funcionales son suficientes para el alcance acordado.

**Resultado:** errores diagnosticables y recuperación controlada, sin ampliar las funciones de monitoreo del MVP.

**Trazabilidad:** RF-OPS-01 a RF-OPS-03, RF-ENG-10, RF-WA-05, RF-COM-09.

## 9. Recorrido funcional integral por etapas

### A — Primero comprobar la calidad de las conversaciones

1. Preparar dos negocios sintéticos y sus configuraciones, catálogos, documentos y usuarios mediante inicialización controlada (BF-01 a BF-06).
2. Enviar mensajes de WhatsApp de prueba y observar el historial en la bandeja mínima (BF-07 y BF-21).
3. Validar continuidad, referencias, múltiples intenciones, correcciones, selección comercial, precios y RAG (BF-08 a BF-10).
4. Comprobar aislamiento, persistencia, concurrencia, deduplicación, restricciones de salida y errores (BF-02, BF-11, BF-12).
5. Ejecutar regresiones de calidad (BF-22) y registrar evidencia (BF-23).

**Salida:** núcleo conversacional funcional y evaluado. No se exige el desarrollo de todos los formularios administrativos, contactos ni el flujo completo de atención humana.

### B — Incorporar atención humana sin degradar la conversación

1. Crear tickets durables y suspender la IA cuando corresponda (BF-13).
2. Atender manualmente y reactivar la IA conservando el contexto (BF-14, BF-15).
3. Gestionar tickets, recibir imágenes y validar situaciones críticas con datos sintéticos (BF-16 a BF-18).
4. Repetir regresiones afectadas, especialmente concurrencia, duplicados y fallos de acciones externas.

**Salida:** derivación y toma de control seguras, imágenes privadas e historial coherente. Aún no se requieren correos ni un dashboard avanzado.

### C — Completar administración y preparar el piloto

1. Incorporar las interfaces de alta, usuarios, asistente, catálogo, conocimiento y conexión (BF-01 a BF-06).
2. Completar bandeja y contactos (BF-21).
3. Implementar el control definitivo de la ventana de WhatsApp y notificaciones por correo autorizadas (BF-19, BF-20).
4. Ejecutar aceptación integral, requisitos no funcionales y controles de seguridad y privacidad antes del piloto (BF-22, BF-23).

**Salida:** MVP funcional completo según el alcance aprobado. El piloto real requiere además aprobación operativa, controles de privacidad y seguridad verificados y procedimiento de atención humana apropiado para Senses.

## 10. Trazabilidad de escenarios de aceptación integral

| Escenario de `FUNCTIONAL_REQUIREMENTS.md` | Flujos asociados | Resultado principal |
|---|---|---|
| AI-01 — Contexto, precio y duración | BF-07, BF-08, BF-09, BF-10 | Respuesta coherente y fundamentada. |
| AI-02 — Corrección, cambio y reinicio | BF-08, BF-09, BF-11 | Memoria persistente y selección vigente. |
| AI-03 — Aislamiento entre negocios | BF-01, BF-02, BF-04, BF-05, BF-07, BF-10, BF-21 | Sin acceso ni modificación cruzados. |
| AI-04 — Evento duplicado | BF-07, BF-11, BF-12 | Sin repetir efectos conocidos. |
| AI-05 — Instrucciones que contradicen políticas | BF-03, BF-04, BF-09 | No se inventan importes ni se autorizan acciones indebidas. |
| AI-06 — Actualizar y desactivar conocimiento | BF-05, BF-10 | No se recupera contenido obsoleto o inactivo. |
| AI-07 — Derivación sin operador disponible | BF-13, BF-16 | Ticket único y atención automática suspendida. |
| AI-08 — Toma de control durante generación | BF-14, BF-15 | No se despacha la respuesta pendiente y se conserva contexto humano. |
| AI-09 — Imagen de comprobante | BF-17 | Visualización privada sin verificación de pago. |
| AI-10 — Situación crítica | BF-18, BF-12 | Flujo comercial bloqueado y escalamiento seguro. |
| AI-11 — Alta y configuración de negocio | BF-01 a BF-07 | Negocio operativo sin cambios en el código del motor. |
| AI-12 — Fuera de ventana WhatsApp | BF-19, BF-14 | Envío no permitido bloqueado. |
| AI-13 — Fallo de correo | BF-20, BF-13 | Ticket preservado y recuperación sin duplicación. |

Todos los escenarios se complementan con BF-22 y BF-23. Los criterios de aceptación de los requisitos individuales permanecen en `FUNCTIONAL_REQUIREMENTS.md`.

## 11. Decisiones de detalle pendientes y límites

Estos puntos no modifican el alcance acordado; deberán concretarse durante el diseño o antes del piloto:

| Tema | Decisión pendiente |
|---|---|
| Políticas comerciales | Precisar opciones admitidas, valores iniciales por negocio y condiciones deterministas de cada acción; no introducir un constructor de reglas. |
| Derivación | Definir motivos y prioridades iniciales, recuperación ante creación incompleta del ticket y tratamiento de solicitudes nuevas frente a duplicados. |
| Seguimiento | Confirmar el estado de seguimiento al reactivar la IA y el tratamiento de tickets pendientes cuando se reabre una conversación. |
| Seguridad de Senses | Aprobar el procedimiento de escalamiento, restricciones protegidas, respuesta segura y condiciones autorizadas de resolución. |
| WhatsApp | Confirmar autenticación de eventos, identidad de mensajes, capacidades de conciliación y restricciones vigentes de la ventana de atención. |
| Conocimiento | Definir manejo de indexación incompleta, actualización y desactivación de contenido; no crear versionado administrativo. |
| Evaluación | Seleccionar Golden pertinentes al MVP, umbrales de calidad y criterios bloqueantes a partir de evidencia. |
| Privacidad y operación | Definir retención, borrado, permisos, manejo de archivos, protección de secretos y condiciones de paso a datos reales. |

No se incluyen flujos de registro público, suscripciones, múltiples asistentes o números, formularios dinámicos, pedidos, pagos, verificación automática de comprobantes, campañas, recordatorios, plantillas de WhatsApp ni dashboards avanzados.

## 12. Relación con los documentos siguientes

| Documento | Responsabilidad |
|---|---|
| `PRODUCT_SCOPE.md` | Alcance aprobado, roles, prioridades y exclusiones. |
| `FUNCTIONAL_REQUIREMENTS.md` | Requisitos identificables y criterios de aceptación. |
| `BUSINESS_FLOWS.md` | Secuencias de interacción y comportamiento esperado (este documento). |
| `MVP_BACKLOG.md` | Organización de entregas, dependencias y prioridades basada en los RF y BF. |
| `NON_FUNCTIONAL_REQUIREMENTS.md` | Seguridad, privacidad, calidad, confiabilidad, rendimiento, costos y mantenibilidad. |
| `GOLDEN_CONVERSATIONS.md` | Fuente de casos conversacionales y regresiones del laboratorio, adaptados al alcance del producto. |

**Siguiente paso:** generar `MVP_BACKLOG.md` agrupando los requisitos y flujos en entregas incrementales, con prioridad explícita del motor conversacional sobre la administración visual. El diseño de arquitectura y modelo de datos se realizará después de consolidar la especificación funcional.
