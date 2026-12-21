# gradIA chat · Un motor común con configuración por negocio

**Propuesta para segunda evaluación independiente** · BL-A09 · 20 de diciembre de 2026 · Pendiente de validación

**¿Se puede tener un system prompt por negocio?** Sí. Cada negocio ya puede tener instrucciones propias. El servidor construye las instrucciones efectivas del agente comercial en cada turno usando el perfil vigente. El producto protege una base común. El administrador puede definir el trato al cliente, pero no sustituir esa base, conceder permisos ni elegir el negocio al que se consulta. En el MVP hay un asistente por negocio. La interfaz de edición pertenece a C.

**Dictamen.** Conservar el diseño multitenant y los dos agentes. Corregir dónde se toman las decisiones y qué datos cruzan cada límite. Hay evidencia de que la configuración cambia el contexto del modelo. Queda por demostrar que dos negocios con reglas opuestas obtienen resultados correctos de extremo a extremo con el mismo ejecutable. Las evaluaciones de Horizonte 13 midieron un catálogo que publicaba categorías ahora confirmadas como privadas.

**Recomendación antes de Golden 08.** Revisar primero la separación de instrucciones y datos, la proyección pública del catálogo y el significado de una cotización mínima. Mantener fuera de publicación la política global de mínimo mientras se decide cómo activarla por negocio. Conservar los resultados históricos, incluso los aprobados que tenían criterios equivocados.

[Guía de revisión, evidencia reproducible y matriz de aceptación](../validation/BL-A09_REVISION_MULTITENANT.md) · [Estado de la sesión](HANDOFF.md) · [Backlog](../product/MVP_BACKLOG.md)

## 1. Alcance y hechos que limitan la decisión

Documento de trabajo, sin aprobación de arquitectura, migraciones, ejecución pagada ni cambio de requisitos. La revisión abarca las dependencias de A09 en A02–A08. Los identificadores P1–P5 sirven para dictaminar cada propuesta por separado. No son decisiones D aprobadas.

| Evidencia | Lectura correcta |
|---|---|
| Git `main` en `99b31dc`, igual a la referencia local `origin/main` al revisar | Ya incluye instrucciones a09.v12, comparación por familias y las primeras reglas de variantes abreviadas. No acredita despliegue. |
| Árbol local sin commit | Incluye el arnés y resultados Golden 07, cotización mínima, extensiones de guarda y comprobación L01. Revisar el diff antes de atribuir comportamiento a un commit. Los enlaces al código apuntan al árbol de trabajo. |
| [Golden 07](../validation/BL-A09_GOLDEN_07.md) | Se ejecutó **antes** de las tres últimas correcciones. Dos de cinco diálogos sin alertas, 24 respuestas guardadas, un bloqueo y dos turnos omitidos. L02-5/6 expuso categorías aunque esos turnos no dispararon la alerta original. Datos sintéticos, sin envío real. |
| [Evidencia de A09 para AI-01 a AI-06](../validation/BL-A09_AI_01_06.md) | Hay evidencia local de aislamiento entre Alpha y Beta. Falta contrastar políticas comerciales y visibilidades opuestas en conversaciones comparables. |
| [Canal de staging](../../apps/backend/src/application/staging-channel.ts) | La composición sintética disponible usa modelos y embeddings deterministas. Las llamadas reales de Golden tienen otro arnés. No inferir comportamiento del canal desplegado de un lote local. |

El mandato está en [PRODUCT_SCOPE §5.2 y principios](../product/PRODUCT_SCOPE.md), [RF-AST-01 a 09, RF-CAT-01 a 06, RF-ENG-09, RF-COM-01 a 04](../product/FUNCTIONAL_REQUIREMENTS.md) y [BF-03, BF-04, BF-09, BF-22 y BF-23](../product/BUSINESS_FLOWS.md). Los criterios de contraste son [RNF-MNT-03, RNF-QUA-06, RNF-SEC-02 y 06](../product/NON_FUNCTIONAL_REQUIREMENTS.md) y [CE-V03, CE-V04, CE-V05 y CE-V08](../design/CONVERSATION_ENGINE_DESIGN.md).

## 2. Cómo funciona hoy

### Del administrador al turno

1. [Las rutas de CRM](../../apps/backend/src/http/crm/routes.ts) exponen lectura y actualización de `/assistant` y activación separada bajo su enrutador. El [servicio](../../apps/backend/src/application/crm-service.ts) autoriza al actor y obtiene el tenant de la membresía. El [operador](../../apps/backend/src/modules/identity/permissions.ts) puede leer el perfil, el administrador puede gestionarlo. Los campos de configuración no son un almacén de secretos.
2. El [esquema estricto](../../apps/backend/src/modules/assistant-config/assistant-schema.ts) admite seis secciones. El [repositorio](../../apps/backend/src/modules/assistant-config/assistant-repository.ts) lee por tenant, incrementa `config_revision` al editar y gestiona la activación por separado. La [restricción de unicidad](../../supabase/migrations/20261217000001_m01_identity_foundation.sql) respalda un asistente por tenant. Considerar explícitamente el ID del asistente si en el futuro cambia esa cardinalidad.
3. El [motor](../../apps/backend/src/modules/conversation-engine/engine.ts) comprueba turno, revisión, activación, modo y suspensión. Carga perfil, historial efectivo M2 y memoria acotada al hilo. Los agentes se construyen en el turno. La identidad de ejecución procede del servidor. Una revisión diferente invalida trabajo obsoleto.
4. El [constructor](../../apps/backend/src/modules/assistant-config/assistant-instructions.ts) compone base protegida, perfil, instrucciones libres y capacidades/políticas serializadas. El código actual asigna los cuatro bloques a un mismo texto. El agente comercial añade los datos del turno a sus instrucciones. Delimitar JSON ayuda a interpretarlo, pero no cambia su rol ante el modelo.
5. El servidor valida acciones y salida. [Send Gate](../../apps/backend/src/modules/channels/send-gate.ts) vuelve a comprobar negocio, conexión, modo, revisiones, autorización y vencimiento antes del transporte. Su consulta de elegibilidad no clasifica el contenido del mensaje. La validación de contenido debe cubrir el texto que realmente se encola y se despacha.

| Sección actual | Ejemplo de uso por negocio | Límite |
|---|---|---|
| Identidad | Nombre e idioma principal, hoy español o inglés | No decide el tenant ni el modelo |
| Negocio | Nombre, descripción, actividad y objetivo | No es fuente oficial de precios |
| Comunicación | Tono, formalidad, extensión y emojis | No concede permisos ni garantiza estilo por sí sola |
| Instrucciones personalizadas | Hasta 2.000 caracteres. Léxico, prioridades de atención, preguntas útiles | No admite editar las protecciones ni se interpreta como código |
| Capacidades | Consultar catálogo y conocimiento, registrar preferencias, recomendar | Permiso para una clase de operación, no obligación de realizarla |
| Políticas | Precios, descuentos autorizados, disponibilidad conocida y tres motivos de derivación | No contienen una estrategia explícita de precio inicial o de respuesta a rebajas |

### Qué recibe cada agente

| Paso | Comportamiento inspeccionado | Riesgo o límite |
|---|---|---|
| Interpretación | [Instrucciones semánticas y esquema](../../apps/backend/src/modules/conversation-engine/semantic-schema.ts) comunes, idioma, WM, referencias recientes y últimos seis mensajes efectivos. Structured Output estricto. | El mensaje actual está tanto en `semanticContext.currentMessage` como en `generate`. La estructura válida no acredita que una referencia sea correcta. |
| Decisión | El motor coteja referencias, permisos, evidencia y foco. Catálogo y conocimiento se consultan desde el servidor. [Control comercial](../../apps/backend/src/modules/commercial-control/commercial-service.ts) gestiona efectos autorizados. | La interpretación propone. Un ID, una etiqueta o una coincidencia de precio no prueban elección. Revisar que las preferencias y recomendaciones sigan sus permisos en todos los caminos. |
| Redacción | El [contexto comercial](../../apps/backend/src/modules/conversation-engine/agent-context.ts) incluye el mensaje actual, interpretación aceptada, ofertas, fragmentos, políticas y acciones. También se pasa el historial más el mensaje actual como entrada. | Los datos libres aparecen en `instructions` y el mensaje se duplica. `commercialActions` resume las acciones del turno. No equivale por sí solo al estado comercial vigente completo. |
| Herramientas y memoria | La selección explícita que necesita herramienta activa `setCommercialSelection` en el primer paso. Otras acciones se tramitan antes. [Memoria](../../apps/backend/src/modules/conversation-engine/native-memory.ts) usa hilo, lectura nativa, sin recarga automática de últimos mensajes y escritura controlada. | Un cambio de prompt no debe duplicar historial, repetir efectos, modificar el alcance de memoria o anular el control de concurrencia. |
| Salida | Hay un camino normal con [guarda](../../apps/backend/src/modules/conversation-engine/output-guard.ts) y salidas tempranas con textos predeterminados. El mínimo local usa una llamada propia a la guarda. | No asumir que todas las rutas pasan por idénticos controles. La salida protegida de crisis debe seguir disponible aun si fallan catálogo o generación. |

## 3. Diagnóstico de desviaciones

| Hallazgo | Evidencia y consecuencia | Corrección puesta a revisión |
|---|---|---|
| A. Personalización e instrucciones comparten autoridad de transporte | [Diseño §7.2](../design/CONVERSATION_ENGINE_DESIGN.md) pide separar datos libres y enviar una sola vez el mensaje. En el ensayo con Mastra, perfil, texto libre, fragmento y consulta llegaron a `system`. No se demostró una fuga entre tenants. | P1. Cambiar la composición para ambos agentes y verificar los mensajes finales con memoria y herramientas. |
| B. La base protegida contiene un ejemplo de orientación vocacional | [Instrucciones v12](../../apps/backend/src/modules/assistant-config/assistant-instructions.ts), en tensión con §7.2 y RNF-MNT-03. Un negocio ajeno recibe vocabulario del sector. | P1. Conservar el principio de retomar el tema. Mover ejemplos particulares a los datos del negocio o las pruebas. |
| C. La prueba enseña y premia información interna | En [H13](../../evaluations/datasets/a09-horizonte-13.json), 16 variantes públicas y 15 etiquetas y descripciones con las categorías. H13V-1 las exige. [L02-5/6](../validation/BL-A09_GOLDEN_07_CONVERSACIONES.md#l02-5) las comunica. Conflicto con RF-CAT-05, RF-ENG-09, BF-09 y RNF-QUA-06. | P2. Corregir la fuente, la proyección, la verificación de salida y los criterios. No reclasificar resultados históricos. |
| D. Ofrecer el mínimo es hoy una decisión global en el diff | `discountRequest` y `minimumVariantQuote` condicionan la respuesta a permisos generales. Otro negocio con los mismos permisos heredaría esa táctica. El permiso de recomendar no define la estrategia de negociación. | P3. Separar la autorización de la estrategia. Dejar desactivada la táctica sin decisión explícita por negocio. |
| E. El texto se usa como evidencia de hechos comerciales | La guarda intenta reconstruir el vínculo oferta–importe mediante frases y puntuación. Hay reglas sobre duración e informes. En GC06-1 se recuperaron ambas familias y la cotización correcta fue bloqueada. En la prueba aislada pasan algunas afirmaciones sin importe ni porcentaje. | P4. Comparar composición de importes desde datos oficiales con una salida estructurada mínima. Medir falsos positivos y negativos. |
| F. El selector de catálogo cubre expresiones concretas | El intérprete indica consulta vacía al comparar. El motor divide algunas comparaciones de dos términos y usa límites de 2 o 5 ítems. [Pruebas](../../apps/backend/src/tests/integration/conversation-engine.integration.test.ts) ejercitan una frase con 21 distractores. No demuestran exhaustividad general. | P4. Separar cobertura de búsqueda y corrección del texto. Un conjunto parcial no demuestra inexistencia ni mínimo global. |
| G. Aislamiento técnico y adaptabilidad son propiedades diferentes | Alpha/Beta y los controles de memoria aportan evidencia de separación. Un solo catálogo comercial complejo domina las pruebas pagadas. El caso L01 depende de listas de verbos del evaluador. | P5. Contrastar dos perfiles con políticas opuestas, mismo ejecutable y objetivos verificables. Separar acierto comercial, visibilidad y estilo. |

## 4. Propuestas para dictamen independiente

### P1. Construir un contexto efectivo por turno con autoridad explícita

**Recomendada.** Una base común protegida y versionada por función de agente. El servidor decide el rol, la política resuelta y las operaciones disponibles. El negocio controla su perfil e instrucciones particulares. Un ensamblador sin estado compartido produce las entradas de cada llamada. En principio se pueden usar los campos actuales.

| Alternativa | Flexibilidad | Control y mantenimiento | Dictamen propuesto |
|---|---|---|---|
| Un único texto fijo para todos | Baja | Centralizado, no satisface RF-AST-01 a 05 | Descartar |
| Sustitución íntegra del system prompt por cada administrador | Alta | Dispersa protecciones, dificulta cambios y contradice RF-AST-09 | Descartar en el MVP |
| Base común y bloques de datos limitados por tenant y turno | Alta dentro de las capacidades | Exige comprobar la serialización y el cumplimiento fuera del modelo | Preferida |
| Plantillas diferentes por sector mantenidas en el núcleo | Media | Multiplica ramas y pruebas, un nuevo sector requiere que intervenga desarrollo | Posponer salvo evidencia y aprobación |

**Contrato lógico propuesto**, sujeto a validación con la versión instalada de Mastra.

| Destino | Contenido permitido | Contenido a evitar |
|---|---|---|
| Instrucciones de sistema | Tarea del agente, jerarquía, normas protegidas, semántica de los bloques y límites derivados exclusivamente de valores cerrados del servidor | Texto libre del negocio, pregunta, historial, documentos, etiquetas privadas y texto de proveedores |
| Entrada de interpretación | Mensaje actual una vez, idioma, contexto mínimo efectivo, referencias acotadas. Si hacen falta alias, solo nombres públicos verificados | Personalización comercial completa, precios memorizados como autoridad, herramientas de mutación |
| Entrada comercial | Perfil, guía del negocio, interpretación aceptada, hechos autorizados, evidencia pública necesaria, resultado de acciones. Historial en roles originales y mensaje actual una vez | Secretos, tenant como parámetro editable, nombres de administración, clasificaciones ocultas o documentos completos |
| Exclusivo del servidor | Actor y tenant, identificadores persistentes, revisión, autorización, conjunto de referencias válidas, cálculo y validación de hechos, correlación con el envío | Instrucciones del modelo que cambien este alcance |

Ensayar un bloque de datos delimitado en un mensaje de menor autoridad y una indicación fija que describa su semántica. Una prueba local con un objeto JSON en `user` confirma la forma de transporte. No propone guardar ese objeto como mensaje del cliente. Comprobar cómo se preservan el texto original, la última intervención, el historial M2 y la lectura nativa de WM. Verificar también las instrucciones que Mastra añade automáticamente. Si la configuración o la memoria hacen que el objeto se persista, se duplique o suplante al mensaje real, rechazar esa implementación y probar otra representación soportada.

Los adaptadores de prueba `extractTurnContextFromPrompt`, `deterministic-models.ts`, `a09-provider.ts` y `a09-naturalidad-provider.ts` leen hoy el contexto desde mensajes de sistema. Deben acompañar una futura transición. Validar el contenido capturado al borde del modelo además de las pruebas que usan esos lectores. No copiar un bloque dos veces para que las pruebas antiguas sigan pasando.

**Precedencia en una contradicción.** El código aplica primero seguridad, modo y autorizaciones. Una política con permiso solo abre la posibilidad de usar una fuente válida. El catálogo vigente respalda importes y elegibilidad. El conocimiento aporta explicación. Historial y memoria permiten reconocer lo ya dicho, sin congelar precios o permisos. Una instrucción de estilo puede cambiar cómo se expresa un dato permitido. No puede volverlo público, modificarlo ni obligar a ejecutar una acción. Véase [arquitectura](../design/ARCHITECTURE.md) y [diseño §§7, 10 y 12](../design/CONVERSATION_ENGINE_DESIGN.md).

**Ejemplos de personalización, sin código adicional**

- Negocio A, atención profesional. «Habla con cercanía y respeto. Si preguntan por una primera visita, explica su finalidad en dos frases. Retoma las limitaciones horarias ya indicadas.»
- Negocio B, tienda de bicicletas. «Usa un tono técnico y breve. Al comparar bicicletas, prioriza el uso previsto y la talla. Pregunta solo por el dato que falte para orientar.»

Estos textos siguen siendo editables y de autoridad limitada. Las reglas de publicación y los importes se deciden por separado. Una respuesta predeterminada que omita el agente comercial también necesita respetar idioma y, en la medida compatible con seguridad, la comunicación configurada.

### P2. Separar variante administrativa, oferta pública y elección confirmada

**Regla comunicada por el responsable.** Junior, Senior y Máster son internos en Senses. El mismo término puede ser una denominación pública legítima en otro negocio. La restricción se aplica al negocio en cuestión, también si el cliente menciona el término. Evitar repetirlo o confirmar la clasificación.

El [catálogo](../../apps/backend/src/modules/catalog/catalog-repository.ts) ya distingue `name`, `visibility` y `public_label`. Una variante interna sin denominación pública autorizada queda fuera. Con denominación puede proyectarse, pero `variantOffer` conserva `variant.description` y la búsqueda también la consulta. La [migración M02](../../supabase/migrations/20261217000003_m02_catalog.sql) no separa dos descripciones. Además, H13 exige etiquetas distintas en su [prueba unitaria](../../apps/backend/src/tests/unit/a09-horizonte-13.test.ts). Cambiar solo el nombre o la visibilidad no resuelve el conjunto.

**Decisión sobre datos.** Primero probar si basta con los campos existentes, tratando toda descripción y condición destinada a consulta como texto público revisado y omitiendo lo no aprobado. Si el negocio necesita mantener descripciones privadas y públicas diferenciadas, presentar antes un cambio mínimo de contrato y persistencia. No reutilizar un campo libre como almacén de reglas. No cambiar a `internal` y quitar todas las etiquetas sin revisar elegibilidad. Podría desaparecer el servicio o perderse la fuente que respalda la cotización.

**Decisión sobre presentación.** No se ha aprobado cómo se presenta cada tarifa en una pregunta inicial. Estas alternativas tienen consecuencias distintas.

| Alternativa para Senses | Qué verá el cliente | Qué debe resolver el sistema |
|---|---|---|
| Etiquetas públicas diferenciadas | Nombres realmente útiles y aprobados por el negocio, con las tarifas correspondientes | Deben existir diferencias comunicables. No inventar equivalencias como Esencial o Preferente. |
| Servicio con precio inicial o rango | Una consulta individual desde 80 PEN, o un intervalo si el negocio lo autoriza | Es una orientación a nivel de servicio. No fijar la variante por orden, por precio ni por posición. |
| Precio exacto solo al identificar condiciones | Información descriptiva y, si hace falta, una pregunta útil sobre criterios públicos | Si la decisión exige una clasificación interna, aplazar la asignación. En A no afirmar que un humano tomó el caso. |

**Ejemplo decisivo.** La consulta de 90 PEN corresponde a dos variantes. «Quiero la de 90» puede identificar un nivel de precio, pero no una de esas dos filas. Si son indistinguibles públicamente, no preguntar «¿Senior o Máster?», inventar diferencias ni grabar la primera. Definir con producto qué puede seleccionarse a nivel de servicio según [DM-05 y §5 de datos](../design/DATA_MODEL.md). Si el flujo actual exige una variante, conservar la elección anterior hasta obtener evidencia suficiente. No crear estados nuevos sin decisión. El hecho de que exista un precio mínimo único tampoco equivale a consentimiento.

**Controles comunes propuestos**

1. Revisar cada fuente pública por tenant, incluidas descripción, condiciones, alias, instrucciones y documentos. Separar la información que puede usarse internamente para determinar elegibilidad de la que se puede mostrar o incluir en el contexto. Una etiqueta compartida por varias ofertas obliga a preservar el mapeo interno sin presentar alternativas ficticias.
2. Construir una vista pública coherente para búsqueda, consulta directa, redacción y validación de elección. Comprobar en servidor que las ofertas activas siguen siendo elegibles para ese negocio. No pasar nombres privados al LLM para pedirle que los oculte. Si se usan referencias de herramienta, que sean opacas y solo válidas para el contexto autorizado.
3. Investigar si la visibilidad y los nombres internos existentes permiten derivar en servidor la política de términos protegidos sin tabla adicional. Si una palabra es legítima en otro contexto o hay colisiones dentro del mismo negocio, resolver por contexto y detener la publicación ambigua. Un filtro global produciría falsos positivos. Un filtro limitado a los cinco resultados actuales dejaría huecos.
4. Usar una comprobación final común en las rutas de texto que puedan contener datos comerciales, incluidas respuestas tempranas, recomposición y errores públicos. Asegurar texto de crisis independiente de consultas fallidas. No volcar categorías privadas en trazas ni repetirlas al explicar un bloqueo. Verificar que el mensaje evaluado es el que llega al transporte y que una revocación previa invalida el pendiente.
5. Tratar historial, resúmenes, WM y resultados indexados antiguos como posibles vías de reaparición. Revisar la proyección al contexto nuevo sin reescribir historial, borrar memoria ni reindexar en esta revisión. No exponer referencias de categorías ya desactivadas. Verificar por separado candidatos generados antes de un cambio de código o política.

**Límite importante.** La exigencia de confidencialidad afecta al mensaje del asistente. Un cliente puede escribir el término en su propio mensaje. Evitar que el asistente lo ratifique. No confundir conservar el mensaje entrante en el historial con autorizar su repetición.

### P3. Separar permiso de precio, estrategia ante rebajas y efecto comercial

En la versión local, `minimumVariantQuote` calcula un mínimo sobre las ofertas recibidas y lo comunica con el nombre del ítem. Esto evita depender de la palabra Junior, pero no resuelve quién debe aplicar la estrategia. `priceInformation`, `recommendAlternatives` y `authorizedDiscount` tienen significados distintos. Usarlos como activador implícito del mínimo cambia el comportamiento de otros negocios. La ruta local además devuelve un texto fijo antes de la redacción normal.

| Opción | Coste de cambio | Garantía | Recomendación |
|---|---|---|---|
| Solo texto personalizado | Bajo, admite matices | No garantiza ni el importe ni cuándo aplicar la regla | Útil para estilo, insuficiente como autorización |
| Permisos actuales más mínimo automático | Bajo | Une recomendar y negociar. Puede cambiar otros negocios | No publicar así |
| Opción finita por negocio para solicitudes de rebaja | Puede necesitar contrato, valor inicial, persistencia y pruebas de revisión | Determinista y auditable. Separa el mínimo de un descuento real | Preferida si producto confirma que es una regla obligatoria |
| Mantener comportamiento conservador hasta decidir | Bajo | Impide imponer una estrategia no aprobada | Usar mientras falte autorización |

**Opción mínima para deliberar.** Mantener por defecto la respuesta sin negociación. Permitir, por decisión explícita de cada negocio, informar el menor precio oficial elegible del servicio ante una solicitud de rebaja. Valorar un único campo cerrado con dos conductas en lugar de un sistema de reglas. La denominación del campo, su alcance por negocio o por servicio y el valor para datos existentes requieren aprobación. No hay hoy un campo inequívoco para esta diferencia. La derivación y las promociones aprobadas conservan sus propias reglas. Una política de mínimo no puede anular la derivación obligatoria ni inventar descuentos.

| Petición y condiciones | Resultado propuesto |
|---|---|
| «Es caro» | Reconocer la objeción. No inferir una negociación, compra ni preferencia. |
| «¿Hay algo más barato?» | Usar alternativas pertinentes si están permitidas. Distinguir otra prestación de una tarifa menor del mismo servicio. |
| «Si pago hoy, ¿me dejas el paquete en 450?» con la política de Senses y el paquete identificado | «El precio más bajo que puedo ofrecerte por el paquete de ocho sesiones es de 490 PEN». Ninguna categoría, rebaja, selección ni promesa de cupo. Los 450 de evaluación psicológica pertenecen a otra familia. |
| La misma solicitud para consulta regular | Mínimo de 80 PEN si sigue siendo elegible. No deducir la tarifa a partir del nombre de una categoría. |
| Está elegida una variante más cara | Comunicar el mínimo como alternativa si corresponde y explicar solo diferencias públicas verificadas. No afirmar que se redujo el precio de la elección vigente. |
| Ya está en la opción más económica, hay empate o todas valen igual | Informar el mínimo si se autoriza. Evitar «hay otra más barata». Nunca desempatar automáticamente. |
| Quedan dos servicios plausibles | Preguntar por el servicio. Si solo es ambigua la categoría de una familia inequívoca, se puede informar el mínimo de la familia. |
| Precios ocultos, datos incompletos, moneda incoherente, familia parcial o precio desconocido | No anunciar un mínimo. Respetar permisos y límites, con respuesta prudente. No sustituir una tarifa ausente con un precio base. |
| Solo una oferta o una promoción acreditada | Decidir si procede reiterar el precio oficial. La promoción exige permiso y fuente expresa. En ausencia de fuente no prometerla aunque el permiso sea verdadero. |
| Petición combinada con elección, preferencia, atención humana o riesgo | Preservar prioridades y efectos explícitos. No retornar prematuramente si se omitiría una obligación protegida. |

Para verificar un mínimo hay que conocer el conjunto completo de variantes vigentes elegibles para esa prestación y las condiciones del cliente. No calcularlo sobre una página parcial, coincidencias de texto sin validar o el importe propuesto. Un precio «desde» no prueba disponibilidad. Si hay información reservada, cotizar al nivel agregado autorizado. No convertir el resultado en una selección en memoria ni en `commercial_state`. Comprobar qué referencia pública podrá retomar el turno siguiente.

## 5. Cómo evitar que cada conversación termine en una excepción de código

### P4. Reservar la redacción libre para lo que el modelo puede expresar con seguridad

El [diseño §12.2 y CE-V05](../design/CONVERSATION_ENGINE_DESIGN.md) contempla verificar evidencia y componer segmentos críticos si la salida libre resulta difícil de validar. No se requiere decidir ahora una arquitectura nueva. Conviene comparar las siguientes alternativas con los mismos diálogos y las mismas restricciones.

| Enfoque | Ventaja | Fallo que debe medirse |
|---|---|---|
| Mantener la guarda y ampliar patrones por frase | Resuelve una regresión puntual y conserva libertad de redacción | Nueva puntuación, paráfrasis, idioma o sector pueden generar más bloqueos o asociaciones equivocadas |
| Componer segmentos críticos desde hechos verificados | Asociación y moneda decididas en servidor. Menor dependencia del orden de palabras | Riesgo de una frase rígida o de que el resto del texto contradiga la cotización |
| Salida estructurada breve con referencias de hechos | Permite validar intención de cotizar, referencia y presentación antes del texto final | Una referencia puede ser incorrecta. Hay que probar interoperabilidad de herramientas, salida estructurada y memoria, coste y complejidad |

**Prueba mínima preferida.** El servidor resuelve la prestación y calcula un hecho comercial autorizado con su vínculo interno, revisión aplicable, forma de presentación y moneda. El modelo aporta explicación natural a partir de datos públicos. Para una cotización, el servidor compone solo la parte crítica y valida todo el mensaje, incluidos importes o promesas fuera de ese segmento. Si hay contradicción, respuesta segura sin cifra o bloqueo según el caso. No ejecutar otra vez mutaciones para rehacer el texto. No aprobar un nuevo contrato de Commercial Agent sin probar la API nativa y comparar con la solución mínima.

Evaluar por separado las consultas de catálogo. La señal semántica «comparación» no debería degradarse siempre en una búsqueda vacía seguida de expresiones en español o inglés. Estudiar si el contrato semántico existente puede aportar términos públicos verificables y limitar las consultas a los objetivos del turno. Mantener presupuesto de contexto, verificar que una segunda familia no quede fuera y exponer la insuficiencia de resultados al redactor. No construir un índice o buscador nuevo sin evidencia.

**Responsabilidad por módulo** según [PROJECT_STRUCTURE](../design/PROJECT_STRUCTURE.md). La configuración valida y deriva políticas. Catálogo determina elegibilidad, visibilidad y datos oficiales. El motor coordina la interpretación y el contexto. Control comercial decide y registra los efectos. La guarda verifica lo que se comunica. Canales vuelve a validar autorización y vigencia. Las reglas de precio y visibilidad deben tener un propietario único y ser consumidas por las rutas normales y tempranas.

### P5. Probar negocios que se contradicen intencionadamente

Usar dos negocios sintéticos con una misma versión de código y perfiles distintos. Mantener inicialmente el mismo modelo simulado para atribuir diferencias a configuración y datos. Las evaluaciones con modelos reales son posteriores, con autorización separada y con el catálogo de prueba aprobado para esa fase.

| Aspecto | A · Horizonte con política de Senses propuesta | B · Tienda ficticia de bicicletas |
|---|---|---|
| Oferta | Consulta y paquetes, clasificación interna | Bicicletas con variantes públicas, por ejemplo Junior y Senior |
| Identidad y estilo | Español cercano, breve | Técnico y formal, con un caso en inglés |
| Visibilidad | Categorías internas reservadas en todos los turnos | Los mismos términos son atributos legítimos. No suprimirlos por una regla global. |
| Petición de rebaja | Comunicar mínimo autorizado del servicio si se habilita | Mantener precio oficial sin sugerir automáticamente el producto inferior |
| Precio y conocimiento | PEN, duración y finalidad | Otra moneda de prueba compatible, talla y condiciones de entrega |
| Prueba crítica | Conservar contexto sin revelar el nivel ni cambiar selección | Nombrar la variante elegida y respetar su precio aunque exista una más barata |

Para demostrar causalidad, cambiar **una sola opción** en B manteniendo constantes el catálogo, el código, la consulta y los permisos restantes. Repetir en orden inverso e intercalado. Contrastar el mismo término privado en A y público en B. Verificar que cada perfil da el mismo resultado antes y después de ejecutar el otro. Un test que cambia simultáneamente la base protegida y los datos no demuestra Configuration First.

## 6. Decisiones que la segunda evaluación debe devolver

| ID | Decisión pendiente | Recomendación que se debe intentar refutar | Evidencia necesaria para aprobar |
|---|---|---|---|
| P1 | Transporte del perfil y contexto de ambos agentes | Base protegida común, datos de menor autoridad y mensaje actual una vez | Captura real en el borde de Mastra con historial, WM, Structured Output y pasos de herramienta, sin contaminación ni persistencia del bloque |
| P2 | Denominación pública y unidad de elección | No publicar categorías internas. Proyección segura por tenant y ninguna asignación arbitraria | Validar qué datos admite publicar Senses, cómo distinguir tarifas iguales y cómo revalidar antes del despacho |
| P3 | Estrategia de rebaja y precio inicial | Mínimo opcional, explícito y separado de permisos. Mantener conservadores a los negocios existentes | Tabla de permisos, estrategia y precedencia validada por producto. Si exige campo nuevo, presentar impacto y reversión antes de modificar el esquema |
| P4 | Composición de precios y recuperación de comparaciones | Probar primero composición mínima y consulta acotada respaldada por datos | Comparación contra la guarda actual con precios correctos, intercambiados, texto natural y casos de otros sectores. Cero efectos duplicados |
| P5 | Evidencia multitenant | Perfiles contradictorios, una compilación y cambios independientes | [Matriz de pruebas y dictamen](../validation/BL-A09_REVISION_MULTITENANT.md) con resultados, omisiones y alcance del canal |

### Preguntas para el responsable tras recibir la segunda opinión

1. ¿Qué debe ver el cliente de Senses en la primera consulta de precio de cada servicio, antes de pedir una rebaja? ¿Qué diferencias de tarifa está permitido explicar?
2. Si dos variantes son indistinguibles para el cliente, ¿puede quedar elegido solo el servicio, qué condición pública permite concretar la variante o corresponde intervención humana? No suponer que una etiqueta nueva resuelve la diferencia.
3. ¿El mínimo ante rebaja se habilita para todo el negocio o solo para ciertos servicios? ¿Qué ocurre si ya hay selección, falta un importe, existe una condición promocional o se pide una persona?
4. ¿Qué contenido adicional debe permanecer interno, incluidas denominaciones históricas y descripciones? Ya se confirmó la restricción para Junior, Senior y Máster en Senses.

### Orden de trabajo propuesto, sin autorización de ejecución

1. **Revisión independiente.** Clasificar cada hallazgo como confirmado, refutado o pendiente. Separar defectos contra requisitos vigentes de decisiones nuevas. Revisar especialmente los cambios aún sin commit.
2. **Criterios y pruebas antes de cambiar comportamiento.** Definir dos perfiles y casos negativos. Mantener sin alteraciones los artefactos de Golden 04–07. Separar pruebas históricas de robustez lingüística de las que certifican la política pública futura.
3. **Protecciones prioritarias.** Tras aprobación, verificar el transporte de datos y la proyección pública de entrada y salida. Resolver las vías de exposición antes de afinar estilo. Ensayar el contrato de visibilidad con campos existentes primero.
4. **Política comercial.** Presentar por separado cualquier cambio de modelo, API o decisión. Determinar cómo se aplicaría en A sin adelantar formularios C, cómo invalidar trabajos obsoletos y cómo regresar al comportamiento conservador. Un cambio de prompt desplegado por Git no implica automáticamente que cambie `config_revision`. Probar pendientes de una versión anterior.
5. **Validación.** Pruebas deterministas por componente y recorrido de envío autorizado con transporte simulado. Después, si se autoriza, evaluación selectiva de calidad. Golden 08 por sí sola no valida aislamiento, canal ni aceptación de la etapa A.

**Criterio para detener el avance.** Si se expone una clasificación protegida, se cotiza sin evidencia, se cambia la selección sin consentimiento, se mezclan negocios o se despacha una respuesta ya invalidada, mantener el caso bloqueante aunque el juez dé una nota alta. Si el problema es una expresión válida que el evaluador no reconoce, revisar la aserción sin relajar las invariantes. Conservar ambos resultados para auditoría.

**Alcance de esta entrega.** Solo documentación y análisis local. No cambia el motor, el prompt, las configuraciones, los datos de prueba, las migraciones, las políticas vigentes ni el resultado histórico de Golden. El dictamen de la segunda evaluación sigue pendiente.
