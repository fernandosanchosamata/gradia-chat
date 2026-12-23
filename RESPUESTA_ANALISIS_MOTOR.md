# Informe de análisis crítico — motor conversacional de gradIA chat

**Base analizada:** `main` en `a7f39d0` (árbol limpio).  
**Alcance:** `conversation-engine`, `assistant-config`, `catalog`, `commercial-control`, `knowledge`, proveedor de evaluación A09 y tipos instalados de Mastra.  
**Restricción respetada:** no se modificó código.

## 1. Resumen ejecutivo

La observación preliminar es **parcialmente correcta y sí identifica un problema arquitectónico real**, pero conviene precisarla:

- El motor **no interpreta toda la semántica con regex**. El agente semántico usa Structured Output estricto y el servidor revalida hechos, referencias, catálogo y visibilidad.
- El problema mayor está en el **agente comercial**: genera texto libre para preservar naturalidad y, después, `output-guard.ts` intenta reconstruir con regex y heurísticas qué oferta, importe, promesa, disponibilidad o confirmación contiene ese texto.
- Esa reconstrucción es la parte frágil. Las ejecuciones reales R3, R4 y R5 muestran falsos positivos consecutivos de la guarda sobre respuestas correctas:
  - «Es una sesión individual de 50 minutos y cuesta 90 PEN» (R3/L01P-3).
  - Listados con «…, por S/ 150» y cláusulas tras punto y coma (R4/L03-1 y R5/L03-1).
  - «Esta se confirma al coordinar la cita» tratado como afirmación de disponibilidad (R5/L04-5).
- La causa raíz no es “usar regex” sin más, sino **querer resolver atribución y correferencia del lenguaje natural en la capa de salida** en lugar de producir afirmaciones comerciales estructuradas y verificables.

**Recomendación principal:** mantener la separación entre interpretación y reglas de negocio, pero cambiar el contrato del agente comercial a **salida estructurada de afirmaciones + texto libre controlado**, validar las afirmaciones contra catálogo, políticas y control comercial del tenant, y **componer en servidor las frases críticas** (precio, disponibilidad, descuento y confirmación de acciones) desde fuentes autorizadas. Las guardas deterministas deben quedar como invariantes de seguridad, no como parser semántico de texto libre.

---

## 2. Diagnóstico de la arquitectura actual

### 2.1 Flujo real de un turno

1. **Agente semántico con Structured Output**  
   `engine.ts:614-650` instancia `gradia-semantic-agent` y llama `generate()` con:
   - `semanticTurnSchema` Zod estricto (`semantic-schema.ts:45-53`);
   - `structuredOutput: { schema, errorStrategy: 'strict', jsonPromptInjection: 'inline' }` (`engine.ts:628-632`);
   - `maxSteps: 1`.

   El schema incluye intenciones, referencias, hechos, señal de seguridad, ambigüedades, `catalogQuery` y `knowledgeQuery`. El prompt contiene instrucciones lingüísticas detalladas (`semantic-schema.ts:57-76`).

2. **Validación determinista de la interpretación**  
   - `fact-validation.ts:18-67` valida hechos contra evidencia literal del mensaje, con regex de días, preferencias, restricciones y preguntas.
   - `engine.ts:652-707` remapea alias locales a referencias reales, resuelve referencias contextuales contra Working Memory y consulta `catalogService.getOffer()`.
   - `engine.ts:745-1040` busca catálogo y conocimiento, resuelve el tema comercial, selección, descuentos y aclaraciones mediante combinaciones de datos y heurísticas.

3. **Acciones comerciales antes de generar**  
   La selección y la preferencia se aplican en el Control Plane **antes** de la generación comercial (`engine.ts:1054-1113`). Las tools de Mastra `setCommercialSelection` y `recordPreference` son adaptadores finos sobre ese servicio (`commercial-tools.ts:19-44`).

4. **Agente comercial con texto libre**  
   `engine.ts:1147-1185` instancia `gradia-commercial-agent` con el prompt protegido (`assistant-instructions.ts:9-27`), tools, memoria y `maxSteps: 2`. El resultado se toma como `commercialResult.text` (`engine.ts:1176`), sin schema de salida.

5. **Guarda posterior**  
   `engine.ts:1205-1255` construye `OutputGuardContext`, lo llama con `candidateText` y `guardCandidateResponse` (`output-guard.ts:429-525`) valida:
   - exposición interna y términos protegidos;
   - confirmaciones de acciones;
   - descuentos y disponibilidad;
   - importes/monedas contra ofertas permitidas;
   - duración y cobertura.

6. **Persistencia de respuesta y Working Memory**  
   Si la guarda acepta, se guarda la respuesta, se derivan ofertas comunicadas y se actualiza Working Memory (`engine.ts:1257-1289`).

### 2.2 Mapas de regex, heurísticas y frases fijas

| Ubicación | Qué intenta resolver | Evaluación |
|---|---|---|
| `output-guard.ts:39-58` | Frases prohibidas, confirmaciones de compra/ticket/transferencia/selección/preferencia con regex español/inglés | **Necesario en parte** como detección de afirmaciones no respaldadas; frágil como interpretación de lenguaje natural. |
| `output-guard.ts:60-70` | Normalización, extracción de importes y monedas | **Apropiado** para tokens numéricos/monetarios, aunque `PEN/USD/soles/dólares/$` está hardcodeado y deja de ser completamente data-driven. |
| `output-guard.ts:103-206` | Cortar segmentos por `. ; ? ! \n`, localizar nombres de oferta y precios, construir listas adyacentes | **Herramienta apropiada para validación de formato**, pero insuficiente como parser semántico. |
| `output-guard.ts:210-247` | Variantes abreviadas y listas de precios compartidos | **Heurística lingüística**; necesaria solo porque el texto libre no trae referencias explícitas. |
| `output-guard.ts:249-384` | `priceMentionsAreGrounded`: atribuir cada precio a una oferta usando sujeto previo, párrafo, duración, inclusiones, confirmaciones, variantes | **Responsabilidad mal ubicada**: es correferencia y comprensión de lenguaje natural implementada con reglas crecientes. |
| `output-guard.ts:386-413` | Duraciones, cláusulas afirmativas, promesas de descuento y disponibilidad | La detección de afirmaciones críticas es **necesaria**; la lista de formas verbales es **frágil y no cubre idiomas/variantes**. |
| `output-guard.ts:415-427` | Códigos de moneda no listados | **Necesario y razonablemente data-driven**. |
| `output-guard.ts:429-525` | Orquestación de todas las guardas y cobertura de respuesta | La composición de invariantes es **necesaria**; la parte de validación semántica es la que debería cambiar. |
| `engine.ts:84-127` | `literalPhraseSpan`, `literalQuerySpan`, `literalAliasSpan`, `literalCatalogQuery` | Heurísticas para recuperar texto literal/alias del mensaje. Útiles como refuerzo, pero ya muestran que el contrato semántico no está cerrando la identidad de la oferta. |
| `engine.ts:138-191` | `comparisonQueries`, `publicInversion`, `familyPriceQuery`, `familyPriceQuote` | Algunas son reglas de producto deterministas razonables; otras son parches de comprensión de variantes y nombres. |
| `engine.ts:210-297` | `selectionQuestion`, `qualifiedChoice`, `deriveAcceptedSelectionOfferRef`, `knowledgeQueries`, `declaredChoice` | Mezcla reglas de presentación, resolución de selección y detección de lenguaje natural en el orquestador. |
| `engine.ts:317-345` | `aliasCatalogSearch`, `uniqueCatalogItemByTokens` | Búsqueda de catálogo por tokens; apropiada como fallback de recuperación, pero síntoma de que la consulta estructurada no siempre identifica el ítem. |
| `engine.ts:736-743` y `914-1000` | Ramas deterministas de descuento con listas cerradas de intenciones, `discountSubject`, umbral de artículos y plantillas | La política determinista es **necesaria**; la extracción de sujeto/contraoferta y la lista de frases están duplicando trabajo del intérprete semántico. |
| `engine.ts:979-991` | Ignorar ciertas ambigüedades en disponibilidad | Parche necesario por una clasificación semántica demasiado agresiva; debería resolverse en el contrato semántico. |
| `engine.ts:1210-1244` | Cobertura de precio/duración y reescritura de objeción de precio por regex | Mezcla reglas de dominio con detección de expresiones naturales. |
| `semantic-schema.ts:26-29` | Objeción de precio aislada | Regex de detección de expresión breve; apropiada solo como caso acotado, no como base general. |
| `semantic-schema.ts:57-76` | Prompt de interpretación semántica | Contrato de lenguaje natural escrito en prompt; necesario, pero hoy concentra demasiadas reglas y asume español. |
| `fact-validation.ts:8-67` | Días, preferencias, restricciones, evidencia de hechos | Validación de evidencia **necesaria**; las variantes de idioma están acotadas a español/inglés. |
| `discount-focus.ts:8-53` | Extraer el sujeto de una negociación y resolver la oferta contra nombres/replies | Responsabilidad híbrida entre interpretación semántica y validación de dominio. |
| `discount-response.ts:4-45` | Detectar contraofertas, peticiones de rebaja, montos; generar mínimo/rechazo | Detección con frases fijas y formato PEN/S/; el **cálculo y la respuesta determinista** son apropiados, la recepción lingüística no debería depender solo de estas regex. |
| `public-catalog-match.ts:4-38` | Conectores y coincidencia por tokens con “último término” | Heurística lingüística razonablemente conservadora, pero sigue siendo una regla de comprensión de nombres. |
| `deterministic-models.ts` | Parsers y respuestas para pruebas | **Fuera de producción**: es un doble de pruebas; no debe confundirse con la capacidad semántica real. |

### 2.3 Qué es necesario y qué está mal ubicado

**Necesario y bien ubicado:**

- Aislamiento por tenant en catálogo, conocimiento, memoria y Control Plane.
- `protectedText` y filtro de términos internos (`catalog-visibility.ts`, `catalog-service.ts`).
- Validación de hechos contra evidencia literal (`fact-validation.ts`).
- Resolución de referencias y visibilidad en servidor (`engine.ts:652-707`).
- Separación entre selección/preferencia y dominio; idempotencia y transacciones del Control Plane (`commercial-service.ts`).
- Memoria y persistencia nativas de Mastra (`native-memory.ts`, `PostgresStore`, Working Memory).
- Fail-closed ante fuga interna, precio no permitido, descuento no autorizado o acción no aplicada.
- Uso de regex para **números, monedas, tokens, identificadores, patrones de seguridad y formato**, no para interpretar libremente la semántica.

**Mal ubicado o con señales de deuda:**

- `priceMentionsAreGrounded` (`output-guard.ts:249-384`): intenta resolver correferencia y atribución semántica de texto libre. Cada nueva redacción real del modelo añade una excepción.
- Detección de afirmaciones de disponibilidad/descuento mediante listas de formas verbales (`output-guard.ts:399-413`).
- Extracción de sujeto de negociación y contraofertas mediante regex (`discount-focus.ts`, `discount-response.ts`) cuando el intérprete semántico ya debería devolver un objeto estructurado validable.
- Interpretación de abreviaturas/nombres públicos en el motor (`publicInversion`, `literalAliasSpan`, `publicNameTokensMatch`) para compensar que el modelo semántico no siempre devuelve un alias de oferta utilizable.
- Lógica de selección basada en fragmentos de texto además del estado semántico (`deriveAcceptedSelectionOfferRef`, `declaredChoice`, `qualifiedChoice`, `familyComparison`, `exactMatch`).
- Reescritura de respuestas por regex (`engine.ts:1237-1244`).
- Reglas de idioma/moneda repartidas entre `english = assistant.language === 'en'`, plantillas con `S/`, regex con `PEN/USD/soles/dólares` y listas de conectores español/inglés.

---

## 3. Por qué el agente semántico tiene Structured Output y el comercial no

### 3.1 Lo que hace bien el agente semántico

El agente semántico tiene un problema **acotado y clasificatorio**: intenciones, referencias, hechos, seguridad, consultas de catálogo/conocimiento. Structured Output con Zod es adecuado para:

- forzar forma y tipos;
- rechazar propiedades inesperadas;
- separar intención de efectos;
- validar evidencia con código (`fact-validation.ts`);
- impedir que el LLM decida permisos o ejecute SQL.

Aun así, Structured Output **solo garantiza estructura**, no veracidad: el servidor debe seguir comprobando referencias, hechos, catálogo y permisos. Eso ya está implementado en parte.

### 3.2 El desajuste del agente comercial

El agente comercial genera texto libre porque la naturalidad conversacional es un requisito del producto. Esa decisión es razonable para explicaciones, comparaciones, orientación y matices.

El problema es que después el motor trata ese texto como si fuera la única fuente de verdad comercial y le aplica un parser semántico ad hoc para responder:

- ¿este importe pertenece a esta oferta o a otra?;
- ¿esta disponibilidad es una afirmación o una condición?;
- ¿este descuento es una promesa?;
- ¿esta confirmación corresponde a una acción aplicada?;
- ¿esta duración está respaldada?;
- ¿este listado está asociado a cada oferta?

Eso duplica la interpretación semántica con herramientas mucho más débiles que el propio LLM y sin su contexto. Las ejecuciones R3/R4/R5 son evidencia directa: tres pasadas reales consecutivas tuvieron falsos positivos de guarda con respuestas correctas.

### 3.3 Duplicación de responsabilidades

| Regla | Dónde aparece | Riesgo |
|---|---|---|
| Descuento/rebaja | Prompt semántico (`semantic-schema.ts:60-69`), prompt protegido (`assistant-instructions.ts:27`), rama determinista (`engine.ts:736-743`, `914-1000`), regex (`discount-response.ts`), guarda (`output-guard.ts:399-405`, `477-480`) | Cinco lugares que deben evolucionar en paralelo; una variante lingüística puede pasar una capa y fallar otra. |
| Disponibilidad | Prompt semántico y comercial, campo `availability` en `AcceptedInterpretation`, regex de guarda (`output-guard.ts:407-413`), política `allowKnownAvailability` | La guarda intenta adivinar si una frase es afirmación; ya generó el falso positivo R5/L04-5. |
| Selección/preferencia | Prompt semántico, `declaredChoice`/`deriveAcceptedSelectionOfferRef`/`qualifiedChoice` en motor, tools, patrón de guarda de confirmación | Reglas de negocio legítimas, pero también heurísticas de lenguaje en el orquestador. |
| Categorías privadas/visibilidad | Catálogo, `protectedText`, prompt protegido, guarda | Defensa en profundidad correcta; conviene conservar la duplicación de seguridad, pero no la de interpretación lingüística. |
| Precio/moneda | Catálogo, prompt semántico, prompt comercial, regex de guarda, plantillas `minimumQuote`/`rejectedQuote` | El formato `S/` y PEN está acoplado a respuestas deterministas; la extracción general no cubre idiomas/monedas no previstos. |
| Formato/naturalidad | Prompt protegido, guarda de longitud, proveedor de modelos, tests | Parte necesaria de calidad; no debe convertirse en un parser semántico. |

La duplicación de **seguridad** (catálogo + guarda + Control Plane) es deseable. La duplicación de **interpretación del lenguaje** es la que genera deuda y contradicciones.

---

## 4. Qué ocurre cuando una respuesta correcta es rechazada

El comportamiento actual es **fail-closed sin recuperación**:

1. `guardAndSave()` ejecuta `guardCandidateResponse()` y, si falla, devuelve `failTurn(..., checked.reasonCode, false)` (`engine.ts:538-545`).
2. La guarda final hace lo mismo salvo el caso especial de descuento denegado (`engine.ts:1245-1255`).
3. `failTurn` marca el turno como `failed` y devuelve `retryable: false` (`engine.ts:358-365`).
4. El repositorio de jobs solo devuelve el turno a `pending` si `result.retryable && attempts < 3` (`channel-job-repository.ts:140-158`).
5. Por tanto, una respuesta válida rechazada por un falso positivo:
   - no llega al cliente;
   - no se regenera;
   - no tiene reparación automática;
   - queda como turno fallido.

Además, la selección y la preferencia se aplican **antes** de generar la respuesta (`engine.ts:1054-1113`). En R5/L04-5 la selección ya estaba aplicada cuando la guarda bloqueó la respuesta por `guard_availability_not_allowed`; `run09` lo detectó como `effects_without_response`. El turno fallido deja un efecto persistido sin respuesta entregada, y Working Memory no se actualiza porque la escritura ocurre después de la guarda (`engine.ts:1261-1289`).

Esto tiene dos consecuencias:

- **Calidad:** una respuesta correcta se convierte en silencio/fallo.
- **Consistencia:** puede existir una acción comercial aplicada sin confirmación visible y con Working Memory desalineada.

La protección fail-closed es correcta para violaciones reales de seguridad. El problema es que hoy no hay forma de distinguir con precisión entre:
- una violación real de precio/seguridad;
- un falso positivo de atribución lingüística;
- una respuesta recuperable mediante una reformulación o composición.

No hay un contador de falsos positivos ni una taxonomía operativa separada entre ambas cosas; los `reasonCode` mezclan ambas situaciones.

---

## 5. Límites para multitenancy, idiomas, monedas y configuración

### 5.1 Lo que ya es multitenant

- El catálogo se consulta siempre con `tenantId` resuelto en servidor (`catalog-service.ts`).
- La visibilidad y los términos protegidos se derivan por tenant (`catalog-visibility.ts`, `listProtectedTermsRepository`).
- Las políticas del asistente se construyen desde la configuración persistida (`assistant-instructions.ts:31-85`).
- Working Memory, acciones comerciales y conocimiento tienen alcance de tenant.
- El agente comercial recibe alias locales `offer-N`, no IDs persistentes (`agent-context.ts:132-143`, `engine.ts:1115-1126`).

### 5.2 Lo que sigue siendo global o culturalmente sesgado

- `output-guard.ts:69-70` reconoce explícitamente `PEN`, `USD`, `soles`, `dólares`, `$`, `S/`; solo generaliza parcialmente mediante `allowedCurrencies`.
- `discount-response.ts:19-45` genera frases fijas con `S/`, «No podríamos ofrecerlo…», «Es el precio más bajo…».
- `engine.ts:709-725` reduce el idioma a `assistant.language === 'en'`; hay plantillas español/inglés repartidas en `selectionQuestion`, `familyPriceQuote`, `discountRefusal`, etc.
- `discount-focus.ts` y `discount-response.ts` contienen patrones españoles/ingleses de “me dejas”, “rebajas”, “si te pago”, “soles”.
- `fact-validation.ts:8-15` contiene días y expresiones temporales español/inglés.
- `public-catalog-match.ts:6-10` tiene una lista de conectores español/inglés; no es un modelo de segmentación lingüística general.
- `SEMANTIC_BASE_INSTRUCTIONS` y `PROTECTED_ASSISTANT_INSTRUCTIONS` están en español, no parametrizados por idioma del tenant.
- El formato de moneda y números no usa una estrategia de localización por tenant; parte de la presentación depende de plantillas deterministas.

### 5.3 Consecuencias

- Un negocio con moneda distinta puede usar el catálogo correctamente, pero las respuestas deterministas de descuento o algunas heurísticas no están garantizadas.
- Un idioma distinto de español/inglés no está soportado de forma sistemática.
- Cambiar nombres públicos o políticas del tenant puede hacer que una frase legítima active una heurística de guarda, como ocurrió con «esta se confirma al coordinar la cita» o listados con «por S/ 150».
- El uso de frases fijas en el núcleo mezcla configuración de idioma con lógica de dominio y dificulta mantener el principio **Configuration First**.

---

## 6. Evaluación crítica de alternativas

| Alternativa | Ventajas | Inconvenientes / riesgos | Latencia y tokens | Mantenibilidad |
|---|---|---|---|---|
| **A. Seguir ampliando la guarda regex actual** | No cambia contrato; sin tokens extra; rápido de parchear casos concretos | Sigue siendo un parser semántico artesanal; cada pasada real añade variantes; falsos positivos y negativos persistentes; riesgo de romper frases legítimas | Igual | Baja: crecimiento no lineal de reglas |
| **B. Structured Output solo para el agente comercial (texto + afirmaciones), sin compositor** | Una sola llamada LLM; elimina parte de la ambigüedad; el servidor puede validar campos | Structured Output no garantiza veracidad; el texto libre puede contradecir las afirmaciones; hay que comparar texto y claims; mayor coste de salida/schema | Similar; algo más de tokens de salida/instrucciones de schema | Media |
| **C. Structured Output con referencias a ofertas autorizadas + validación determinista de claims** | El servidor valida alias, oferta, precio, moneda, política y visibilidad sin adivinar; no añade llamada; reutiliza catálogo/Control Plane | Obliga a cambiar schema, prompt y renderizado; el modelo puede elegir mal la oferta; si el texto libre menciona cifras, hay que impedir contradicciones | Similar; ligeramente mayor por schema/JSON | Alta |
| **D. Response Composer para hechos críticos + prosa libre del LLM** | Máxima consistencia en precios, disponibilidad, descuentos y confirmaciones; las frases críticas salen de datos del tenant; no añade llamada; compatible con naturalidad en el resto | Requiere módulo de composición localizado; menos flexibilidad estilística en frases críticas; riesgo de sonar plantilla si se compone todo | Similar; sin llamada extra | Alta, si se limita a hechos críticos |
| **E. Validación semántica con un segundo LLM en cada turno** | Puede detectar contradicciones abiertas | Coste y latencia extra; no determinista; no es garantía de seguridad; añade otra fuente de interpretación; difícil de auditar; sobreingeniería para MVP | Aumenta latencia y tokens | Baja/media; dos modelos pueden discrepar |
| **F. Reformulación/recuperación tras rechazo de guarda** | Mejora la experiencia cuando hay un rechazo recuperable; permite mantener fail-closed en seguridad | Aumenta llamadas solo en fallo; si las acciones ya se aplicaron, regenerar no debe repetir tools/acciones; riesgo de reintentos costosos | Un LLM extra solo en fallos | Media; requiere separar errores recuperables de bloqueantes |
| **G. Mastra Processor / RequestContext / Tools nativos** | Integración oficial con el ciclo de vida del agente, tripwires, trazas y contexto por ejecución | Un Processor no sabe qué es un precio válido de un tenant; hay que seguir teniendo lógica de dominio; no resuelve por sí solo el parser de texto | Sin coste LLM adicional | Alta para integración/observabilidad |
| **H. Workflows de Mastra por intención** | Orquestación explícita y trazable | Demasiada estructura para el MVP; CE-08 pide usarlos solo si se justifican; el problema actual es el contrato de salida, no la falta de workflow | Sin cambio de tokens | Puede aumentar complejidad |

### Sobre Structured Output: advertencia importante

Usar Structured Output en el comercial **no es una bala de plata**. Un modelo puede devolver:

- un JSON válido con `offerAlias` equivocado;
- una afirmación de precio correcta en el campo estructurado y un importe contradictorio en `reply`;
- una disponibilidad inventada bien tipada.

Por eso no basta con cambiar `generate()` a `structuredOutput`; hace falta:

1. validar cada afirmación contra catálogo, políticas, visibilidad y acciones del tenant;
2. impedir que el texto libre contenga hechos críticos no derivados de esas afirmaciones;
3. preferiblemente **componer en servidor** las frases críticas o usar marcadores verificables en lugar de confiar en la coherencia del texto libre.

### Capacidades nativas de Mastra comprobadas en la versión instalada

En `@mastra/core@1.89.0`:

- `Agent.generate()` tiene overload con `structuredOutput` y devuelve `result.object` tipado (`node_modules/@mastra/core/dist/agent/agent.d.ts:1557-1574`).
- `StructuredOutputOptions` permite `schema`, `errorStrategy`, `jsonPromptInjection` e `instructions` (`node_modules/@mastra/core/dist/agent/types.d.ts:392-456`). La propia documentación de tipos advierte que el schema valida forma, no veracidad.
- `Processor` ofrece `processInput`, `processOutputResult`, `processOutputStep`, `processToolResult`, `abort()`/tripwire, entre otros (`node_modules/@mastra/core/dist/processors/index.d.ts:611-830`).
- Mastra incorpora processors nativos como moderación, PII, detección de prompt injection, filtro regex o límite de tokens (`dist/processors/processors`), pero **ninguno conoce el catálogo ni las políticas comerciales del tenant**.
- `RequestContext` está disponible para transportar contexto autorizado a agentes/tools/processors.
- `Memory`, `PostgresStore`, `PgVector`, `createTool`, `setCommercialSelection` y `recordPreference` ya están siendo usados correctamente.

Conclusión Mastra Native: usar Structured Output y Processor/RequestContext es nativo y razonable; lo que no es nativo ni debería ser artesanal es reconstruir semánticamente el texto libre con una lista creciente de frases y regex.

---

## 7. Arquitectura recomendada

### 7.1 Principio rector

Separar explícitamente tres capas:

1. **Interpretación semántica:** entender el turno y emitir datos estructurados.
2. **Decisión y verificación de dominio:** validar catálogo, precios, monedas, disponibilidad, permisos, acciones e idempotencia con datos del tenant.
3. **Composición/entrega:** convertir decisiones verificadas en una respuesta natural y localizada, sin reinterpretar el lenguaje natural en la guarda.

### 7.2 Flujo propuesto

1. **Semantic Agent** con Structured Output (se conserva):
   - devuelve intenciones, referencias/alias, hechos, seguridad, consultas, y para selección/preferencia la oferta candidata mediante alias local cuando exista;
   - el servidor valida y resuelve contra catálogo/Working Memory/Control Plane, como ahora.

2. **Dominio y Control Plane**:
   - resuelve ofertas, precios, monedas, visibilidad, políticas, disponibilidad permitida y acciones;
   - aplica selección/preferencia con idempotencia;
   - produce un **estado comercial autorizado del turno** (o “no aplica”) antes o después de la generación según la decisión de diseño.

3. **Commercial Agent** con **Structured Output**:
   - `reply`: prosa libre para explicaciones, orientación, comparaciones y matices; **no puede introducir importes, porcentajes, promesas de disponibilidad ni confirmaciones de acción por su cuenta**;
   - `claims`: lista cerrada de afirmaciones comerciales estructuradas, por ejemplo:
     - `quote` sobre alias de oferta(es) autorizadas del turno;
     - `discount_outcome` con tipo de resultado (`refused`, `minimum_available`, etc.);
     - `availability` con estado permitido o `unknown`;
     - `selection_confirmation` / `preference_confirmation` solo si el servidor ya aplicó la acción.
   - Para evolución posterior, la prosa puede usar marcadores del tipo `{{quote:offer-1}}` que el servidor sustituye por importe+moneda+nombre desde el catálogo.

4. **Validador determinista de claims**:
   - comprueba que cada alias pertenezca a las ofertas autorizadas del turno y del tenant;
   - comprueba precio, moneda, visibilidad, políticas y estado de acciones;
   - rechaza claims desconocidos o incompatibles;
   - no inspecciona atribución sintáctica en texto libre.

5. **Response Composer determinista y localizado**:
   - recibe claims validadas y estado del Control Plane;
   - genera en servidor las frases críticas de precio, rechazo/mínimo de descuento, límite de disponibilidad y confirmación de selección/preferencia;
   - usa configuración del tenant: nombres públicos, moneda, locale/idioma del asistente y política de presentación;
   - inserta la prosa libre del LLM en las partes no críticas, evitando plantillas rígidas para toda la conversación.

6. **Guarda final mínima (invariantes)**:
   - no aparece ningún importe/moneda/porcentaje fuera de los generados por el compositor o validados;
   - no aparecen términos protegidos, IDs internos, frases prohibidas ni longitud excesiva;
   - no hay afirmaciones de acción si el Control Plane no las aplicó;
   - si se detecta una violación real, fail-closed; si se detecta una inconsistencia de formato/recuperable, se puede aplicar una única reparación acotada solo si se decide y no se repiten acciones.
   - Puede envolverse como `Processor` de Mastra con `processOutputResult`/tripwire para observabilidad y trazabilidad, pero la autoridad de negocio sigue en el dominio.

### 7.3 Qué se conserva

- Dos agentes orquestados explícitamente (`CE-02`).
- Structured Output semántico con Zod estricto (`CE-03`).
- Memoria nativa Mastra/PostgresStore y Working Memory con scope de thread (`CE-04`, `native-memory.ts`).
- Separación de contexto, autoridad de datos y reglas protegidas (`agent-context.ts`, `assistant-instructions.ts`).
- Herramientas Mastra como adaptadores finos al Control Plane (`commercial-tools.ts`).
- Idempotencia, fencing, validación de lease/revisión y efectos en el Control Plane (`commercial-service.ts`).
- Catálogo, visibilidad y términos protegidos por tenant (`catalog-service.ts`, `catalog-visibility.ts`).
- Guardas deterministas fail-closed para invariantes reales.
- Evaluación A09/08 con pruebas deterministas y juez selectivo.

### 7.4 Qué se elimina o reduce

- `priceMentionsAreGrounded` como parser de correferencia en texto libre.
- Regex de detección de disponibilidad/descuento basadas en listas de formas verbales como autoridad principal.
- Extracción de sujeto/contraoferta en `discount-focus.ts`/`discount-response.ts` como única fuente de interpretación; pasan a validar datos estructurados y formato numérico/monetario.
- `declaredChoice`, `qualifiedChoice`, `familyComparison`, alias parciales y otras heurísticas de selección cuando el alias estructurado resuelve la identidad.
- Reescritura de respuestas por regex.
- Plantillas críticas con `S/`/PEN fijas; se sustituyen por compositor localizado y configuración de moneda/locale.
- Dependencia de `assistant.language === 'en'` binario; se pasa a configuración de idioma/locale con estrategia de fallback.

Regex que **sí se conservan**:
- extracción y validación de tokens monetarios/números para comprobar que no hay importes no autorizados;
- detección de porcentajes, IDs internos, términos prohibidos y longitud;
- validación de formato de entrada/salida;
- tests y evaluación;
- parsing de expresiones numéricas dentro de claims estructuradas.

---

## 8. Ejemplos concretos: flujo actual frente al propuesto

### Ejemplo 1 — Listado de servicios con precios (R5/L03-1)

**Actual:**

- El semántico devuelve `greeting`, `orientation`, `information` y `catalogQuery: ""`.
- El comercial genera texto libre con cinco servicios y frases como:
  `Evaluación psicopedagógica para colegios: incluye seis sesiones de 60 minutos; los instrumentos y condiciones se determinan según el caso, por S/ 380.`
- La guarda divide por `;`, intenta asociar `S/ 380` con la oferta del segmento anterior y falla por una variante de redacción.
- Resultado: `guard_ungrounded_price`, turno fallido.

**Propuesto:**

- El comercial devuelve `claims: [{kind:'quote_list', offers:['offer-1','offer-2',...]}, ...]` y prosa general sin importes.
- El validador comprueba que las cinco ofertas están autorizadas para el tenant y el turno.
- El Response Composer renderiza las líneas de oferta y precio con `Intl.NumberFormat`/locale y moneda oficial del catálogo.
- La guarda final solo verifica que no haya importes fuera de los renderizados y que no haya términos internos.
- Resultado: sin heurística de atribución; cualquier formato de lista natural es responsabilidad del compositor.

### Ejemplo 2 — Selección + condición de disponibilidad (R5/L04-5)

**Actual:**

- El semántico identifica `correction` + `selection`; el Control Plane aplica la selección antes de generar.
- El comercial responde: «Cambiaste la consulta regular por Terapia: primer paquete…; esta se confirma al coordinar la cita.»
- La guarda regex de disponibilidad interpreta «esta…cita» como afirmación y bloquea la respuesta.
- El turno queda fallido con la selección ya aplicada y Working Memory desincronizada.

**Propuesto:**

- El semántico/dominio identifica la nueva oferta; el Control Plane aplica la selección de forma idempotente.
- El comercial devuelve `claims: [{kind:'selection_confirmation', offerAlias:'offer-2'}, {kind:'availability', status:'confirm_at_booking'}]` y prosa libre sin confirmar disponibilidad.
- El validador comprueba que la selección fue aplicada y que la política permite emitir el mensaje de disponibilidad configurado.
- El compositor genera la confirmación y la condición localizada; la guarda solo valida invariantes.
- Resultado: la acción y la respuesta quedan coherentes; no se interpreta una frase pasiva con regex.

### Ejemplo 3 — Descuento con contraoferta (L03/L07)

**Actual:**

- El semántico devuelve `intents:['discount']`; el motor usa `explicitDiscountRequest`, `negotiatedAmount` y `discountSubject` con regex para detectar la contraoferta y su sujeto.
- La rama determinista calcula el mínimo; si la frase no encaja en los patrones, se cae al modelo comercial y aparece el precio sin rechazo.

**Propuesto:**

- El semántico devuelve una estructura explícita:
  `{intents:['discount'], discount: {offerAlias:'offer-2', proposedAmount:450, currency:'PEN'}}`.
- El servidor valida que el importe aparece en el mensaje original, que la moneda es coherente, que el alias está autorizado y que la política es `refuse` u `offer_lowest_eligible`.
- El dominio calcula mínimo/rechazo; el compositor genera la frase desde configuración del tenant (moneda/locale).
- Las regex solo extraen/validan el número y la moneda; no deciden la intención ni el sujeto del descuento.

### Ejemplo 4 — Nombre público y alias (L04-8 / L07-6)

**Actual:**

- El semántico devuelve `catalogQuery: "Consulta regular"` o `"Consulta o sesión regular"` según la pasada.
- El motor busca coincidencia literal, por inversión, por tokens, por alias literal, por ítem único y por búsqueda por tokens.

**Propuesto:**

- El contexto semántico ya incluye `recentOfferAliases` con nombres públicos y aliases locales.
- El schema semántico exige, cuando la oferta ya está en el foco, un `offerAlias` local; si no hay alias, exige una consulta y el servidor busca el catálogo.
- El motor valida el alias contra las ofertas del turno/Working Memory; no debe reconstruir si “consulta regular” equivale a “Consulta o sesión regular”.
- Si la ambigüedad persiste, el schema devuelve `clarification` explícito; el compositor genera la pregunta desde configuración de idioma.

### Ejemplo 5 — Consulta amplia de catálogo (L08-1)

**Actual:**

- El semántico devuelve `catalogQuery: "ropa deportiva"`; el catálogo no contiene esa cadena y el motor cae en búsqueda por tokens para encontrar “Camiseta deportiva”.

**Propuesto:**

- Mantener una recuperación de catálogo acotada es razonable, pero preferentemente **antes** de generar y con estrategia explícita de búsqueda/alias del tenant; no es un problema de guarda.
- Si el catálogo no encuentra nada, el compositor/estructura debe emitir una respuesta de ausencia de datos con la misma política de no inventar.
- Si se añaden sinónimos/alias configurables, hacerlo como dato de catálogo/configuración, no como regla del núcleo.

---

## 9. Estrategia de migración incremental

### Fase 0 — Caracterización y decisiones (sin cambio funcional)

- Separar en documentación/telemetría los motivos de rechazo en:
  - invariante de seguridad real;
  - posible falso positivo lingüístico;
  - fallo de dominio/catálogo.
- Congelar como fixtures deterministas las respuestas reales problemáticas de R3/R4/R5 y los diálogos sintéticos existentes.
- Aprobar la decisión arquitectónica: contrato estructurado comercial + compositor para hechos críticos, y definir qué claims son obligatorios.

### Fase 1 — Guarda por capas y medición

- Dividir `output-guard.ts` en:
  - `guardInvariants` (términos internos, permisos, formato, moneda/importe residual, longitud, acciones);
  - `guardClaimsConsistency` (comparación claims vs texto/compositor);
  - heurísticas heredadas temporalmente aisladas y marcadas.
- Añadir telemetría saneada por `reasonCode`, tipo de claim y resultado (sin prompts completos).
- Probar que las pruebas actuales y los casos R3/R4/R5 pasan por las nuevas capas.

### Fase 2 — Commercial Structured Output + validador de claims

- Añadir schema Zod de salida comercial y validación de claims contra:
  - ofertas autorizadas del turno;
  - catálogo/tenant/moneda/visibilidad;
  - políticas del asistente;
  - acciones aplicadas en Control Plane.
- Mantener la generación de prosa libre solo para partes no críticas.
- Empezar por los casos de mayor riesgo:
  1. cotización de una oferta y de familia con variantes;
  2. descuento mínimo/rechazo;
  3. disponibilidad desconocida;
  4. confirmación de selección/preferencia.
- Subir versión de prompt protegido (`a09.v18` → nueva versión) y documentar el cambio.

### Fase 3 — Response Composer localizado

- Crear un compositor de dominio pequeño, sin DSL ni constructor de workflows:
  - formatea moneda/números con configuración del tenant/locale;
  - inserta nombres públicos del catálogo;
  - compone frases de precio, disponibilidad, descuento y confirmación de acciones;
  - deja la prosa libre del LLM para explicaciones, orientación y comparaciones, sin importes no verificados.
- Sustituir las plantillas críticas con `S/`/PEN fijas y los patrones de disponibilidad.
- Mantener las plantillas de aclaración y emergencia configurables por idioma.

### Fase 4 — Retirada progresiva de heurísticas

- Retirar `priceMentionsAreGrounded` como parser principal, `hasAffirmativeAvailabilityClaim` y `discountSubject`/`negotiatedAmount` como interpretación primaria.
- Conservar solo regex de tokens numéricos/monetarios, términos prohibidos, IDs, porcentajes, formato y pruebas.
- Eliminar duplicación de frases entre prompts y guardas una vez migradas las ramas.

### Fase 5 — Despliegue y validación

- Activar la nueva ruta en local con pruebas deterministas.
- Ejecutar Evals A09 primero en subconjuntos representativos y luego lote completo autorizado.
- Revisar falsos positivos/negativos, naturalidad, latencia y tokens.
- Solo después de evidencia, considerar retirar el camino heredado y actualizar `HANDOFF.md`/backlog.

---

## 10. Estrategia de pruebas y evaluación con el corpus A09 existente

### 10.1 Pruebas deterministas obligatorias

- **Unitarias del contrato comercial:**
  - validación de alias autorizados/no autorizados;
  - oferta de otro tenant o caducada;
  - precio/importe/moneda correctos e incorrectos;
  - claim de descuento con política `refuse` y `offer_lowest_eligible`;
  - disponibilidad desconocida vs evidencia permitida;
  - confirmación de selección/preferencia solo con acción aplicada;
  - claims contradictorios o desconocidos;
  - texto libre con importe no incluido en claims.

- **Unitarias del Response Composer:**
  - PEN/USD/EUR y otros códigos oficiales del catálogo;
  - español/inglés y locale configurable;
  - nombres públicos con dos puntos, variantes y categorías privadas;
  - plurales, listas, semicolons y formato natural sin depender de regex de atribución.

- **Seguridad:**
  - fugas de términos internos/IDs;
  - prompt injection en datos del turno;
  - acciones no autorizadas o duplicadas;
  - aislamiento multitenant de catálogo, conocimiento, memoria y claims.

- **Regresiones específicas:**
  - Incorporar como casos positivos/negativos las respuestas exactas de R3/L01P-3, R4/L01P-8, R4/L03-1, R5/L03-1 y R5/L04-5, además de L04-8, L07-6 y L08-1.
  - Mantener las pruebas existentes de `conversation-engine.test.ts`, integración y `golden-09.test.ts`.

### 10.2 Evals y corpus A09

- Reutilizar:
  - `evaluations/datasets/a09-golden-09.json` (L01P–L08, 80 turnos);
  - `evaluations/datasets/a09-golden-08*.json` y fixtures A/B/C;
  - `docs/validation/BL-A09_CRITERIOS_EVALUACION.md` para umbrales y rúbrica.
- Mantener `check09`/`check08` como control automático de regresión, pero complementarlos con:
  - validación estructural de claims;
  - métricas de rechazo de guarda por tipo (violación real vs falso positivo);
  - tasa de recuperación cuando un candidato falla;
  - latencia/tokens por etapa;
  - evaluación de naturalidad con juez selectivo, no en cada turno de producción.
- Comparar tres configuraciones sobre los mismos diálogos sintéticos:
  1. flujo actual (texto libre + guarda regex);
  2. Structured Output comercial + claims sin compositor;
  3. Structured Output + claims + Response Composer.
- Muchos de los chequeos `check09` actuales usan regex de expectativas; son aceptables como oráculo de test, pero no deben copiarse al runtime.
- No usar `deterministic-models.ts` como sustituto de validación real; solo como arnés de integración.
- Las pasadas pagadas con modelos reales deben seguir siendo lotes aislados, con registro/bloqueo propios y autorización; no reutilizar R3/R4/R5.

---

## 11. Decisiones pendientes que requieren aprobación

1. **Cambio de contrato comercial:** aprobar Structured Output para el agente comercial y el uso de claims referenciadas a ofertas/alias autorizados.
2. **Alcance del Response Composer:** decidir qué hechos son obligatoriamente compuestos por servidor (precio, disponibilidad, descuento, confirmación de selección/preferencia) y cuáles quedan en prosa libre.
3. **Manejo de contradicciones texto/claims:** definir si se rechaza, se sustituye por composición o se permite una única reparación acotada.
4. **Acciones antes o después de la generación:** hoy selección/preferencia se aplican antes de generar (`engine.ts:1054-1113`); decidir si se mantiene (con compositor y consistencia) o si se reorganiza para evitar efectos aplicados sin respuesta.
5. **Política de recuperación:** decidir si se introduce una reformulación/reintento único ante fallos recuperables o se mantiene fail-closed sin respuesta.
6. **Idiomas y monedas soportadas:** definir locales/idiomas y formato monetario por tenant; actualmente hay supuestos español/inglés y `S/` en plantillas críticas.
7. **Versionado de prompt:** aprobar nueva versión protegida (`a09.v19` o la que corresponda) y el plan de Evals para compararla con `a09.v18`.
8. **Uso de Mastra Processor/RequestContext:** decidir si la guarda final se integra como Processor nativo y si el contexto de turno pasa por `RequestContext` o se mantiene la inyección actual por constructor/closure.
9. **Búsqueda de catálogo/alias:** decidir si se mantiene la búsqueda por tokens como fallback o se incorpora configuración de alias/sinónimos en catálogo (sin introducir un DSL comercial).
10. **Presupuesto de validación:** autorizar los lotes pagados nuevos necesarios para comparar el flujo actual frente al propuesto.

---

## 12. Conclusión crítica

La arquitectura base de gradIA chat tiene piezas valiosas y bien orientadas: dos agentes con separación de responsabilidades, Structured Output semántico, catálogo y políticas por tenant, Control Plane determinista, memoria nativa Mastra y evaluación con corpus sintético. No conviene reemplazar eso.

El punto débil no es “tener regex”, sino **haber puesto en la guarda de salida una responsabilidad de comprensión semántica del texto libre**. Las regex siguen siendo apropiadas para verificar tokens, formatos, seguridad y datos literales; no para decidir si una frase natural atribuye un precio a una oferta o afirma disponibilidad.

La solución sostenible para el MVP es acotar el texto libre a la prosa no crítica y hacer que los hechos comerciales viajen como **afirmaciones estructuradas verificadas contra el tenant**, con composición localizada de las frases críticas. Eso reduce falsos positivos, evita efectos aplicados sin respuesta, mejora consistencia multitenant y mantiene la naturalidad conversacional sin añadir llamadas innecesarias a otro LLM.
