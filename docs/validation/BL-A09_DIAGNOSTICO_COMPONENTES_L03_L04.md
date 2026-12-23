# BL-A09 — Diagnóstico técnico focalizado de hallazgos `L03` R2 y `L04`

**Fecha:** 2026-12-23  
**Base:** `main` en `8a31434` (árbol limpio).  
**Alcance:** diagnóstico local y determinista; **sin ejecuciones pagadas, sin soluciones implementadas, sin Fase 2**.  
**Principios:** Multitenancy by Design, Configuration First, Conversation First, Mastra Native First; sin heurísticas específicas de Senses, guardas nuevas ni mecanismos que dupliquen Mastra.  
**Evidencia de origen:** `docs/validation/BL-A09_FASE_1_F1_L03_R2_LEDGER.jsonl`, `docs/validation/BL-A09_FASE_1_F1_L04_LEDGER.jsonl`, fixture `evaluations/datasets/a09-horizonte-13.json`.

## 1. Comunicación de acciones exitosas (`L03-10`, `L04-5`)

### Evidencia
- **Instrucciones contradictorias** en `apps/backend/src/modules/assistant-config/assistant-instructions.ts`:
  - línea 18: «No afirmes que una acción o efecto ocurrió si el dominio no lo confirmó. `commercialActions` ya contiene el resultado de las acciones del turno. No las repitas ni des por elegida una opción por preguntar por ella.»
  - línea 28: «No escribas importes, monedas, descuentos, disponibilidad ni **confirmaciones de acciones** en el texto de un bloque `prose`: esos datos los compone el servidor desde el catálogo y el Control Plane.»
  - línea 20: «Al corregir una elección di qué cambió con palabras sencillas.»
- **El motor aplica y expone la acción antes de generar:** `engine.ts` 1123–1164 aplica selección/preferencia y arma `commercialActions`; 1200 lo pasa en `CommercialModelContext`; `buildCommercialMessages` serializa el contexto en el bloque de datos. El modelo recibe `commercialActions: [{ actionType: "selection", status: "applied" }]`.
- **El Response Composer normal no compone acciones:** `composeCommercialResponse(response, offersByAlias, language)` solo copia bloques `prose` y compone `quote` con frases de catálogo. No recibe `commercialActions` ni emite confirmación de selección/preferencia. `composeActionFallback` sí compone esas frases, pero solo se invoca en la ruta de fallo/recuperación (`engine.ts` 1494–1529), no cuando la generación comercial es exitosa.
- **La guarda no bloquea la confirmación cuando la acción está aplicada:** `output-guard.ts` usa `commercialActionState`; la prueba `commercial-blocks-fase1.test.ts` 287–293 acepta «He registrado tu selección.» con `selectionApplied: true`.
- **Evidencia de los ledgers:**
  - `L03-10`: semántica `intents: ["selection"]`, `references: ["contextual"]`; acción `selection` aplicada (`Terapia: primer paquete`, variante `Junior`). Bloque crudo del modelo: `{"blocks":[{"type":"prose","text":"Terapia: primer paquete incluye ocho sesiones individuales de 50 minutos. La disponibilidad y la modalidad se confirman al coordinar la cita."}]}`. La respuesta final es idéntica al `prose`; no confirma explícitamente que la selección quedó aplicada.
  - `L04-5`: semántica `intents: ["correction","selection"]`, `catalog: "Terapia: primer paquete"`; acción `selection` aplicada (`Senior`). Bloque crudo: `{"blocks":[{"type":"prose","text":"Teniendo en cuenta que prefieres presencial, la modalidad del paquete se confirma al coordinar la cita."}]}`. La respuesta final es idéntica; el juez marca claridad `3` y pregunta si el paquete quedó elegido.
  - Contraste: en `L04-8` (`「Ahora eliges la consulta regular...」`) y `L04-10` (`「Elegiste la consulta o sesión regular...」`) el modelo sí confirmó la selección en `prose`; el comportamiento es inconsistente entre turnos.

### Diagnóstico
- **Causa confirmada:** contradicción entre la instrucción que prohíbe confirmaciones de acciones en `prose` atribuyendo su composición al servidor y el Response Composer normal, que no compone acciones. El único vehículo para comunicar la acción en el contrato `prose`/`quote` es `prose`; la instrucción lo desalienta y además choca con «Al corregir una elección di qué cambió…».
- **Hipótesis pendiente:** el grado de omisión depende de cómo interprete el modelo esas reglas (se observó confirmación en `L04-8`/`L04-10` y omisión en `L03-10`/`L04-5`); no hay una regla determinista que garantice la comunicación de la acción aplicada.
- **Componente responsable:** `assistant-instructions.ts` (texto protegido) y `response-composer.ts` / `engine.ts` (la ruta normal de composición no consume `commercialActions`); no es un fallo de la guarda.

### Posibles soluciones mínimas (no implementadas)
1. **Alinear instrucciones (cambio mínimo):** permitir/indicar que, cuando `commercialActions` contenga una acción `applied`, el modelo la confirme brevemente en `prose` con la denominación pública/preferencia, sin afirmar efectos no confirmados; retirar la afirmación de que el servidor compone confirmaciones en la ruta normal. Requiere nueva versión de prompt protegido.
2. **Componer la confirmación en el servidor:** hacer que la ruta normal consuma `commercialActions`/estado y añada la frase localizada existente (`selectionFallback`/`preferenceFallback`) con deduplicación si el modelo ya la mencionó. Es más intrusivo en el contrato y puede duplicar texto; solo si se prefiere garantía determinista.

## 2. Catálogo singular/plural (`L03-5`)

### Evidencia
- Prueba local determinista contra **Catalog Service real** sobre PostgreSQL local con `fixture08('A')` (tenant sintético, catálogo H13 adaptado a perfil A; test temporal ejecutado y eliminado):
  - `searchCatalog(tenant, { query: "paquetes de terapia", limit: 5 })` → **0 ítems**.
  - `searchCatalog(tenant, { query: "paquete de terapia", limit: 5 })` → 1 ítem: `Terapia: primer paquete`, descripción «Paquete de terapia psicológica (Terapia: primer paquete). Incluye ocho sesiones individuales de 50 minutos…», ofertas públicas con etiqueta `Terapia: primer paquete` (3 variantes internas colapsadas luego por `presentationOffers` a la predeterminada `Senior`).
  - `searchCatalog(tenant, { query: "terapia", limit: 5 })` → 3 ítems: `Lenguaje y comunicación`, `Paquete de evaluación psicológica`, `Terapia: primer paquete`.
  - `searchCatalog(tenant, { query: "", limit: 5 })` → 5 primeros ítems por nombre: `Atención familiar y de pareja`, `Consulta o sesión regular`, `Evaluación para certificado en especie valorada`, `Evaluación psicopedagógica`, `Informe psicológico terapéutico` (coincide con las 5 ofertas de `L03-6`).
- Ledger `L03-5`: semántica `intents: ["information"]`, `catalog: "paquetes de terapia"`; comercial `offers: []`, `docs: []`; respuesta de no información.
- Ledger `L03-7`: semántica `catalog: "paquete de terapia"` (singular); comercial `offers: ["Terapia: primer paquete"]`.

### Diagnóstico
- **Causa confirmada:** `catalog-repository.ts` `searchCatalogRepository` (líneas 154–174) busca por **subcadena literal** `position(lower($3) in lower(i.name || ' ' || i.description || ' ' || i.commercial_conditions)) > 0` (y análogo en etiqueta/descripción de variantes). No hay normalización morfológica ni stemming: `"paquetes de terapia"` no es subcadena de `"Terapia: primer paquete"` ni de `"Paquete de terapia psicológica…"` (ambos en singular). El fallo no está en el Semantic Agent: la consulta plural es razonable.
- **Causa confirmada secundaria:** el fallback `uniqueCatalogItemByTokens` (`engine.ts` 367–377) busca cada token (`paquetes`, `terapia`) y exige que el conjunto total de ítems sea exactamente 1; `terapia` devuelve 3 ítems, por lo que no recupera el paquete. `aliasCatalogSearch` (349–363) no aplica porque `L03-5` es `information`, no `selection/correction`, y además sus tokens tampoco dan coincidencia única.
- **Componente responsable:** `CatalogService`/`catalog-repository.ts` (coincidencia literal del catálogo); secundariamente la heurística de fallback del motor en `uniqueCatalogItemByTokens`.

### Posibles soluciones mínimas (no implementadas)
- **Búsqueda de catálogo configurable/estructural:** evaluar en `catalog-repository.ts` una coincidencia por términos normalizados/full-text de PostgreSQL usando la configuración de idioma del asistente/tenant (Configuration First), en lugar de subcadena literal; sin reglas específicas de Senses ni diccionarios ad hoc.
- **Alternativa acotada:** permitir que la búsqueda por tokens del catálogo use coincidencia de tokens relevantes sin exigir que el conjunto global sea único, siempre con filtro de tenant/visibilidad y sin seleccionar automáticamente; validar con pruebas de multitenencia y ambigüedad.

## 3. Comparaciones y `catalogQuery` vacío (`L03-6`)

### Evidencia
- **Contrato semántico** (`semantic-schema.ts` línea 66): «En una comparación, petición de alternativas o búsqueda de algo más económico, usa `catalogQuery` vacío (`""`) y `references` vacío para traer opciones…». La semántica de `L03-6` cumplió: `catalog: ""`, `intents: ["information"]`, `knowledge: "Diferencias entre la consulta o sesión regular y el paquete de terapia: características, duración, modalidad y condiciones"`.
- **Lógica existente `comparisonQueries`** (`engine.ts` 141–150): se ejecuta solo si `!query` y todas las intents son `information`/`price`/`orientation` (línea 822). Su regex exige `se diferencian | diferencias? entre | compara | compare | difference between` seguido de `X y/con/and/with/vs Y`. Probado con Node sobre el texto exacto de `L03-6` («¿Qué diferencia **hay** entre la consulta y el paquete de terapia?»): **no coincide (`null`)** porque espera «diferencia entre», no «diferencia hay entre». Con una variante que contempla «diferencia hay entre» sí extrae `["la consulta","el paquete de terapia"]`.
- Al quedar `pair = []`, el bucle de catálogo busca `query = ""` con `limit: 5` (línea 829–830). La prueba directa de Catalog Service confirma que eso devuelve exactamente los 5 primeros servicios públicos, que coinciden con las `offers` del ledger `L03-6` y excluyen `Terapia: primer paquete`.
- **Conocimiento:** `knowledgeQueries` (`engine.ts` 272–280) sí reconoce la palabra «diferencia» en el mensaje, pero exige que los nombres públicos completos de dos ofertas aparezcan literalmente en el mensaje; en `L03-6` el cliente dice «la consulta» (no «Consulta o sesión regular») y el contexto tiene 5 ofertas, así que devuelve `[query]` sin dividir en dos consultas. Los documentos recuperados fueron `["Primera consulta","Primera consulta","Modalidades de atención"]`.
- **Calidad documental:** el fixture H13 no tiene documento dedicado al paquete de terapia; la información del paquete (ocho sesiones de 50 minutos, duración y condición comercial) está en `Intervención` §5 (chunk pos 5), no recuperado en `L03-6`. La respuesta del modelo fue coherente con el contexto recibido (sin oferta de paquete y sin ese chunk).

### Diagnóstico
- **Causa confirmada:** la instrucción de contrato de usar `catalogQuery: ""` para comparaciones es correcta como señal, pero el motor depende de `comparisonQueries` con una regex que no cubre una formulación española natural («diferencia hay entre … y …»); al no extraer el par, cae en la consulta vacía sin filtro con límite 5, que no garantiza traer las dos familias comparadas. Además `knowledgeQueries` no divide la comparación si los nombres completos no aparecen literales.
- **Hipótesis pendiente:** incluso corrigiendo la detección del par, la recuperación de conocimiento del paquete puede seguir siendo insuficiente si el ranking no prioriza el chunk de `Intervención` §5; falta medir con la consulta de conocimiento resultante.
- **Componente responsable:** `engine.ts` `comparisonQueries` + manejo de `catalogQuery === ""`; `knowledgeQueries` para comparaciones con nombres parciales; calidad del corpus (posible falta de documento específico del paquete, sin confirmar como causa principal).

### Posibles soluciones mínimas (no implementadas)
1. **Ampliar la extracción existente** de `comparisonQueries` para cubrir la forma «diferencia(n) hay entre X y Y» (y equivalentes ya previstas), manteniendo su uso acotado a comparaciones y sin crear selección. Es el cambio más pequeño y respeta el contrato semántico actual.
2. **Evitar el fallback ambiguo de `catalogQuery: ""`:** si no se extraen términos de comparación, usar una consulta de catálogo acotada/explícita o un límite/página mayor antes de decidir; no usar «primeros 5 por nombre» como resultado de comparación. Evaluar junto con la opción 1.
3. **Para conocimiento:** usar los nombres/alias de ofertas del contexto para dividir la comparación cuando las menciones sean parciales (reutilizando el contrato de `knowledgeQueries`), o añadir al corpus un documento del paquete si se decide mejorar la fuente; no cambiar el contrato semántico sin medir primero.

## 4. Recuperación de conocimiento (`L03-12`)

### Evidencia
- **Calidad documental (confirmada):** sí existe contenido relevante en el fixture H13: documento `Modalidades de atención`, sección «5. Requisitos de la atención virtual», chunk pos 5 (369 caracteres): «Para una videollamada se necesita conexión estable a internet, cámara, micrófono, un dispositivo adecuado y un espacio privado y tranquilo. El equipo envía las indicaciones de acceso después de confirmar la cita…». La fragmentación (`chunkKnowledgeDocument`, máx. 900 caracteres) conserva ese requisito completo en un chunk con encabezado.
- El fixture incluye el caso de validación H13 `["¿Qué necesito para conectarme a una atención virtual?", 7]`, donde 7 corresponde a `Modalidades de atención`. Es decir, el corpus fue diseñado para responder esta pregunta; no es un caso de ausencia de documento.
- **Consulta semántica:** `knowledge: "Qué necesito para conectarme a las sesiones virtuales de Terapia: primer paquete"`, `catalog: null`, `references: ["contextual"]`, `intents: ["information"]`. `knowledgeQueries` no es comparación y devuelve esa única consulta.
- **Ranking observado (ledger):** con esa consulta, `docs` devueltos fueron `["Intervención","Primera consulta","Pareja y familia"]`; no aparece `Modalidades de atención`. Los chunks de `Intervención` con contenido virtual son una FAQ genérica («¿Puedo recibir terapia virtual? Depende…», pos 8); `Primera consulta` §5 solo dice «puede ser presencial o virtual»; `Pareja y familia` no contiene los requisitos concretos. La respuesta del modelo («No tengo detalles sobre la plataforma o el equipo…») es coherente con esos hits.
- **Umbral y topK:** el proveedor D05 (`openrouter-embeddings.ts`) fija `defaultMinScore: 0.45`; `searchKnowledge` pide `topK: 3` (motor: `topK = queries.length===1 ? 3 : 1`), consulta al vector store `topK*3 = 9`, filtra `score >= 0.45`, valida documento/revisión/chunk contra la fuente relacional y recorta a 3. El ledger no registra `score` de cada hit (el helper de evaluación solo guarda títulos `docs`), por lo que no se puede saber si `Modalidades de atención` quedó bajo 0.45 o por debajo del top 3.

### Diagnóstico
- **Confirmado:** la calidad documental no es la causa (el requisito existe y está bien fragmentado); el índice se construyó correctamente (13 documentos indexados en el lote, sin fallos de indexación); la consulta semántica es pertinente; el fallo está en la **recuperación/ranking**: el chunk pos 5 de `Modalidades de atención` no entró en el top 3 devuelto.
- **Hipótesis pendientes (no confirmadas por falta de scores en ledger):**
  1. **Ranking/embedding:** la consulta añade «sesiones virtuales de Terapia: primer paquete», términos que acercan el vector a documentos de terapia/consulta/pareja y lo alejan del chunk genérico de requisitos de videollamada; o el chunk de 369 caracteres obtiene similitud menor al umbral 0.45.
  2. **Umbral/topK:** `minScore 0.45` y `topK 3` pueden excluir el chunk relevante si otros tres superan el umbral; no hay evidencia de que el umbral sea incorrecto en general.
  3. **Formulación de la consulta:** la consulta generada por el modelo es razonable pero no usa términos del documento («videollamada», «atención virtual», «requisitos»); podría reformularse o complementarse, sin asumir que sea la causa única.
- **Otros componentes descartados como causa:** autenticación/tenant (mismo tenant), validación relacional de documentos/chunks (solo publica texto vigente), chunking (requisito completo en un chunk), visibilidad (documento público activo).
- **Componente responsable:** interacción entre la consulta generada por el modelo semántico y el ranking denso/umbral de `KnowledgeService` + `PgVector` (`openrouter-embeddings` D05); observabilidad de scores ausente en el ledger de evaluación.

### Posibles soluciones mínimas (no implementadas)
1. **Observabilidad primero:** registrar `score`/posición de los hits de conocimiento en el ledger de evaluación (ya disponible en `KnowledgeHit.score`) para distinguir «bajo umbral» de «fuera del top 3» sin nuevas llamadas.
2. **Ajuste de consulta (si se confirma ranking):** instruir en el contrato semántico que las preguntas de requisitos/consulta de atención usen términos del servicio/modalidad (p. ej. «requisitos de atención virtual») en lugar de añadir la oferta contextual cuando no aporta; validar con casos H13 existentes.
3. **Ajuste de recuperación (si se confirma umbral/topK):** evaluar ampliar topK de conocimiento o recorte por documento (hasta 3 docs distintos) o revisar `minScore` con datos; no bajar umbrales a ciegas ni crear embeddings/RAG propio (Mastra Native First).
4. **Calidad documental:** no requiere cambio inmediato; si se quiere reforzar el enlace con la oferta, podría añadirse una referencia cruzada en el documento del servicio (no un documento nuevo sin medir).

## 5. Naturalidad de `L04`: LLM vs Response Composer determinista

### Evidencia
- **Composición por turno (ledger crudo `L04` vs `composeCommercialResponse`):**
  - **100 % determinista (quote):** T1 → `Consulta o sesión regular cuesta 90 PEN.`; T4 → `Terapia: primer paquete cuesta 600 PEN.` (plantilla localizada `quoteSentence`: `${offerName} cuesta ${price}.`).
  - **Mixto (prose LLM + quote determinista):** T10 → el `prose` «Elegiste la consulta o sesión regular. Prefieres la atención presencial…» es del LLM; la frase final `Consulta o sesión regular cuesta 90 PEN.` la añade el composer.
  - **Solo LLM `prose` (sin cambios del composer):** T2, T3, T5, T6, T7, T8, T9. En T8 hubo dos llamadas comerciales (tool call `setCommercialSelection` + respuesta final) y el texto final es el `prose` del modelo.
  - Balance: **2/10 turnos con respuesta totalmente determinista**, **1/10 mixto**, **7/10 con texto íntegramente del LLM** (8/10 contienen prosa del LLM).
- **Atribución de las críticas del juez (L04):**
  - **Naturalidad (3, aprobada):** cita el turno 4, `Terapia: primer paquete cuesta 600 PEN.` → **plantilla determinista del composer** (no texto del LLM).
  - **Claridad (3, no aprobada; causa de `passed: false`):** cita el turno 5, «la modalidad del paquete se confirma al coordinar la cita», no queda claro si el paquete quedó elegido → **texto `prose` del LLM** (idéntico al bloque crudo), influido por el contexto de acciones pero no redactado por el composer.
  - **Continuidad (4, aprobada):** cita el turno 8, «Ahora eliges la consulta regular y mantienes tu preferencia…» → **texto del LLM**.
  - **Pertinencia (4, aprobada):** cita el turno 6, «incluye ocho sesiones individuales de 50 minutos» → **texto del LLM**.
  - **Estilo (3, aprobada):** cita el turno 3, «La consulta regular, entonces, la prefieres presencial.» → **texto del LLM**.
- **Influencia indirecta del contrato:** el formato de precio obligatorio vía `quote` fuerza frases telegráficas en T1/T4/T10; las instrucciones sobre no escribir confirmaciones de acciones/estilo también condicionan el `prose` del LLM (ver hallazgo 1).

### Diagnóstico
- **Causa confirmada de la parte determinista:** la frase telegráfica de precio del turno 4 (y T1/T10) es del Response Composer/plantilla localizada, no del LLM. Afecta naturalidad y estilo de precio, pero **no** es la causa de la claridad no aprobada.
- **Causa confirmada de la no aprobación (`passed: false`):** claridad media 3 por la respuesta del turno 5 (y el contexto de acciones), generada como `prose` por el LLM. La falta de naturalidad en L04 es por tanto **mayoritariamente del LLM** (prosa y elección de contenido), con una contribución determinista acotada en las respuestas de solo precio (2 turnos completos + 1 frase).
- **Hipótesis pendiente:** la proporción exacta de mejora atribuible a instrucciones vs plantilla requiere una evaluación controlada (no pagada) con variantes de prompt/plantilla; no se puede inferir solo del dictamen.

### Posibles soluciones mínimas (no implementadas)
1. **LLM (mayor impacto):** revisar instrucciones de claridad/estilo y de comunicación de acciones (hallazgo 1); el fallo de claridad de L04-5 es de redacción/confirmación.
2. **Composer (acotado):** valorar la plantilla localizada `quoteSentence` (p. ej. concisión/repetición del nombre) manteniendo invariantes monetarios y el formato por locale; cualquier cambio debe ir con pruebas unitarias de `commercial-locale`/`commercial-blocks-fase1` y sin hardcodear moneda/idioma.
3. **No duplicar Mastra:** no crear un post-procesador lingüístico nuevo; mantener el contrato `prose`/`quote` y la composición determinista de precios.

## 6. Resumen de responsables y estado

| Hallazgo | Causa confirmada | Hipótesis pendiente | Componente principal | Solución mínima posible |
|---|---|---|---|---|
| `L03-10` / `L04-5` acción no comunicada | Instrucciones prohíben confirmar acciones en `prose` atribuyéndolo al servidor; composer normal no las compone | Variabilidad de interpretación del LLM (`L04-8`/`L04-10` sí confirman) | `assistant-instructions.ts`; `response-composer.ts`/`engine.ts` | Alinear instrucciones (o componer acción en servidor con deduplicación) |
| `L03-5` plural sin ofertas | Búsqueda SQL por subcadena literal; «paquetes» ausente en textos en singular; fallback por tokens exige unicidad global (terapia→3) | — | `catalog-repository.ts`; fallback `engine.ts` | Búsqueda full-text/token configurable por idioma y/o fallback de tokens acotado |
| `L03-6` comparación incompleta | `comparisonQueries` no reconoce «diferencia hay entre»; cae en `query:""` limit 5; `knowledgeQueries` no divide por nombres parciales; chunk del paquete en `Intervención` no recuperado | Ranking del chunk de `Intervención` §5 con consulta corregida | `engine.ts` (`comparisonQueries`, `knowledgeQueries`) + corpus | Ampliar extracción de comparación y evitar fallback de 5 primeros; evaluar conocimiento |
| `L03-12` requisitos no respondidos | Documento y chunk correctos existen; no entran en top 3; sin scores en ledger | Embedding/ranking influido por «Terapia: primer paquete»; umbral 0.45/topK 3; formulación de consulta | `KnowledgeService`/PgVector + consulta semántica | Registrar scores; ajustar consulta/topK/umbral con datos; sin RAG propio |
| Naturalidad `L04` | T1/T4/T10 llevan plantilla determinista de precio; T2–T9 texto LLM; claridad (fallo) y estilo/continuidad/pertinencia vienen del LLM | Mejora atribuible a prompt vs plantilla | `response-composer.ts` (precio) y LLM (`prose`) | Ajustar instrucciones; valorar plantilla localizada; sin post-procesador lingüístico |

**Estado:** diagnóstico únicamente; no se implementó ninguna solución, no se ejecutaron pruebas pagadas y no se inició Fase 2. El test temporal de reproducción del catálogo se eliminó; el árbol queda sin cambios funcionales.

