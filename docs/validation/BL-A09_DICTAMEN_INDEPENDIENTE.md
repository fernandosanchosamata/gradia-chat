# BL-A09 · Dictamen técnico independiente · Configuration First y Multitenant by Design

**Fecha:** 2026-12-20 · **Estado:** Informe entregado; P1–P5 no aprobadas · **Alcance:** solo análisis y documentación

Este informe es una segunda evaluación independiente. Preserva la [primera evaluación y su guía](BL-A09_REVISION_MULTITENANT.md) sin editarla y contrasta el diagnóstico propio con las [propuestas P1–P5](../development/BL-A09_CONFIGURATION_FIRST.md). No implementa cambios, no modifica datos, no ejecuta Evals pagadas, no hace commits ni despliega.

## 1. Dictamen ejecutivo

| Propuesta | Dictamen independiente | Motivo principal | Decisión/bloqueo |
|---|---|---|---|
| P1 · Autoridad del contexto | **Aceptar con ajustes** | El diseño §7.2 exige no mezclar datos libres con instrucciones privilegiadas. El código actual sí los mezcla y duplica el mensaje actual. La dirección es correcta, pero la propuesta debe acotarse y no presentar la separación de roles como garantía de seguridad. | Aprobar la representación mínima y limpiar la base protegida; validar el borde real de Mastra antes de cerrar. |
| P2 · Visibilidad y elección | **Aceptar como prioridad bloqueante, con condiciones** | Hecho confirmado: el catálogo proyecta descripciones no verificadas como públicas, H13 marca las categorías como públicas y la guarda no conoce términos protegidos por negocio. También hay ambigüedad real de elección cuando dos variantes comparten precio/etiqueta pública. | Primero corregir datos, proyección, guarda y criterios con los campos existentes. Cualquier campo nuevo o cambio de unidad de selección requiere aprobación de producto y modelo. |
| P3 · Estrategia comercial | **Rechazar la publicación de la táctica implícita actual; ajustar la propuesta a una opción cerrada y explícita** | El mínimo ante rebaja está activado por permisos generales (`priceInformation` + `recommendAlternatives`), no por una estrategia del negocio. Otro negocio con los mismos permisos heredaría la táctica y además se devuelve texto fijo que ignora el estilo configurado. | No publicar el diff local así. Mantener comportamiento conservador. Decidir alcance y valor por negocio solo con aprobación; si procede, un único campo cerrado con default `refuse`. |
| P4 · Cotización y búsqueda | **Aceptar la dirección; evidencia insuficiente para adoptar un contrato nuevo de agente** | La guarda actual depende de regex, frases y dos monedas hardcodeadas. Se reprodujo que bloquea cotizaciones válidas en otra moneda y acepta importes no verificados en esa misma moneda. La composición mínima puede ser mejor, pero debe compararse antes de decidir arquitectura. | Separar primero divisa/formato oficial de la guarda y hacerla fail-closed. Probar composición mínima contra guarda actual con las mismas muestras; posponer salida estructurada si no aporta evidencia. |
| P5 · Dos negocios | **Aceptar con condiciones y priorizar un subconjunto** | Es la prueba que falta para RNF-MNT-03 y la única forma de demostrar causalidad por configuración. La matriz T01–T17 es valiosa, pero usar solo una moneda «compatible» oculta el defecto de moneda y la matriz completa no debe sustituir las protecciones críticas. | Ejecutar primero T01/T02/T04/T06/T07/T08/T09/T10/T11/T15/T17 con modelos simulados. No confundir con evidencia de calidad LLM; Golden 08 no se recomienda todavía. |

**Conclusión sobre incorporar nuevos negocios sin modificar el núcleo.** Hoy sí se puede incorporar un negocio en español o inglés, con moneda PEN/USD, catálogo y conocimiento propios, configuración de perfil y políticas booleanas, sin tocar código central. **No se cumple Configuration First completo** para un negocio que necesite otra moneda, otro idioma, una estrategia de rebaja distinta, descripciones públicas/privadas separadas, protección de denominaciones internas o una unidad de selección a nivel de servicio: en esos casos el comportamiento depende de reglas o textos del núcleo. Multitenant by Design tiene buenas bases de aislamiento en los caminos inspeccionados, pero falta la evidencia de dos negocios con reglas opuestas en el mismo ejecutable.

**Dictamen sobre Golden 08.** No prepararlo todavía. Existen bloqueantes confirmados de confidencialidad/proyección, una táctica comercial global sin aprobación y una brecha de guarda en moneda. Golden 08 no sustituye esas pruebas deterministas ni la matriz P5. Cualquier lote pagado futuro requiere autorización separada de alcance, tope, identificador, registro y bloqueo nuevos.

## 2. Versión revisada, evidencia y límites

### 2.1 Archivos y estado

- Rama `main`; último commit `99b31dc`. **No se consultó el remoto.**
- Árbol compartido con cambios sin commit. Se verificó que los siete hashes de `git hash-object` coinciden con la tabla de [la guía](BL-A09_REVISION_MULTITENANT.md#1-qué-versión-se-revisó).
- Hay además archivos de documentación/evidencia locales sin commit (Golden 07, Naturalidad, propuestas y guía). El análisis distingue código de commit frente a diff local.
- No se modificó código, esquema, configuración, fixtures ni datos de staging durante esta evaluación.

### 2.2 Comprobaciones ejecutadas

Entorno local Windows, PowerShell, Node 24.22.1, Vitest 5.1.2. Solo fuentes, dependencias instaladas y funciones puras; sin claves, red externa, proveedor de pago ni base de datos.

**E1 · Pruebas unitarias existentes.** Comando de la guía sobre cuatro archivos:

```powershell
& ..\..\node_modules\.bin\vitest.cmd run src/tests/unit/assistant-config.test.ts src/tests/unit/catalog-contracts.test.ts src/tests/unit/conversation-engine.test.ts src/tests/unit/a09-horizonte-13.test.ts
```

Resultado: **4 archivos, 28 pruebas aprobadas**. Esto acredita los contratos actuales, no la política pendiente. Varias aserciones actuales premian categorías que el responsable yaconfirmó como internas.

**E2 · Comprobación propia del transporte con modelo simulado.** Se instanciaron agentes con `buildAssistantInstructions` y el contexto comercial serializado por `serializeTurnContext`, siguiendo el camino actual de `engine.ts`. Con el perfil A se capturó que:

- roles del prompt: `system`, `user`;
- el mensaje de sistema contiene nombre comercial, instrucciones personalizadas, mensaje actual y documento;
- `MSG_A` aparece **2 veces** en el prompt;
- el mismo patrón se observó en la guía para ambos perfiles.

No se ejecutaron el motor completo, memoria nativa, tools, Structured Output ni proveedor real en esta prueba.

**E3 · Guarda aislada.** Se llamó `guardCandidateResponse` con contexto sintético. Resultados observados:

| Entrada | Contexto | Resultado |
|---|---|---|
| `La Bicicleta cuesta 500 EUR.` con oferta EUR 500 | precio permitido | `guard_ungrounded_price` (cotización válida bloqueada) |
| `La Bicicleta cuesta EUR 500.` con oferta EUR 500 | precio permitido | `ok: true` (aceptada sin comprobar la moneda) |
| `La Bicicleta cuesta EUR 999.` | oferta EUR 500 | `ok: true` (**importe no autorizado aceptado**) |
| `La Bicicleta está a 999 EUR.` | oferta EUR 500 | `ok: true` (**importe no autorizado aceptado**) |
| `Tenemos Junior y Senior.` con `internalValues: ['Junior','Senior']` | precios permitidos | `guard_internal_exposure` |
| `Puedo ofrecerte un descuento.` | descuentos deshabilitados | `ok: true` |
| `Hay disponibilidad confirmada para hoy.` | sin estado de disponibilidad | `ok: true` |

**E4 · Fixture H13.** En `evaluations/datasets/a09-horizonte-13.json`, las 16 variantes están marcadas `visibility: public`; 15 de 16 tienen `publicLabel` y `description` con `Junior`, `Senior` o `Máster`. La prueba unitaria H13 exige que las variantes sean públicas y sus etiquetas únicas ([`a09-horizonte-13.test.ts:97-118`](../../apps/backend/src/tests/unit/a09-horizonte-13.test.ts)); el arnés de integración exige además que H13V-1 responda con esas categorías y que GC45/L01 elijan `Senior` ([`conversation-engine.integration.test.ts:685-707`](../../apps/backend/src/tests/integration/conversation-engine.integration.test.ts)). Esto contradice la regla comunicada por el responsable y RF-CAT-05/RF-ENG-09/RNF-QUA-06.

**Límites.** Sin suite completa, integración/seguridad, base de datos local, reinicio, compilación, carga, canal real, staging, WhatsApp, Evals pagadas ni prueba con proveedor real. Los resultados son de inspección, funciones puras y un mock de Mastra. No se acepta ningún BL por estas comprobaciones.

## 3. Diagnóstico propio antes de contrastar P1–P5

### 3.1 Lo que sí sostiene el diseño multitenant y la configuración

- **Tenant resuelto en servidor.** Las rutas CRM autorizan permisos y obtienen el tenant de la membresía ([`crm-service.ts:67-102`](../../apps/backend/src/application/crm-service.ts), [`permissions.ts:24-60`](../../apps/backend/src/modules/identity/permissions.ts)). El repositorio de asistente lee y actualiza por `tenant_id` ([`assistant-repository.ts:110-199`](../../apps/backend/src/modules/assistant-config/assistant-repository.ts)).
- **Configuración estricta por negocio.** Las seis secciones están cerradas con `strictObject`; no se admite `tenantId`, `systemPrompt` ni contadores en la entrada ([`assistant-schema.ts:8-64`](../../apps/backend/src/modules/assistant-config/assistant-schema.ts)). Cambiar configuración incrementa `config_revision`; activar/desactivar incrementa `activation_epoch`.
- **Aislamiento de datos y memoria en los caminos revisados.** Catálogo, conocimiento, conversaciones, estado comercial y Working Memory se consultan con tenant y RLS; el motor valida revisión, activación, modo, suspensión y epochs antes de procesar. El hilo y el recurso se derivan de servidor ([`native-memory.ts:71-113`](../../apps/backend/src/modules/conversation-engine/native-memory.ts)). Existe evidencia histórica Alpha/Beta, aunque no la matriz de políticas opuestas.
- **Control Plane separado del LLM.** Selección y preferencia se validan en dominio con `authorizedOfferRefs`, hechos aceptados y elegibilidad vigente ([`commercial-service.ts:186-285`](../../apps/backend/src/modules/commercial-control/commercial-service.ts)); las tools no reciben IDs del modelo para selección.
- **El perfily la política efectiva se construyen en cada turno.** El motor carga el asistente vigente, construye el snapshot de políticas y usa el catálogo del tenant ([`engine.ts:323-377`](../../apps/backend/src/modules/conversation-engine/engine.ts)).

### 3.2 Brechas y hechos que limitan Configuration First / Multitenancy

| ID | Hallazgo observado | Referencia | Consecuencia |
|---|---|---|---|
| F1 | Los datos libres del negocio, el mensaje actual y los documentos se concatenan en `instructions` de sistema de ambos agentes; el mensaje actual se pasa además como entrada `generate`. | [`assistant-instructions.ts:134-154`](../../apps/backend/src/modules/assistant-config/assistant-instructions.ts), [`engine.ts:362-377`](../../apps/backend/src/modules/conversation-engine/engine.ts), [`engine.ts:716-751`](../../apps/backend/src/modules/conversation-engine/engine.ts), [`agent-context.ts:12-14`](../../apps/backend/src/modules/conversation-engine/agent-context.ts) | Incumple diseño §7.2/CE-06: datos de autoridad limitada comparten privilegio con reglas base. E2 reproduce duplicación del inbound. |
| F2 | La base protegida contiene ejemplos y vocabulario de Senses: `("Sobre la orientación vocacional...")` y la forma de moneda `("PEN" o "soles")`. | [`assistant-instructions.ts:23-25`](../../apps/backend/src/modules/assistant-config/assistant-instructions.ts) | Tensión con §7.2 y RNF-MNT-03. Otro negocio recibe vocabulario del piloto. |
| F3 | La guarda hardcodea monedas PEN/USD y formas `s/`, `soles`, `dólares`, verbos de precio en español/inglés y frases de duración/informe. | [`output-guard.ts:55-86`](../../apps/backend/src/modules/conversation-engine/output-guard.ts), [`output-guard.ts:218-252`](../../apps/backend/src/modules/conversation-engine/output-guard.ts) | Un negocio con EUR/MXN/COP puede recibir un precio no autorizado sin bloqueo o tener bloqueada una cotización válida (E3). Para otra moneda/idioma hay que modificar el núcleo. |
| F4 | La guarda no verifica promesas de descuento en texto ni disponibilidad; solo porcentajes si el descuento está deshabilitado. | [`output-guard.ts:306-318`](../../apps/backend/src/modules/conversation-engine/output-guard.ts) | E3 muestra `Puedo ofrecerte un descuento.` y `Hay disponibilidad confirmada para hoy.` aceptadas con políticas deshabilitadas/sin estado. |
| F5 | El mínimo ante rebaja se activa por `priceInformation && recommendAlternatives` en el diff local, no por una decisión de estrategia del negocio. Se devuelve texto fijo antes de la redacción normal. | [`engine.ts:97-112`](../../apps/backend/src/modules/conversation-engine/engine.ts), [`engine.ts:480-483`](../../apps/backend/src/modules/conversation-engine/engine.ts), [`engine.ts:557-569`](../../apps/backend/src/modules/conversation-engine/engine.ts) | Cualquier negocio con esos permisos hereda la táctica; ignora tono/extensión configurados y se mezcla con la lógica de precio/recomendación. No hay campo en el contrato actual. |
| F6 | El catálogo y el fixture H13 confunden visibilidad con publicación: `variantOffer` siempre entrega `variant.description`; la búsqueda consulta esa descripción y la de ítem/condiciones; H13 marca 16/16 variantes públicas y 15 etiquetas/descripciones con las categorías. | [`catalog-repository.ts:61-108`](../../apps/backend/src/modules/catalog/catalog-repository.ts), [`catalog-repository.ts:129-153`](../../apps/backend/src/modules/catalog/catalog-repository.ts), [`catalog-repository.ts:242-281`](../../apps/backend/src/modules/catalog/catalog-repository.ts), [`a09-horizonte-13.json`](../../evaluations/datasets/a09-horizonte-13.json) | La regla de negocio «Junior/Senior/Máster son internos» no se cumple en datos/criterios. No hay una vista pública separada de la administrativa ni clasificación de descripciones. |
| F7 | No existe política de términos protegidos por tenant en la guarda; `internalValues` recibe IDs y referencias, no nombres internos derivados de la visibilidad. | [`engine.ts:790-807`](../../apps/backend/src/modules/conversation-engine/engine.ts), [`output-guard.ts:283-288`](../../apps/backend/src/modules/conversation-engine/output-guard.ts) | E3 muestra que una categoría solo se bloquea si alguien la añade manualmente. Un filtro global produciría falsos positivos en el negocio B donde la palabra es pública. |
| F8 | La selección a nivel de ítem está prohibida si el ítem tiene cualquier variante; dos variantes con misma etiqueta/precio pueden quedar indistinguibles; el motor puede recibir `offerRef` y el modelo propone referencias. | [`catalog-repository.ts:221-236`](../../apps/backend/src/modules/catalog/catalog-repository.ts), [`working-memory.ts:98-121`](../../apps/backend/src/modules/conversation-engine/working-memory.ts), [`engine.ts:413-461`](../../apps/backend/src/modules/conversation-engine/engine.ts) | Sin decisión de producto no se puede distinguir «la de 90»; no asignar automáticamente la primera. Un cambio de unidad de selección toca catálogo/Control Plane/estado. |
| F9 | Varias rutas de texto tempranas (aclaración, denegación de rebaja, seguridad, mínimo) son cadenas fijas y no pasan por la guarda común; la guarda mínima se llama aislada solo en `minimumVariantQuote`. El Send Gate revalida estado/revisiones, no contenido. | [`engine.ts:465-474`](../../apps/backend/src/modules/conversation-engine/engine.ts), [`engine.ts:557-585`](../../apps/backend/src/modules/conversation-engine/engine.ts), [`send-gate.ts:59-113`](../../apps/backend/src/modules/channels/send-gate.ts) | RNF-QUA-06 pide controles sobre el flujo real de envío. Las cadenas estáticas son seguras hoy, pero la inconsistencia de rutas y estilo es deuda de configuración y de verificación. |
| F10 | La búsqueda de comparaciones depende de frases concretas y de límites de página; la búsqueda de catálogo no normaliza acentos y usa subcadena SQL. | [`engine.ts:76-95`](../../apps/backend/src/modules/conversation-engine/engine.ts), [`engine.ts:503-521`](../../apps/backend/src/modules/conversation-engine/engine.ts), [`catalog-contracts.ts:53-65`](../../apps/backend/src/modules/catalog/catalog-contracts.ts), [`catalog-repository.ts:137-154`](../../apps/backend/src/modules/catalog/catalog-repository.ts) | Una paráfrasis/idioma distinto puede no recuperar una segunda familia; no se debe concluir inexistencia desde una página parcial. |
| F11 | El idioma está limitado a `es`/`en` en el esquema, la migración y las regex del motor. | [`assistant-schema.ts:10`](../../apps/backend/src/modules/assistant-config/assistant-schema.ts), [`20261217000001_m01_identity_foundation.sql:67`](../../supabase/migrations/20261217000001_m01_identity_foundation.sql) | Un negocio en otro idioma exige cambio de esquema y reglas. Es una limitación de MVP que debe declararse o resolverse con decisión. |
| F12 | Los cambios de prompt/código desplegados no incrementan por sí mismos `config_revision` ni quedan registrados en el mensaje pendiente; solo cambios de datos/configuración disparan la invalidación existente. | [`send-gate.ts:73-79`](../../apps/backend/src/modules/channels/send-gate.ts), [`20261219000001_m05_dispatch_revision.sql:56-75`](../../supabase/migrations/20261219000001_m05_dispatch_revision.sql) | T15/T07: un pendiente generado con código/guarda anterior puede quedar elegible tras desplegar una versión nueva si no cambió ninguna revisión de datos. No es bloqueante para P1–P5, pero debe entrar en la decisión de publicación. |

### 3.3 ¿Se puede incorporar un negocio nuevo sin tocar el núcleo?

| Necesidad del negocio nuevo | Estado actual | ¿Requiere código central? |
|---|---|---|
| Nombre, idioma es/en, contexto, tono, formalidad, extensión, emojis e instrucciones libres | Configuración persistida y validada | No |
| Catálogo/conocimiento con tenant, precios, variantes y RLS | Servicios multitenant existentes | No, siempre que el negocio use PEN/USD y visibilidad bien curada |
| Otra moneda ISO 4217 admitida por el esquema del catálogo | El esquema permite `char(3)` pero la guarda solo entiende PEN/USD | **Sí** (corregir guarda o restringir el catálogo de forma explícita) |
| Otra lengua distinta de es/en | Esquema y regex cerrados | **Sí** |
| Estrategia distinta de rebaja/precio inicial | No existe campo; la táctica local depende de permisos | **Sí** (campo cerrado) |
| Descripción administrativa privada + descripción pública distinta | Un único campo `description` por ítem/variante | **Sí** si el negocio necesita ambas; con datos curados puede evitarse temporalmente |
| Ocultar una categoría interna y seguir ofreciendo su tarifa | Existe `visibility`/`public_label`, pero la descripción y búsqueda siguen proyectando texto no verificado; no hay términos protegidos por tenant | **Sí** para la protección determinista completa |
| Seleccionar solo el servicio cuando hay variantes indistinguibles | El repositorio impide seleccionar el ítem si existe cualquier variante | **Sí** si producto lo exige |
| Catálogo/conocimiento y conversaciones aislados | RLS, tenant servidor, Control Plane y Send Gate | No en los caminos inspeccionados; falta prueba integral de dos negocios |

## 4. Contrastación detallada de P1–P5

### P1 · Construir un contexto efectivo por turno con autoridad explícita

**Dictamen:** **Aceptar con ajustes.** La dirección responde a una desviación confirmada del diseño, no es una preferencia opcional. Los ajustes son de alcance, representación y evidencia.

**Evidencia a favor**

- El diseño §7.2 prohíbe concatenar datos libres en instrucciones de mayor privilegio y pide el mensaje actual exactamente una vez ([`CONVERSATION_ENGINE_DESIGN.md:298-307`](../design/CONVERSATION_ENGINE_DESIGN.md)).
- `buildAssistantInstructions` devuelve bloques separados, pero `systemPrompt` los une; ambos agentes añaden `DATOS DEL TURNO` al mismo texto de sistema ([`assistant-instructions.ts:134-154`](../../apps/backend/src/modules/assistant-config/assistant-instructions.ts), [`engine.ts:372-377`](../../apps/backend/src/modules/conversation-engine/engine.ts), [`engine.ts:716-724`](../../apps/backend/src/modules/conversation-engine/engine.ts)).
- E2 reproduce que perfil, guía, mensaje y documento llegan a `system` y que el inbound aparece dos veces. El historial efectivo no incluye el inbound (`seq < beforeSeq`), pero el motor lo añade como mensaje de usuario y el contexto JSON también lo contiene ([`conversation-repository.ts:609-633`](../../apps/backend/src/modules/conversations/conversation-repository.ts), [`engine.ts:731-738`](../../apps/backend/src/modules/conversation-engine/engine.ts)).

**Riesgos y puntos a cuestionar**

1. **La separación de roles no concede seguridad.** El servidor sigue decidiendo tenant, permisos, elegibilidad, selección y salida. La propuesta debe decirlo y no usar el rol como control de seguridad.
2. **No crear un «ensamblador» como framework si basta una función mínima.** Ya existe un constructor de bloques y un contexto por turno sin estado compartido. La intervención mínima es construir la lista de mensajes y roles en el módulo de contexto/engine, sin nuevo subsistema, almacén ni plantilla dinámica.
3. **Contradicción con la tabla «Exclusivo del servidor».** P1 propone no enviar identificadores persistentes, pero el contexto actual envía `offerRef`, `itemRef`, `documentId` y referencias recientes al modelo ([`agent-context.ts:54-60`](../../apps/backend/src/modules/conversation-engine/agent-context.ts), [`agent-context.ts:78-124`](../../apps/backend/src/modules/conversation-engine/agent-context.ts)). Las tools de selección ya usan un cierre del servidor y no necesitan IDs del modelo (`commercial-tools.ts:22-31`). Conviene sustituir IDs persistentes por alias públicos o un índice local del turno, y mantener el mapeo en servidor; esto reduce la superficie que P2 también quiere cerrar.
4. **Riesgo de transporte.** Mover el bloque JSON a un mensaje de rol `user` puede hacer que el modelo lo confunda con el mensaje del cliente, lo guarde en memoria, lo duplique o altere el último turno. P1 lo advierte correctamente. Hay que probar el borde real con: Agent de Mastra, Structured Output, `preparestep`/tools, `memory` readOnly, WM nativa y reinicio. La prueba E2 es solo un experimento de forma.
5. **Lectores de pruebas acoplados al sistema.** `extractTurnContextFromPrompt` y los modelos deterministas leen el contexto desde mensajes de sistema ([`agent-context.ts:31-52`](../../apps/backend/src/modules/conversation-engine/agent-context.ts)). Deben migrarse a capturar el contenido en el borde del modelo; no copiar el bloque dos veces para conservar pruebas viejas.
6. **Base protegida.** P1 debe incluir la limpieza del ejemplo vocacional y de `PEN`/`soles` en la base protegida (F2) y subir la versión de prompt. Cambiar la base puede alterar naturalidad/estilo; no se debe publicar como mejora cerrada sin evaluación selectiva separada.

**Alternativa más sencilla recomendada**

- Mantener el prompt base y los valores cerrados derivados del servidor en el mensaje de sistema con una descripción fija de la semántica de los bloques.
- Pasar perfil, guía libre, interpretación aceptada, hechos públicos y resultados de acciones como **datos delimitados de menor autoridad** en una representación validada con Mastra; el inbound real es el último mensaje y aparece una sola vez.
- Excluir del contexto del modelo IDs persistentes y contenido administrativo innecesario; el servidor conserva el mapeo.
- No aprobar un contrato de agente nuevo ni una reescritura de Mastra; medir primero la forma mínima con historial, WM y una tool.

**Impacto en otros negocios:** mejora la separación de cualquier tenant y reduce el riesgo de que una guía libre sustituya reglas protegidas. No cambia por sí solo la calidad de respuesta ni el aislamiento de almacenamiento.

**Pruebas faltantes / aprobación:** captura en el borde del modelo con historial, WM, Structured Output, tools y reinicio; casos con dos perfiles y marcadores exclusivos; prueba de no persistencia/duplicación; autorización de implementación y de versión de prompt. No se requiere ejecución pagada para la prueba determinista; la validación con proveedor real se decide aparte.

### P2 · Separar variante administrativa, oferta pública y elección confirmada

**Dictamen:** **Aceptar como prioridad bloqueante, con condiciones y decisiones de producto pendientes.** Es el hallazgo con más impacto de confidencialidad y de configuración.

**Evidencia a favor**

- `isVariantEligible` permite variantes internas con `public_label`, y `variantOffer` proyecta siempre `variant.description`; la búsqueda coincide también contra esa descripción ([`catalog-repository.ts:61-108`](../../apps/backend/src/modules/catalog/catalog-repository.ts), [`catalog-repository.ts:129-153`](../../apps/backend/src/modules/catalog/catalog-repository.ts)). `getEligibleSelectionRepository` repite la proyección ([`catalog-repository.ts:242-281`](../../apps/backend/src/modules/catalog/catalog-repository.ts)).
- El esquema M02 tiene un único `description` por ítem y por variante, y `commercial_conditions` en el ítem ([`20261217000003_m02_catalog.sql:7-38`](../../supabase/migrations/20261217000003_m02_catalog.sql)); no existen dos planos de descripción.
- H13 y sus pruebas exigen visibilidad pública y etiquetas con Junior/Senior/Máster (E4). El responsable confirmó que son internas en Senses. El Golden 07 L02-5/6 ya mostró exposición; los resultados históricos deben conservarse, pero no valen como aceptación de la política futura.
- La guarda bloquea una denominación solo si el llamador la añade a `internalValues` (E3 y guía E3). El motor actual pasa IDs/referencias, no nombres internos derivados por tenant.
- La elección de variantes: `searchCatalogRepository` devuelve todas las variantes elegibles del ítem; el estado comercial exige variante; `getEligibleSelectionRepository` no permite seleccionar el ítem si tiene alguna variante ([`catalog-repository.ts:221-236`](../../apps/backend/src/modules/catalog/catalog-repository.ts)). Si dos variantes son indistinguibles públicamente, no hay una regla de servidor que impida que una referencia del modelo decida una fila. `deriveCommunicatedOfferRefs` omite nombres duplicados, pero un `offerRef` explícito aceptado por el motor puede llegar a selección ([`working-memory.ts:98-121`](../../apps/backend/src/modules/conversation-engine/working-memory.ts), [`engine.ts:413-461`](../../apps/backend/src/modules/conversation-engine/engine.ts), [`engine.ts:635-673`](../../apps/backend/src/modules/conversation-engine/engine.ts)).

**Decisiones que no puede tomar el análisis técnico**

1. **Qué verá el cliente de Senses en la primera consulta de precio:** etiquetas públicas diferenciadas, precio inicial/rango por servicio o precio exacto solo tras condiciones. No inventar equivalencias como «Esencial» o «Preferente»; no fijar variante por orden, precio o posición.
2. **Qué hacer con dos variantes del mismo importe** (por ejemplo, dos de 90 PEN): si se puede seleccionar solo el servicio, qué condición pública concreta la variante, o si requiere intervención humana. El modelo actual no permite seleccionar el ítem con variantes; ampliarlo es un cambio de dominio, no un parche de prompt.
3. **Contrato de descripciones.** Primero se debe intentar con los campos existentes: tratar toda descripción/condición/alias que se proyecte como texto público revisado y no poner metadatos internos en ella. Si el negocio necesita mantener una descripción administrativa privada y otra pública, presentar un cambio mínimo de contrato y persistencia (posible columna adicional) con impacto, migración, RLS/grants, provisioner y reversión. No reutilizar un campo libre como almacén de reglas.
4. **Contenido adicional interno:** qué palabras, denominaciones históricas, descripciones y documentos deben quedar protegidos. La regla ya confirmada cubre Junior/Senior/Máster en Senses; no se debe inventar una lista universal.

**Ajustes mínimos recomendados**

- Crear una **vista pública coherente** usada por búsqueda, `getOffer`, redacción, selección y verificación de elegibilidad. Debe filtrar por tenant/estado/visibilidad y no incluir campos administrativos.
- Derivar en servidor los **términos protegidos por tenant** desde metadatos internos existentes siempre que sea posible (por ejemplo, nombre interno de variante que no sea su etiqueta pública), sin tabla adicional si alcanza. Resolver colisiones dentro del mismo negocio; no aplicar un filtro global ni limitar la comprobación a los cinco resultados de la página.
- Aplicar comprobación final común a **todas las rutas de texto**, incluidas respuestas tempranas, recomposición y errores públicos. Si se bloquea por término protegido, usar una respuesta segura que no repita el término ni lo incluya en logs; no dejar al usuario sin respuesta cuando exista una alternativa segura autorizada. El texto de crisis debe seguir disponible aunque falle catálogo/generación.
- **No pasar nombres privados al LLM pidiéndole que los oculte.** La proyección ya debe excluirlos; la guarda es la última barrera. Esto encaja con P1 (no enviar IDs/nombres internos innecesarios).
- Revisar historial, WM, resúmenes y resultados indexados antiguos como vías de reaparición; proyectar sin borrar/reescribir historial ni reindexar en esta revisión. Un cliente puede escribir el término en su mensaje; el asistente no debe ratificarlo ni repetirlo.
- Verificar que una revocación de visibilidad/configuración invalida pendientes antes del despacho (Send Gate ya compara revisiones; falta cubrir el caso de cambio de código/prompt de F12).
- Corregir H13 y sus expectativas **en una copia/criterio futuro**, conservando los artefactos históricos. Separar pruebas de robustez lingüística de las que certifican la política pública futura. En B, exigir el uso de la palabra cuando sea pública y legítima.

**Impacto en otros negocios:** la proyección y la protección deben ser por tenant. Si se implementa mal con una lista global, se bloqueará un nombre legítimo en el negocio B (P5). Si se resuelve por datos existentes, B no requiere cambios de código.

**Pruebas faltantes / aprobación:** T06, T07, T08, T10, T15 de la matriz; prueba de búsqueda/`getOffer`/selección con variante interna sin etiqueta, con etiqueta válida, descripción no pública y etiquetas coincidentes; aprobación de producto para presentación, unidad de selección y cualquier cambio de esquema.

### P3 · Separar permiso de precio, estrategia ante rebajas y efecto comercial

**Dictamen:** **Rechazar la publicación del comportamiento implícito actual; ajustar la propuesta a un campo cerrado, opcional y explícito.** La dirección de separar autorización de estrategia es correcta; la propuesta mínima es razonable solo si producto confirma que la regla es obligatoria.

**Evidencia a favor del diagnóstico**

- No existe en el contrato actual un campo de estrategia de precio inicial/rebaja ([`assistant-schema.ts:43-50`](../../apps/backend/src/modules/assistant-config/assistant-schema.ts)).
- El diff local activa `minimumVariantQuote` cuando `priceInformation && recommendAlternatives`, ante intents de descuento y una regex de frases, y devuelve texto fijo ([`engine.ts:97-112`](../../apps/backend/src/modules/conversation-engine/engine.ts), [`engine.ts:480-483`](../../apps/backend/src/modules/conversation-engine/engine.ts), [`engine.ts:557-569`](../../apps/backend/src/modules/conversation-engine/engine.ts)). La prueba local `Golden 07 · mínimo...` exige ese comportamiento con esos permisos ([`conversation-engine.integration.test.ts:1946-1980`](../../apps/backend/src/tests/integration/conversation-engine.integration.test.ts)).
- Un negocio que quiera «no negociar» pero permita precios y recomendaciones hereda la táctica. Otro que quiera informar el mínimo pero no recomendar alternativas no la recibe. Esto une dos permisos con significados distintos.
- La propuesta ya señala que la ruta local devuelve texto fijo antes de la redacción normal; eso ignora el perfil de comunicación y el idioma más allá de es/en.
- `authorizedDiscount` es un permiso booleano sin fuente de promociones registrada; el mínimo oficial de una variante no es un descuento negociado. No confundir ambos conceptos.

**Ajustes y alternativa mínima**

1. Mantener por defecto el comportamiento conservador (no ofrecer rebaja) y **retirar de publicación** la táctica implícita del diff.
2. Si producto confirma que la regla es obligatoria, valorar primero un **único campo cerrado a nivel de asistente** (dos conductas: denegar o informar el menor precio oficial elegible), por ejemplo `discountResponse: 'refuse' | 'quote_minimum'`, con valor por defecto `refuse` para filas existentes. Es más simple que una política por servicio; si se necesita por servicio, presentar antes el coste de contrato/persistencia/pruebas.
3. La implementación, solo tras aprobación, requiere migración, actualización de `assistant-schema`, repositorio, snapshot de políticas, serialización y pruebas; `config_revision` debe aumentar para invalidar turnos; la interfaz de edición pertenece a C y no se adelanta.
4. La respuesta debe seguir siendo determinista en el importe y la asociación, pero puede integrarse con la composición mínima/F4 en vez de ser un texto fijo: el servidor decide el hecho y la moneda; la redacción respeta idioma/estilo y la guarda verifica todo. No crear un estado comercial por cotizar ni una selección.
5. Mantener las precedencias: seguridad urgente, derivación obligatoria, atención humana, selección explícita y petición combinada tienen prioridad sobre la táctica de rebaja. El mínimo no anula una derivación ni inventa promoción.
6. Si el mínimo se calcula, debe hacerse sobre el conjunto completo de variantes vigentes/eligibles del servicio, no sobre una página parcial, coincidencias sin validar ni el importe propuesto. No convertir el resultado en selección ni en `commercial_state`.

**Impacto en otros negocios:** con el campo ausente/default conservador, ningún negocio hereda negociación. Un negocio B con variantes públicas puede mantener su precio oficial sin sugerir automáticamente el producto inferior.

**Pruebas faltantes / aprobación:** T09/T11/T15; matriz de permisos × estrategia × pedidos combinados; verificar que cambiar solo el campo altera el comportamiento y no el catálogo; probar que la respuesta fija no ignora estilo/idioma; aprobación de producto sobre alcance por negocio o servicio, nombre/valor del campo, migración y comportamiento por defecto.

### P4 · Reservar la redacción libre para lo que el modelo puede expresar con seguridad

**Dictamen:** **Aceptar la dirección; evidencia insuficiente para decidir el mecanismo.** La propuesta identifica correctamente el problema, pero no demuestra todavía que la composición mínima o la salida estructurada sean mejores que la guarda actual en las mismas muestras.

**Evidencia del problema**

- La guarda usa patrones de frase y una lista cerrada de monedas/verbos ([`output-guard.ts:55-86`](../../apps/backend/src/modules/conversation-engine/output-guard.ts)); E3 confirma falsos positivos y falsos negativos con EUR. El código es específico de Senses en frases de duración/informe; otro sector puede chocar con ellas ([`output-guard.ts:218-252`](../../apps/backend/src/modules/conversation-engine/output-guard.ts)).
- Acepta promesas de descuento en palabras y disponibilidad sin estado (E3). No hay verificación de evidencia de disponibilidad en la interfaz de la guarda.
- El historial de Golden muestra que la guarda ha bloqueado cotizaciones correctas por puntuación y asociación, y que los patrones se han ampliado repetidamente (GC22-2, L02-1, GC06-1). Esto es señal de fragilidad lingüística, no de una garantía general.
- La búsqueda de comparaciones tiene expresiones concretas, divide en dos términos y usa límites de página ([`engine.ts:86-95`](../../apps/backend/src/modules/conversation-engine/engine.ts), [`engine.ts:503-521`](../../apps/backend/src/modules/conversation-engine/engine.ts)); no debe concluir ausencia por una consulta incompleta.

**Evaluación de las alternativas**

- **Ampliar patrones:** barato y conserva libertad, pero no resuelve el problema estructural de moneda/idioma/sector y añade deuda de regresiones.
- **Composición determinista de segmentos críticos:** alineada con diseño §12.2 y CE-V05. Es preferible como primera prueba: el servidor resuelve la prestación y produce un hecho comercial autorizado (oferta pública, ítem, moneda, importe, revisión), y compone la parte crítica cuando sea necesario. Hay que validar el resto del mensaje para que no contradiga la parte compuesta y no repetir mutaciones.
- **Salida estructurada breve del Commercial Agent:** podría validar intención/referencia/importe antes del texto, pero añade complejidad, riesgo de incompatibilidad con tool calling/memoria, coste y latencia. **No adoptarla todavía**; requiere prueba nativa y comparación con la opción mínima.

**Correcciones mínimas prioritarias**

1. **Derivar de los datos, no de constantes, las monedas/formatos admitidos.** El catálogo ya guarda moneda ISO; la guarda debe reconocer todas las monedas presentes en `allowedPrices`/catálogo del tenant y ser fail-closed ante importes con moneda desconocida. Hoy `char(3)` admite cualquier ISO, pero la guarda solo entiende PEN/USD. Decidir además si el MVP restringe monedas admitidas en la escritura del catálogo; si se restringe, debe rechazarse al cargar, no fallar silenciosamente en la guarda.
2. No aprobar una lista de verbos por idioma como garantía general; si el MVP solo admite es/en, declararlo como límite y validarlo. Para sector/sector nuevo, preferir hechos/composición en límites críticos.
3. Detectar de forma conservadora promesas de descuento/promoción cuando no estén autorizadas y afirmaciones de disponibilidad sin fuente; no bloquear negativas o preguntas legítimas.
4. Mejorar la consulta de comparaciones con las capacidades del contrato semántico existente, sin nuevo índice/buscador; no degradar siempre a búsqueda vacía ni depender de una sola página. Mantener presupuesto de contexto y advertir al redactor cuando la recuperación sea parcial.
5. Diseñar una comparación determinista entre: guarda actual, guarda con moneda genérica + composición mínima, y (solo si hace falta) salida estructurada. Medir falsos positivos/negativos con precios correctos, intercambiados, texto natural, otra moneda/sector y contradicciones; cero efectos duplicados. No ejecutar pagos para esta comparación.

**Impacto en otros negocios:** una guarda data-driven y una composición por hechos permiten que B (bicicletas, variantes públicas, otra moneda) cotice sin frases de Senses. Un contrato nuevo de agente sin evidencia perjudicaría el Native First y el coste.

**Pruebas faltantes / aprobación:** T13/T14 y comparación de enfoques; prueba de EUR/MXN y de un sector distinto; prueba de promesas de descuento/disponibilidad; aprobación de implementación del enfoque mínimo y, por separado, de cualquier contrato de respuesta nuevo o dependencia.

### P5 · Probar negocios que se contradicen intencionadamente

**Dictamen:** **Aceptar con condiciones; evidencia actual insuficiente.** Es la prueba necesaria de Configuration First y hoy falta.

**Evidencia**

- RNF-MNT-03 exige dos negocios sintéticos con ofertas y estilos distintos funcionando sin modificar el código central ([`NON_FUNCTIONAL_REQUIREMENTS.md:158`](../product/NON_FUNCTIONAL_REQUIREMENTS.md)).
- Existe evidencia histórica de aislamiento Alpha/Beta y de un catálogo comercial complejo (H13), pero no de políticas opuestas en conversaciones comparables. Las pruebas integradas actuales de H13 usan un solo perfil y modelos simulados que esperan resultados concretos.
- La matriz T01–T17 de la guía es un buen diseño de contraste. Sin embargo, ejecutar todo antes de corregir las protecciones críticas multiplica trabajo y puede normalizar comparaciones con datos equivocados.

**Ajustes recomendados**

1. **Separar la prueba causal de la prueba de moneda.** P5 propone «otra moneda de prueba compatible»; eso oculta la brecha F3. Usar primero una moneda ya soportada (por ejemplo USD) para aislar configuración, y añadir un caso aparte con EUR/MXN tras decidir/implementar la corrección de guarda o la restricción explícita.
2. **Mantener el mismo modelo simulado y la misma compilación**, cambiar una sola opción en B (y repetir en orden inverso/intercalado). Usar marcadores exclusivos y roles; no guardar textos protegidos en trazas normales.
3. **Definir el negocio B** como tienda de bicicletas con variantes públicas llamadas Junior/Senior (o términos equivalentes) y un caso en inglés; el término que es protegido en A debe ser público en B. No aplicar filtros globales.
4. **Priorizar el subconjunto crítico antes de la matriz completa:** T01 (aislamiento/paralelo), T02 (solo config A), T04 (mensaje/roles/memoria), T06/T07/T08 (visibilidad/elección), T09/T10/T11 (estrategia/permisos/efectos), T15 (cambio entre generación/despacho), T17 (cambio de un solo dato). El resto puede ejecutarse después si aporta evidencia.
5. **No confundir el mock con adherencia del LLM.** El mock demuestra cableado, configuración, autorización y guardas; no obediencia del proveedor. Cualquier evaluación con modelo real que use datos sintéticos y catálogo aprobado es un lote posterior con autorización específica.
6. **No reescribir H13 histórico para hacerlo pasar.** Crear una copia/criterio futuro con la política pública aprobada; conservar Golden 04–07 como evidencia histórica y explicar por qué dejan de ser comparables.

**Pruebas faltantes / aprobación:** aprobación de perfiles/dataset sintéticos y criterios; pruebas deterministas de dos tenants; después, si se autoriza, evaluación selectiva con LLM real. No usar datos reales ni producción.

## 5. Riesgos de sobreingeniería y alternativas más sencillas

| Riesgo | Recomendación más sencilla |
|---|---|
| Crear un ensamblador/arquitectura de contexto nueva para P1 | Usar el constructor y el contexto actuales; una función que devuelva mensajes/roles y un límite claro de autoridad; sin estado compartido ni framework. |
| Resolver toda la configuración con un constructor de reglas/plantillas dinámicas | No hacerlo: RNF-MNT-03 lo prohíbe anticipadamente. Un único campo cerrado para P3 si se aprueba; el resto, datos y políticas existentes. |
| Añadir un tercer agente/revisor o juez en producción para P4 | No. Composición determinista de límites críticos + guarda; juez solo en Evals selectivas autorizadas. |
| Adoptar de inmediato salida estructurada del Commercial Agent | Posponer hasta comparar con la composición mínima y validar Mastra/tools/memoria/coste. |
| Añadir columnas o tablas antes de probar los campos existentes (P2) | Primero curar descripciones/condiciones y derivar términos protegidos de `visibility`/`name`/`public_label`. Cambio de esquema solo con caso real y aprobación. |
| Implementar política de mínimo por servicio sin evidencia | Campo único a nivel de asistente con default conservador; ampliar solo si producto demuestra necesidad por servicio. |
| Construir nuevo índice/buscador para comparaciones | Reutilizar el catálogo y el contrato semántico; ampliar términos públicos verificables y presupuestar resultados; no crear motor RAG propio. |
| Filtrar globalmente palabras como Junior/Senior/Máster | Filtro derivado por tenant solo para lo que ese negocio no publica; probar B donde son públicas. |
| Ejecutar la matriz completa T01–T17 antes de corregir bloqueantes | Subconjunto crítico primero; ampliar solo tras estabilizar P2/P3/P1/P4. |

## 6. Decisiones que requieren aprobación del responsable

| ID | Decisión | Tipo | Bloquea | Valor por defecto si no se aprueba |
|---|---|---|---|---|
| D-P2-1 | Presentación de Senses en primera consulta de precio y diferencias públicas permitidas | Producto | P2 y criterios H13/Golden 08 | No publicar categorías; no inventar etiquetas ni equivalencias |
| D-P2-2 | Unidad de elección con variantes indistinguibles (servicio, condición pública o humano) | Producto/dominio | P2 y cambio de catálogo/Control Plane | Conservar elección previa; no asignar variante; aclaración pública si es útil |
| D-P2-3 | Necesidad de descripción pública/privada separada o términos protegidos adicionales | Producto/modelo de datos | P2 | Usar campos existentes curados; no migrar sin caso |
| D-P3-1 | Si el mínimo ante rebaja es obligatorio y su alcance (negocio o servicio) | Producto/política | P3 | Refuse conservador; no publicar diff local |
| D-P3-2 | Nombre/valor del campo cerrado, default y contrato | Producto/arquitectura | P3 y migración | Sin campo; sin táctica |
| D-P1-1 | Representación de transporte de datos/perfil y versión de base protegida | Arquitectura/prompt | P1 | Conservar código actual solo como temporal; no declarar cumplimiento §7.2 |
| D-P4-1 | Enfoque de salida/guardia: composición mínima vs contrato estructurado | Arquitectura | P4 | Probar composición mínima; no contrato nuevo |
| D-P5-1 | Perfiles, alcance de monedas/idiomas y criterios de contraste | Producto/plan de pruebas | P5 | No iniciar Golden 08; no usar moneda «compatible» para ocultar F3 |
| D-G08 | Autorización de Golden 08 y de cualquier lote pagado | Evaluación/presupuesto | Gates A09 | No autorizado; registro/bloqueo nuevos si algún día se aprueba |

Separar siempre la **autorización de implementación** de la **autorización de evaluación pagada**. Ninguna decisión anterior cambia el estado de BL-A09 a Aceptado ni cierra la Puerta A.

## 7. Plan de intervención priorizado (sin implementar ahora)

| Fase | Objetivo | Cambios permitidos tras aprobación | Pruebas de salida | Bloqueo/gate |
|---|---|---|---|---|
| 0 · Congelación y alcance | No publicar la táctica implícita de mínimo; documentar monedas/idiomas soportados; preservar histórico | Solo documentación/decisión; retirar de publicación el diff local | E1 actual y lista de decisiones | Aprobación D-P3-1/D-P5-1 |
| 1 · Protección de visibilidad y contexto | Corregir F1/F2/F6/F7/F9 sin cambiar arquitectura | P2 proyección pública/términos protegidos/H13 futuro; P1 transporte mínimo y base protegida sin ejemplos Senses; guarda común en rutas de texto | T06/T07/T08/T10/T15; captura en borde de modelo con dos perfiles; pruebas negativas de fuga; no pagadas | Bloqueante antes de Golden 08; aprobación D-P1-1/D-P2-* |
| 2 · Política comercial explícita | Separar permiso, estrategia y efecto | Si D-P3-1/2 aprobadas, campo cerrado + migración + snapshot + repo; retirar activación por permisos | T09/T11; matriz de precedencia; invalidez de pendientes; pruebas de revisiones | Aprobación de producto y esquema |
| 3 · Guarda y recuperación | Hacer fall-closed la moneda/afirmaciones; reducir dependencia de frases | Guarda data-driven de monedas/promesas; composición mínima de segmentos críticos; comparación de enfoques; consultas de comparación acotadas | T12/T13/T14; EUR/MXN; sector distinto; falsos positivos/negativos; sin efectos duplicados | Aprobación D-P4-1; no pagar todavía |
| 4 · Evidencia multitenant | Demostrar RNF-MNT-03 con dos negocios | Fixture B sintético, dos perfiles, mismas versiones; ampliar matriz según prioridad | T01/T02/T04/T06/T07/T08/T09/T10/T11/T15/T17 y luego resto; canal simulado; reinicio | Aprobación D-P5-1 |
| 5 · Evaluación selectiva | Solo si las fases 1–4 están verdes y hay autorización | Evaluación con modelo real/LLM si corresponde; Golden 08 solo con alcance, tope, ledger y bloqueo propios | Reportar intentados/respondidos/bloqueados/omitidos; separar fallos de producto y evaluador | Autorización pagada separada; no reusar lotes |

**Criterio de parada:** cualquier exposición de categoría protegida, cotización sin evidencia, selección sin consentimiento, mezcla de negocios o despacho de pendiente invalidado mantiene el bloqueo aunque un juez dé nota alta. Un evaluador que no reconozca una paráfrasis válida se revisa sin relajar las invariantes.

## 8. Respuesta directa a las preguntas de refutación de la guía

1. **¿Ruta que separe instrucciones protegidas de datos libres en ambos agentes, incluida WM?** No: F1/E2 muestran que hoy ambos agentes concatenan datos al sistema. P1 propone la ruta; debe validarse con el borde real y WM.
2. **¿Qué información no necesita recibir el modelo?** IDs persistentes/offerRefs, tenant, actor, revisiones, reglas de negocio internas y nombres/descripciones privadas. El servidor ya tiene suficiente autoridad para selección/elegibilidad; puede conservar el mapeo y pasar alias públicos del turno.
3. **¿Qué contraejemplo impide usar los campos actuales?** Una variante interna con etiqueta pública pero descripción que contiene la categoría; dos etiquetas públicas coincidentes; un ítem con descripción que expone la categoría; y un negocio que necesita conservar una descripción administrativa distinta de la pública. Con los campos actuales se puede curar el texto y probar; no se puede tener dos descripciones deliberadamente distintas sin cambio de contrato.
4. **¿Se cumplen estrategias de rebaja opuestas con los permisos generales?** No de forma garantizada: con `priceInformation` y `recommendAlternatives` ambos negocios reciben el mismo mínimo local. Solo texto libre no garantiza una regla determinista. Hace falta una decisión explícita por negocio; un campo cerrado mínimo es la vía más sencilla, con default conservador.
5. **¿Qué protege respuestas que salen antes del agente comercial?** Hoy la seguridad de crisis está fijada en código; las demás cadenas son fijas y no pasan por una guarda común. Deben centralizarse/verificarse sin romper la ruta de crisis. Un pendiente de versión anterior depende de las revisiones de configuración/datos; un cambio solo de código/prompt no está capturado (F12).
6. **¿Mejora la composición mínima frente a la guarda actual con las mismas muestras?** Evidencia insuficiente; hay que ejecutar la comparación determinista solicitada en P4 antes de decidir. La guarda actual tiene falsos positivos/negativos confirmados (E3).
7. **¿Qué fallos son de evaluador, producto o negocio?** De producto: mezclar datos en sistema, proyectar descripciones no autorizadas, activar táctica por permisos, guarda limitada a monedas/frases. De negocio/producto: qué tarifa se debe mostrar, cómo distinguir variantes iguales, alcance del mínimo. De evaluador: aserciones que exigen categorías privadas (H13) o vocabulario rígido. Un cambio para A no debe empeorar B: por eso P2/P3/P5 deben ser por tenant.

## 9. Evidencia y límites de esta entrega

- **Hechos observados:** estado de Git, hashes coincidentes, 28 pruebas unitarias, E2 de transporte con mock, E3 de guarda aislada, E4 de fixture/pruebas.
- **Preferencias de diseño:** la elección de un campo cerrado para P3, la preferencia por composición mínima antes de un contrato estructurado y el orden de fases son recomendaciones, no requisitos existentes.
- **No ejecutado:** suite de integración/seguridad, pruebas de base de datos, reinicio, carga, compilación, staging, canal real, WhatsApp, Evals pagadas, proveedor real, modificación de datos o código.
- **Archivos de esta sesión:** solo este informe y la actualización documental del handoff/backlog. Sin commit ni despliegue.

**Siguiente acción concreta:** el responsable debe revisar las decisiones D-P2-1, D-P2-2, D-P3-1 y D-P1-1 y decidir si autoriza la Fase 1 (protecciones de visibilidad/contexto) sin evaluación pagada. Golden 08 queda expresamente no recomendado hasta completar las fases 1–2 y el subconjunto crítico de P5.
