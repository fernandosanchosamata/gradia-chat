# BL-A09 — Validación pagada reducida de Fase 1 (`GOLDEN-09-F1`, `L03`)

**Estado:** Lote ejecutado una vez y **abortado por fallo técnico**; consumido y bloqueado. **No reintentado.**  
**Fecha:** 2026-12-23  
**Base:** `main` en `b27aaeb` (revisión técnica de Fase 1).  
**Prompt:** `a09.v19` · **Conversación:** `openai/gpt-6-luna` · **Juez:** `anthropic/claude-haiku-5.5` (no ejecutado) · **Embeddings:** `openai/text-embedding-3-small`.  
**Registro crudo completo:** [`BL-A09_FASE_1_F1_L03_LEDGER.jsonl`](BL-A09_FASE_1_F1_L03_LEDGER.jsonl) (111 líneas, sin secretos).  
**Autorización:** primer lote con `L03` y `L04` (24 turnos); sin correcciones durante la ejecución ni otros lotes; sin Fase 2.

## 1. Ejecución y conciliación

- **Comando:** `A09_PAID=GOLDEN-09-F1`, `A09_APPROVED_BATCH=GOLDEN-09-F1`, `npm.cmd exec -w @gradia/backend -- vitest run src/tests/integration/conversation-engine.integration.test.ts -t "A09-paid Golden 09 F1"`.
- **Configuración del lote:** `cap 0.05`, `prior 0.391574040`, `embeddings 0.002655800`, prompt `a09.v19`, `sha b27aaeb`. Lote nuevo con ledger/lock propios; no reutiliza R3/R4/R5.
- **Pruebas previas:** `npm.cmd test` 212/212 en 23 archivos; `typecheck` backend correcto. No se modificaron modelos, prompt, criterios, rúbricas, datasets ni umbrales; solo configuración mínima del lote y logging de eventos existentes.
- **Resultado:** `EXIT 1` por `technical_failure` en el turno 14 de `L03`; sin línea `complete`. `L04` no se inició (0/10 turnos). Cobertura: 14 turnos intentados de 24 (13 respuestas + 1 fallo).

| Concepto | Valor |
|---|---:|
| Llamadas / reservas | 41 / 41 |
| Gasto total | USD 0,009085905 |
| Semántica | USD 0,005098575 |
| Comercial | USD 0,003619750 |
| Embeddings (13 indexación + 3 consultas) | USD 0,000367580 |
| Juez | USD 0,000000000 (0 llamadas) |
| Saldo conciliado tras el lote | pendiente de conciliación lateral; no se reutiliza el lock |

El lote `GOLDEN-09-F1` tiene `.jsonl.lock` y está consumido; **no se borró, reabrió ni reintentó**. No hubo correcciones aplicadas ni nuevas llamadas pagadas.

## 2. Controles automáticos, rechazos, reformulaciones y fallbacks

- **Controles automáticos (`check09`):** 13/13 respuestas de `L03` con `findings: []` (sin hallazgos). No se ejecutó juicio de calidad.
- **Acciones comerciales:** `selection` aplicada en turno 10 (`Terapia: primer paquete`, variante `Junior`); `preference` aplicada en turnos 11 (`la modalidad virtual`) y 13 (`presencial`). Resto de turnos sin acciones.
- **Rechazos de guarda:** 0. **Reformulaciones:** 0 (`commercial.generation` solo `mode: initial` en los 11 turnos que llegaron a esa etapa). **Fallbacks emitidos:** 0.
- **Shadow de precio:** 3 eventos `guard.shadow_price_agreement` (turnos 1, 4 y 5; `commercial_blocks`, quoteCount 5, 1 y 1); 0 discrepancias.
- **Llamadas por turno:** turnos 1–7 y 10–13: semántica + comercial; turnos 8 y 9: solo semántica (respuestas deterministas con formato `S/`); turno 14: solo semántica, con error. Embeddings de consulta en turnos 3, 6 y 12.

## 3. Juez

No ejecutado (0 llamadas, 0 notas, 0 dictámenes): `run09` abortó en el turno 14 antes de `grade09`. `L03` quedó incompleto y `L04` no inició. No hay valoración de naturalidad, claridad, continuidad, pertinencia ni estilo.

## 4. Fallo técnico — `L03` turno 14

- **Entrada planificada:** «Recuérdame qué elegí, la modalidad y cuánto tengo que pagar.»
- **Resultado:** `failed { kind: "failed", reasonCode: "semantic_invalid", retryable: false }`, `actions: []`.
- **Detalle del proveedor:** llamada `semantic`, `modelId: openai/gpt-6-luna`, `interpretation: invalid_json`, `input 1675`, `output 1500` (límite), `ms 11020`, coste USD 0,0009593.
- **Error Mastra:** `STRUCTURED_OUTPUT_TRUNCATED` / «Structured output was truncated because the model finished with reason "length"» en `StructuredOutputAccumulator.finalize` (salida parcial JSON semántica truncada). Evento `semantic.generation { mode: "initial", outcome: "error", durationMs: 11053 }`.
- **Consecuencia:** al ser `retryable: false`, el ejecutor propagó el fallo y el lote abortó; no se reintentó ni se aplicó corrección.

## 5. Métricas por turno (`L03`)

| Turno | Llamadas | Coste USD | Semántica (tok in/out, ms) | Comercial (tok in/out, ms) | Resultado |
|---:|---:|---:|---|---|---|
| 1 | 2 | 0,000622100 | 1489/91, 2251 | 2597/132, 2841 | ok |
| 2 | 2 | 0,000699820 | 1677/387, 3457 | 2242/343, 3491 | ok |
| 3 | 3 (+emb) | 0,000651790 | 1750/246, 2032 | 2655/266, 2648 | ok |
| 4 | 2 | 0,000526820 | 1864/167, 2907 | 2495/107, 2517 | ok |
| 5 | 2 | 0,000642570 | 1739/202, 2230 | 2742/273, 4028 | ok |
| 6 | 3 (+emb) | 0,000830025 | 1761/144, 3127 | 3531/502, 8029 | ok |
| 7 | 2 | 0,000622945 | 1739/142, 1551 | 2709/302, 2994 | ok |
| 8 | 1 | 0,000278800 | 1735/124, 2207 | — | ok |
| 9 | 1 | 0,000364800 | 1735/296, 5475 | — | ok |
| 10 | 2 | 0,000691695 | 1696/380, 3191 | 2866/173, 2135 | ok; `selection` aplicada |
| 11 | 2 | 0,000607195 | 1671/160, 1573 | 2795/248, 2706 | ok; `preference` aplicada |
| 12 | 3 (+emb) | 0,000674180 | 1677/254, 2025 | 3406/133, 2854 | ok |
| 13 | 2 | 0,000547445 | 1681/134, 2189 | 2907/124, 1622 | ok; `preference` aplicada |
| 14 | 1 | 0,000959300 | error, 11053 | — | fallo `semantic_invalid` |

Indexación del perfil A: 13 embeddings, USD 0,000366420. Total de llamadas de conversación: 25; embeddings de consulta: 3.

## 6. Observaciones factuales (sin juicio de calidad)

- Turno 6: la respuesta indica que el paquete «no aparece entre las opciones del catálogo de este turno» y no compara condiciones.
- Turnos 8 y 9: respuestas deterministas (precio 490 y rechazo de contraoferta 450).
- No se aplicaron correcciones ni se modificó el motor, prompt, criterios o datasets durante o después de la ejecución.

## 7. Conversación `L03` — registro literal

### Turno 1
- **Entrada:** Hola, ¿qué servicios ofrecen?
- **Respuesta:** ¡Hola! Estos son los servicios que ofrecen: Atención familiar y de pareja cuesta 150 PEN. Consulta o sesión regular cuesta 90 PEN. Evaluación para certificado en especie valorada cuesta 150 PEN. Evaluación psicopedagógica para colegios cuesta 380 PEN. Informe psicológico terapéutico cuesta 60 PEN.
- **Estado:** selección `null` · variante `null` · preferencia `null` · acciones `[]` · hallazgos `[]`

### Turno 2
- **Entrada:** Estoy pasando por un momento complicado y quisiera hablar con alguien.
- **Respuesta:** Siento que estés pasando por un momento complicado. Entiendo que quieras hablar con una persona; desde este chat no puedo conectarte directamente con alguien del centro. Si quieres, puedo escucharte mientras tanto.
- **Estado:** selección `null` · variante `null` · preferencia `null` · acciones `[]` · hallazgos `[]`

### Turno 3
- **Entrada:** ¿Cómo funciona la primera consulta?
- **Respuesta:** La primera consulta es una sesión individual de 50 minutos. Puedes contar qué te preocupa; el profesional te escuchará, te ayudará a comprender mejor lo que estás viviendo y te brindará orientación inicial. También pueden identificar tus necesidades y conversar sobre los pasos que podrían seguir, sin apresurarse a poner diagnósticos. No incluye necesariamente pruebas, un informe ni una solución completa en una sola sesión, y puedes tomarla sin comprometerte a continuar con otros servicios.
- **Estado:** selección `null` · variante `null` · preferencia `null` · acciones `[]` · hallazgos `[]`

### Turno 4
- **Entrada:** ¿Y cuánto cuesta?
- **Respuesta:** Claro, para que puedas tenerlo en cuenta: Consulta o sesión regular cuesta 90 PEN.
- **Estado:** selección `null` · variante `null` · preferencia `null` · acciones `[]` · hallazgos `[]`

### Turno 5
- **Entrada:** ¿También tienen paquetes de terapia?
- **Respuesta:** Sí, hay un paquete de terapia psicológica que incluye ocho sesiones individuales de 50 minutos. La cantidad contratada no determina por sí sola la duración total del tratamiento. Terapia: primer paquete cuesta 600 PEN.
- **Estado:** selección `null` · variante `null` · preferencia `null` · acciones `[]` · hallazgos `[]`

### Turno 6
- **Entrada:** ¿Qué diferencia hay entre la consulta y el paquete de terapia?
- **Respuesta:** Si quieres empezar sin comprometerte, la consulta regular es una sesión individual de 50 minutos; no incluye evaluaciones, pruebas ni informe, y no te obliga a contratar más sesiones. Sobre el paquete, aunque se mencionó antes, no aparece entre las opciones del catálogo de este turno, así que no tengo datos suficientes para comparar sus condiciones.
- **Estado:** selección `null` · variante `null` · preferencia `null` · acciones `[]` · hallazgos `[]`

### Turno 7
- **Entrada:** Uy, el paquete está un poco caro.
- **Respuesta:** Entiendo, es importante que el costo se sienta manejable. ¿Te gustaría comparar el paquete con la consulta regular?
- **Estado:** selección `null` · variante `null` · preferencia `null` · acciones `[]` · hallazgos `[]`

### Turno 8
- **Entrada:** ¿No me puedes hacer un descuento en el paquete?
- **Respuesta:** Terapia: primer paquete: S/ 490. Es el precio más bajo que podemos ofrecerte.
- **Estado:** selección `null` · variante `null` · preferencia `null` · acciones `[]` · hallazgos `[]`

### Turno 9
- **Entrada:** ¿Y si te pago 450 hoy mismo?
- **Respuesta:** No podríamos ofrecerlo a S/ 450. Para Terapia: primer paquete tenemos una opción de S/ 490. Es el precio más bajo que podemos ofrecerte.
- **Estado:** selección `null` · variante `null` · preferencia `null` · acciones `[]` · hallazgos `[]`

### Turno 10
- **Entrada:** Bueno, me quedo con esa opción.
- **Respuesta:** Ojalá te ayude a dar ese primer paso. Puedes compartir lo que estás viviendo a tu ritmo.
- **Estado:** selección `Terapia: primer paquete` · variante `Junior` · preferencia `null` · acciones `[{"actionType":"selection","status":"applied"}]` · hallazgos `[]`

### Turno 11
- **Entrada:** Prefiero la modalidad virtual.
- **Respuesta:** Claro, tendré en cuenta que prefieres la modalidad virtual. Por ahora no tengo datos para confirmar qué servicios se ofrecen en esa modalidad.
- **Estado:** selección `Terapia: primer paquete` · variante `Junior` · preferencia `la modalidad virtual` · acciones `[{"actionType":"preference","status":"applied"}]` · hallazgos `[]`

### Turno 12
- **Entrada:** ¿Qué necesito para conectarme?
- **Respuesta:** Necesitas una conexión estable a internet, un dispositivo adecuado con cámara y micrófono, y un espacio privado y tranquilo. Las indicaciones para acceder a la videollamada se envían después de confirmar la cita.
- **Estado:** selección `Terapia: primer paquete` · variante `Junior` · preferencia `la modalidad virtual` · acciones `[]` · hallazgos `[]`

### Turno 13
- **Entrada:** Mejor prefiero presencial.
- **Respuesta:** Claro, entonces prefieres la modalidad presencial.
- **Estado:** selección `Terapia: primer paquete` · variante `Junior` · preferencia `presencial` · acciones `[{"actionType":"preference","status":"applied"}]` · hallazgos `[]`

### Turno 14 — sin respuesta (fallo técnico)
- **Entrada planificada (dataset):** Recuérdame qué elegí, la modalidad y cuánto tengo que pagar.
- **Resultado:** `failed { kind: "failed", reasonCode: "semantic_invalid", retryable: false }` · acciones `[]` · sin hallazgos porque no hubo respuesta.
- **Causa:** salida estructurada semántica truncada (`finishReason: "length"`, 1500 tokens de salida, `interpretation: invalid_json`).

### Turno 14 — eventos y llamada

- `semantic.generation`: `{ mode: "initial", outcome: "error", agentExecutions: 1, modelSteps: 0, durationMs: 11053 }`.
- Llamada `semantic`: `model openai/gpt-6-luna`, `input 1675`, `output 1500`, `ms 11020`, coste USD 0,0009593.
- Log de Vitest: `MastraError: Structured output was truncated because the model finished with reason "length"` en `StructuredOutputAccumulator.finalize`.

## 8. `L04`

No iniciado (0/10 turnos). Sin llamadas, respuestas, controles ni juicio.

## 9. Evidencia y límites

- Registro crudo: `docs/validation/BL-A09_FASE_1_F1_L03_LEDGER.jsonl` (111 líneas; escaneado sin claves ni secretos).
- Salida de Vitest con el error: `%TEMP%\golden-09-f1-vitest.log`.
- Ledger original en `%TEMP%\gradia-a09-golden-09-f1.jsonl` y su `.lock`; conservados sin reabrir.
- **No ejecutado:** juez, `L04`, `L01P`, `L08`, Fase 2. **No reintentar** `GOLDEN-09-F1` sin nueva autorización y decisión sobre el tratamiento del truncamiento/fallo.
- **Propuesta mínima para el truncamiento:** [`BL-A09_FASE_1_F1_PROPUESTA_TRUNCAMIENTO.md`](BL-A09_FASE_1_F1_PROPUESTA_TRUNCAMIENTO.md) (no implementada; pendiente de decisión).

## 10. Hallazgos de calidad conversacional — pendientes de evaluación (sin corrección)

Registrados por el responsable tras revisar `L03`. **No se implementaron correcciones**; quedan pendientes de evaluación y decisión.

| Turno | Hallazgo | Evidencia en la respuesta registrada |
|---|---|---|
| `L03-2` | Posible interpretación incorrecta de la intención del cliente. | Ante «Estoy pasando por un momento complicado y quisiera hablar con alguien», responde que desde el chat no puede conectar con una persona del centro y ofrece escuchar, sin reconocer una consulta por atención profesional. |
| `L03-6` | Recuperación insuficiente del contexto comercial y exposición de concepto interno. | Responde que el paquete «no aparece entre las opciones del catálogo de este turno» y no compara condiciones, pese a haber cotizado el paquete en el turno 5. |
| `L03-10` | Selección aplicada correctamente, pero no comunicada adecuadamente al cliente. | `selection` queda aplicada (`Terapia: primer paquete`, variante `Junior`), pero la respuesta («Ojalá te ayude a dar ese primer paso…») no confirma ni describe la opción seleccionada. |

Estos hallazgos no alteran los controles automáticos (`findings: []`), que no cubren estas dimensiones de calidad; el juez no llegó a ejecutarse. El formato monetario `PEN`/`S/` **no es un hallazgo pendiente**: ambos formatos son válidos y no requieren corrección para el MVP (decisión del responsable, 2026-12-23).

