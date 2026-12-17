# gradIA chat — Alcance funcional del MVP

**Versión:** 1.0 · **Fecha:** 2026-12-17  
**Estado:** Alcance funcional consolidado para revisión y diseño del producto.

## 1. Propósito del documento

Definir qué debe resolver la primera versión de gradIA chat, cuáles son sus capacidades, quiénes la utilizan y qué funcionalidades se incorporarán más adelante. Este documento establece los límites del MVP; los requisitos verificables, flujos, prioridades detalladas y requisitos no funcionales se desarrollarán en sus documentos correspondientes.

## 2. Visión del producto

**gradIA chat** es un CRM conversacional multitenant de Gradia Labs que permite a los negocios configurar y administrar un asistente de inteligencia artificial para atender clientes por WhatsApp, proporcionar información comercial, orientar la selección de productos o servicios y derivar solicitudes a operadores humanos.

Senses Psicólogos será el primer caso de implementación. El producto debe poder adaptarse a otros negocios mediante configuración, catálogo, conocimiento y políticas comerciales, sin incorporar reglas particulares de Senses al núcleo genérico.

## 3. Objetivo principal del MVP

Demostrar que gradIA chat puede sostener conversaciones comerciales naturales, coherentes y confiables mediante Mastra, utilizando información autorizada y memoria persistente, con aislamiento entre negocios y capacidad de intervención humana.

La estrategia de desarrollo será **Conversation Engine First**: validar primero el funcionamiento y la calidad del motor conversacional dentro del producto; después completar la experiencia administrativa del CRM. No se pretende construir un CRM tradicional completo ni una plataforma general de automatización.

## 4. Modelo de producto y usuarios

### 4.1. Multitenancy

- La plataforma admite múltiples negocios independientes (tenants).
- Cada negocio dispone de un asistente configurable y un número de WhatsApp durante el MVP.
- El modelo de datos debe permitir incorporar varios asistentes y números por negocio posteriormente, sin implementar ahora su administración múltiple ni su enrutamiento.
- Cada negocio mantiene separados sus usuarios, conversaciones, memoria, catálogo, conocimiento, configuración, contactos y tickets.
- No habrá registro público de negocios. El superadministrador realiza el alta inicial.
- El registro autónomo (sign up), los planes y las suscripciones de pago son evoluciones futuras.

### 4.2. Roles y actores

| Rol o actor | Responsabilidad |
|---|---|
| Superadministrador | Alta de negocios y administración de la plataforma. No tiene acceso automático al contenido privado de las conversaciones de los negocios. |
| Administrador del negocio | Gestiona usuarios, configuración del asistente, catálogo, conocimiento, políticas e integración de su negocio. También puede ejercer las funciones de operador. |
| Operador | Consulta y atiende conversaciones, gestiona contactos y tickets de su negocio. |
| Cliente final | Actor externo que interactúa por WhatsApp. No necesita una cuenta ni acceso al CRM. |

En el MVP, los usuarios de negocio pertenecen a un solo tenant. No se contemplan roles personalizados.

## 5. Alcance funcional

### 5.1. Motor conversacional

- Mastra como motor de gestión conversacional, reutilizando las capacidades verificadas en el laboratorio `mastra-whatsapp-poc`.
- Interpretación semántica del mensaje actual, incluyendo intenciones múltiples, referencias contextuales, correcciones y ambigüedades.
- Historial y memoria conversacional persistentes, con Working Memory para conservar información relevante y vigente.
- Consultas al catálogo y a la base de conocimiento mediante herramientas autorizadas.
- Respuestas naturales y contextualizadas, sin inventar información ni exponer datos internos.
- Separación entre interpretación semántica del turno, estado conversacional persistente y estado comercial determinista.
- Evaluaciones automatizadas y Golden Conversations para verificar la calidad y prevenir regresiones.

El motor debe permanecer independiente del canal de comunicación y de la interfaz visual del CRM. La administración directa de Working Memory, del contrato semántico y del contexto interno no forma parte de las funciones del operador.

### 5.2. Configuración del asistente

El administrador podrá configurar un asistente por negocio mediante formularios convencionales:

| Sección | Alcance |
|---|---|
| Identidad | Nombre e idioma principal del asistente. |
| Contexto del negocio | Nombre comercial, descripción, actividad y objetivo de atención. |
| Estilo de comunicación | Tono, formalidad, extensión de respuestas y uso de emojis. |
| Instrucciones personalizadas | Texto libre para orientar la atención y los comportamientos particulares del negocio. |
| Capacidades habilitadas | Acceso a las herramientas y acciones disponibles, según las opciones admitidas por la plataforma. |
| Políticas comerciales | Opciones estructuradas que pueden activarse o desactivarse y que controlan comportamientos comerciales. |

También se podrá activar o desactivar el asistente del negocio.

Las políticas estructuradas podrán gobernar, según las capacidades soportadas, la comunicación de precios, recomendaciones, disponibilidad, descuentos autorizados, registro de preferencias y motivos de derivación. El conjunto definitivo de opciones se detallará en los requisitos funcionales. Habilitar una acción no autoriza al asistente a inventar datos ni a ejecutar operaciones que no estén implementadas.

El System Prompt base, los contratos internos, la gestión de memoria, la implementación de herramientas, las credenciales del modelo y las reglas fundamentales de seguridad estarán protegidos. Se aplicarán validaciones básicas y controles obligatorios desde el inicio. La detección avanzada de contradicciones, el versionado de configuraciones y el simulador de conversaciones quedan fuera del MVP.

### 5.3. Conversaciones y contactos

La bandeja de conversaciones será la interfaz principal de atención. En la primera etapa será deliberadamente sencilla: listado e historial de mensajes, suficientes para supervisar el funcionamiento del motor conversacional.

Durante el MVP se incorporarán progresivamente:

- Visualización de mensajes e imágenes adjuntas recibidas por WhatsApp.
- Atención automática por IA y atención manual por operadores.
- Toma de control y reactivación del asistente por un operador autorizado.
- Estado de seguimiento de la conversación: abierta, pendiente de atención o cerrada, independiente del modo de atención.
- Búsqueda básica, filtros y mensajes pendientes de lectura al final del MVP.
- Registro básico de contactos e historial asociado; administración de contactos en la etapa final.

**Reglas de atención:**

- Los mensajes nuevos se atienden automáticamente cuando corresponde y el asistente está activo.
- En modo manual la IA no envía respuestas automáticas, incluidas las pendientes de envío al momento de tomar el control.
- Al reactivar la IA se incorpora el historial actualizado, incluidos los mensajes humanos.
- Una derivación genera un ticket y suspende la atención automática. Si no hay un operador disponible, el asistente informa al cliente que el equipo atenderá su solicitud y deja la conversación pendiente hasta la intervención humana o la reactivación autorizada de la IA.
- Un mensaje nuevo reabre una conversación cerrada sin eliminar su historial; la reapertura no debe anular una suspensión de atención automática.

No se incluyen notas internas, etiquetas personalizadas, segmentación, importación masiva de contactos ni respuestas rápidas predefinidas.

### 5.4. Catálogo comercial

Catálogo relacional sencillo, independiente por negocio y capaz de representar productos y servicios.

- Nombre, tipo (producto o servicio), descripción, precio y moneda.
- Variantes comerciales con precio, descripción y estado propios cuando corresponda.
- Condiciones comerciales, estado activo/inactivo y visibilidad pública/interna.
- Consulta del catálogo por el asistente mediante herramientas autorizadas.
- El catálogo será la fuente oficial de productos, servicios y precios. Los elementos inactivos no se podrán ofrecer y las etiquetas o datos internos no se expondrán al cliente.

Inicialmente se podrá cargar el catálogo mediante datos de inicialización para validar el motor; su administración mediante formularios convencionales se completará al final del MVP.

Se excluyen JSONB para atributos personalizados del catálogo, plantillas, formularios dinámicos, inventario, stock, carrito y pedidos. La separación entre servicio de catálogo, persistencia y contratos de herramientas debe facilitar su evolución posterior.

### 5.5. Base de conocimiento y RAG

Cada negocio podrá mantener documentos textuales independientes, organizados por tema. Cada documento tendrá únicamente:

| Campo | Contenido |
|---|---|
| Título | Identificación del tema. |
| Contenido | Un solo campo de texto libre que puede incluir descripción, información general, políticas informativas y preguntas frecuentes con sus respuestas. Se puede recomendar Markdown sin exigir un formato rígido. |
| Estado | Activo o inactivo. |

El sistema preparará e indexará el contenido para búsqueda semántica mediante embeddings y pgvector. Las preguntas deben conservarse junto a sus respuestas cuando se fragmenta el contenido. Las modificaciones y desactivaciones deberán reflejarse en el índice, evitando recuperar contenido obsoleto o perteneciente a otro tenant.

El conocimiento aporta información autorizada; no sustituye al catálogo como fuente oficial de precios ni a las políticas estructuradas y al Control Plane como mecanismos de control de acciones críticas.

La carga inicial podrá hacerse mediante datos de inicialización. La administración desde el panel se completará al final del MVP. No se incluye carga de documentos PDF o Word, importación web, editor avanzado ni versionado de documentos.

### 5.6. Control comercial, tickets y derivaciones

El asistente podrá orientar al cliente, consultar el catálogo, recomendar alternativas autorizadas, conservar la selección y las preferencias relevantes y derivar a atención humana.

El Control Plane será una capa propia que protege las reglas y acciones comerciales, independiente del LLM. Se reutilizarán y adaptarán los componentes validados en el laboratorio, con persistencia durable e idempotencia. No se desarrollará un módulo visual de oportunidades, ventas, pedidos o pagos.

Los tickets tendrán una conversación asociada, motivo, resumen, prioridad y estado pendiente/resuelto. Deben evitarse duplicados por reintentos y distinguir los estados reales de ejecución de una acción de lo que el asistente pretende hacer.

La primera forma de notificación será el registro y visualización del ticket en el CRM. Los correos electrónicos se incorporarán al final del MVP, con proveedor autorizado. La seguridad y el escalamiento de situaciones críticas no dependerán únicamente de la generación de una respuesta del LLM; para el piloto con Senses deberán existir reglas de seguridad y un procedimiento de atención humana apropiado.

### 5.7. Integración WhatsApp

- Zernio como proveedor inicial y único del MVP.
- Recepción y envío de mensajes de texto **de WhatsApp**, no SMS.
- Identificación autorizada del negocio y conversación, deduplicación, procesamiento ordenado por conversación, manejo de errores y reintentos.
- Recepción de imágenes adjuntas, incluidos comprobantes, y visualización por el operador. No se realizará extracción automática de datos ni validación de pagos.
- Envío manual de mensajes desde el CRM en la etapa de atención humana.
- Configuración de la conexión desde el panel al final del MVP.
- Gestión definitiva de la ventana de atención de 24 horas al final del MVP, antes de atender clientes reales. Durante el desarrollo y las pruebas se respetarán las restricciones vigentes del canal; no se enviarán mensajes fuera de las condiciones permitidas.

El motor conversacional debe estar desacoplado de Zernio mediante una interfaz de integración que facilite incorporar Meta Cloud API directa y otros canales en futuras versiones. No se implementan ahora plantillas salientes, audios, transcripción ni múltiples números por negocio.

### 5.8. Administración y monitoreo

- Alta de negocios y gestión básica de usuarios, roles y permisos.
- Registro técnico de errores de aplicación, LLM, herramientas, persistencia e integración de WhatsApp desde las primeras etapas.
- Estados de conversación y tickets visibles para los operadores según las funcionalidades que se incorporen.
- Sin dashboard avanzado de monitoreo, costos, consumo de tokens o analítica comercial en el MVP. La telemetría técnica disponible puede utilizarse para validar el comportamiento y diagnosticar fallos sin construir interfaces adicionales.

## 6. Orden de entrega funcional

| Etapa | Resultado esperado |
|---|---|
| A — Núcleo conversacional | Fundamentos de autenticación y aislamiento, persistencia, Mastra, configuración inicial mediante datos de prueba, catálogo, RAG, Control Plane básico, integración textual WhatsApp, bandeja mínima y evaluaciones de calidad. |
| B — Atención humana | Recepción de imágenes, toma y devolución de control, envío manual, tickets y derivaciones, estados de atención y durabilidad de las acciones. |
| C — Cierre del MVP | Formularios de administración, contactos, búsqueda/filtros/no leídos, configuración de la conexión WhatsApp, control definitivo de la ventana de 24 horas, notificaciones por correo y validación integral para el piloto. |

Esta secuencia expresa prioridades funcionales, no un cronograma ni un orden técnico inmutable. Los fundamentos de seguridad, integridad y pruebas se incorporan desde el inicio; no se posponen hasta la etapa C. Los detalles de dependencia y criterios de salida se definirán en `MVP_BACKLOG.md` y `FUNCTIONAL_REQUIREMENTS.md`.

## 7. Funcionalidades excluidas del MVP

- Registro público de negocios, onboarding autoservicio, suscripciones y facturación SaaS.
- Administración de múltiples asistentes, múltiples números y múltiples canales por negocio.
- Constructor visual de workflows o reglas comerciales personalizadas ejecutables.
- Gestión de pedidos, cobros, embudos de ventas y verificación automática de pagos.
- Lectura automática de nombre y monto de comprobantes; la recepción y visualización de imágenes sí se incluye.
- Recordatorios automáticos, campañas masivas y plantillas salientes de WhatsApp.
- Catálogo basado en plantillas, atributos personalizados JSONB y formularios dinámicos.
- Importación de archivos de conocimiento, extracción de documentos y editores avanzados.
- Simulador de conversación para el administrador, detección avanzada de contradicciones y versionado de configuraciones.
- Dashboard avanzado, costos y tokens desde el panel, métricas comerciales avanzadas y roles personalizados.

## 8. Principios y restricciones transversales

1. **Conversation Engine First:** priorizar la calidad conversacional sobre la amplitud de funcionalidades visuales.
2. **Native First:** reutilizar las capacidades verificadas de Mastra antes de desarrollar componentes equivalentes.
3. **Configuration First:** adaptar el negocio mediante configuración y datos, sin convertir el caso particular de Senses en reglas del núcleo genérico.
4. **Multitenant by Design:** resolver el tenant desde identidades o canales autorizados en el servidor; garantizar aislamiento de datos, memoria, conocimiento, archivos y acciones.
5. **Human in the Loop:** permitir intervención humana y evitar respuestas automáticas cuando la atención esté suspendida.
6. **Security by Design:** proteger datos sensibles, secretos, permisos y reglas críticas desde el inicio; no incorporar datos reales hasta completar los controles necesarios.
7. **Evaluation First:** mantener pruebas deterministas para acciones y reglas, y evaluaciones conversacionales con datos sintéticos y un juez selectivo. No confundir una prueba exitosa con confiabilidad general.
8. **Evolución pragmática:** separar responsabilidades y contratos para facilitar ampliaciones futuras, sin construir anticipadamente mecanismos que el MVP no necesita.

## 9. Contexto tecnológico de referencia

El producto tomará como referencia los experimentos del laboratorio y del smoke test: Cloud Run con Node.js/TypeScript y Mastra, Cloudflare Pages para el frontend y Supabase para PostgreSQL, Auth, Storage y pgvector. Estas tecnologías son la base candidata para el diseño; las decisiones de arquitectura, adaptadores, modelos de datos, seguridad y despliegue se detallarán en la siguiente etapa y deberán sustentarse en la evidencia de cierre del laboratorio.

## 10. Criterios generales de éxito

El MVP podrá considerarse funcionalmente completo cuando:

- Un negocio dado de alta por el superadministrador pueda configurar y utilizar su asistente sin modificar el motor conversacional.
- Los clientes puedan conversar por WhatsApp y recibir respuestas contextualizadas, fundamentadas en el catálogo y conocimiento autorizados, con memoria persistente.
- Los operadores puedan consultar las conversaciones, visualizar imágenes, recibir derivaciones, tomar el control y reactivar la IA de forma segura.
- Los negocios no puedan acceder a información, memoria, conocimiento o archivos de otros negocios.
- Las acciones comerciales y derivaciones respeten las políticas autorizadas y sean resistentes a duplicados y reintentos.
- La configuración y administración básica del CRM, así como el control de las restricciones de WhatsApp y las notificaciones acordadas, estén disponibles.
- Las pruebas de regresión, seguridad y calidad seleccionadas satisfagan los criterios de aceptación definidos en los documentos complementarios.

La incorporación de clientes y datos reales requerirá además validar los controles de privacidad, retención, borrado, protección de archivos, permisos, manejo de errores y preparación operativa. El éxito del laboratorio o del smoke test no equivale a autorización para producción.

## 11. Documentación complementaria y siguiente etapa

| Documento | Responsabilidad |
|---|---|
| `PRODUCT_SCOPE.md` | Visión, alcance, exclusiones y principios del MVP (este documento). |
| `FUNCTIONAL_REQUIREMENTS.md` | Requisitos funcionales verificables y criterios de aceptación por módulo. |
| `BUSINESS_FLOWS.md` | Flujos de usuario, atención, derivación y configuración. |
| `MVP_BACKLOG.md` | Entregas incrementales, prioridades y dependencias. |
| `NON_FUNCTIONAL_REQUIREMENTS.md` | Seguridad, privacidad, calidad, rendimiento, confiabilidad, costos y mantenibilidad. |

Los documentos funcionales servirán como entrada para el diseño de la arquitectura y el modelo de datos del producto. La creación del repositorio definitivo y la implementación incremental se realizarán después de esas etapas, aprovechando el inventario de componentes reutilizables del laboratorio.
