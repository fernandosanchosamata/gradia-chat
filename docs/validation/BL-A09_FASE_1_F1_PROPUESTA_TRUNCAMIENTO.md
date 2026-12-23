# BL-A09 — Propuesta mínima para el bloqueo por truncamiento semántico (`L03-14`, `GOLDEN-09-F1`)

**Estado:** A, B y C implementados en local y verificados con pruebas deterministas; **pendiente de ejecución pagada autorizada**.  
**Fecha:** 2026-12-23  
**Base:** `main` en `b27aaeb` + evidencia del lote `GOLDEN-09-F1`; implementación local sobre `f2af7a3`.  
**Evidencia de origen:** [`BL-A09_FASE_1_F1_L03.md`](BL-A09_FASE_1_F1_L03.md) y [`BL-A09_FASE_1_F1_L03_LEDGER.jsonl`](BL-A09_FASE_1_F1_L03_LEDGER.jsonl).

## 1. Objetivo

Desbloquear el fallo técnico de `L03-14` con el cambio mínimo posible, sin refactorización del motor, sin nuevo subsistema de recuperación, sin cambiar modelos, prompt, criterios, rúbricas, datasets ni umbrales, y sin ejecutar pruebas pagadas hasta nueva autorización.

## 2. Evidencia del fallo

- Turno `L03-14`, entrada: «Recuérdame qué elegí, la modalidad y cuánto tengo que pagar.»
- Llamada `semantic` (`openai/gpt-6-luna`): `input 1675`, `output 1500` (límite exacto), `interpretation: invalid_json`, `ms 11020`, coste USD 0,0009593.
- Evento `semantic.generation`: `mode: initial`, `outcome: error`, `modelSteps: 0`.
- Error de Mastra: `Structured output was truncated because the model finished with reason "length"` en `StructuredOutputAccumulator.finalize`.
- Resultado: `failed { reasonCode: "semantic_invalid", retryable: false }`, que el ejecutor del lote convirtió en `technical_failure` y abortó.

## 3. Por qué se alcanzaron los 1500 tokens

1. **El límite lo fija el proveedor del arnés de evaluación, no el motor.** `a09-naturalidad-provider.ts` define `MAX_TOKENS = { chat: 1500, judge: 4096 }` y envía `max_tokens: grading ? MAX_TOKENS.judge : MAX_TOKENS.chat`; por tanto, semántica y comercial comparten el tope de 1500. El motor no fija `max_tokens`; el proveedor real se inyecta como modelo. (`a09-provider.ts`, helper anterior, también fija 1500.)
2. **El límite de Chat Completions incluye tokens de razonamiento.** En OpenRouter/API compatible, `max_tokens` acota la suma de razonamiento + salida visible; los tokens de razonamiento se facturan como salida y, si agotan el presupuesto, la respuesta termina con `finish_reason: "length"` y contenido vacío o parcial. La evidencia literal del ledger no permite separar el reparto exacto porque `a09-naturalidad-provider.ts` solo registra `prompt_tokens` y `completion_tokens`, no `completion_tokens_details.reasoning_tokens`. El coste de la llamada (USD 0,0009593 para 1500 tokens de salida, frente a USD 0,00028–0,00040 de las demás llamadas semánticas) es compatible con que el presupuesto se haya consumido en salida/razonamiento y el JSON haya quedado truncado.
3. **No hay evidencia de esquema inválido del modelo:** el fallo es de corte por longitud (`finishReason: "length"`), no de una respuesta completa que incumpla el esquema. El JSON parcial se interpreta como `invalid_json`.

## 4. Clasificación actual y problema

- `engine.ts` captura el error en `catch` y usa `errorLooksInvalid(error)` con `/schema|validation|json|structured|parse|invalid/i`.
- El mensaje de Mastra contiene «Structured output was truncated…»; la expresión coincide con `structured` y lo clasifica como `semantic_invalid`, `retryable: false`.
- El runtime ya soporta fallos recuperables: `checkpointTurn` reabre el turno (`pending`) hasta 3 intentos si `failed && retryable`. La truncación es una condición transitoria de presupuesto de salida y debería poder reintentarse; no es un error de seguridad ni un esquema prohibido.
- **Matiz del ejecutor pagado:** el test de integración actual lanza `technical_failure` ante cualquier fallo que no sea de guarda (`reasonCode` no empieza por `guard_`). Aunque el motor marque `retryable: true`, el lote seguiría abortando salvo que el ejecutor decida cómo tratar un fallo recuperable. Por eso la primera barrera es evitar el truncamiento con el límite adecuado.

## 5. Propuesta mínima (dos cambios acotados, no implementados)

### A. Subir el límite del Semantic Agent a 4096 tokens

- En `apps/backend/src/tests/helpers/a09-naturalidad-provider.ts`, separar el tope por etapa y enviar 4096 solo a semántica, manteniendo 1500 a comercial y 4096 al juez:
  - `MAX_TOKENS = { semantic: 4096, commercial: 1500, judge: 4096 }` (o equivalente `chat` para comercial).
  - Usar la etapa ya calculada (`stage = grading ? 'judge' : context?.accepted ? 'commercial' : 'semantic'`) para elegir `max_tokens`.
- Actualizar la prueba unitaria `golden-09.test.ts` que fija `MAX_TOKENS = {chat:1500,judge:4096}`.
- Mantener `a09-provider.ts` fuera del alcance salvo consistencia opcional, porque `GOLDEN-09-F1` no lo usa.
- **Coste:** el tope no cambia el coste normal; solo amplía el peor caso de una llamada truncada. Con 4096 tokens de salida el coste máximo estimado es ~USD 0,0023, por debajo de la reserva por llamada (`CALL_RESERVE = 0.004`) y del cap del lote (USD 0,05). No requiere cambiar el presupuesto.
- **Sin cambios** en prompt, criterios, datasets, rúbricas, motor ni esquema.

### B. Clasificar `STRUCTURED_OUTPUT_TRUNCATED` como recuperable

- En `engine.ts`, antes de `errorLooksInvalid`, detectar de forma explícita la truncación por longitud (tipo/nombre/mensaje de error de Mastra `STRUCTURED_OUTPUT_TRUNCATED` o mensaje con `truncated` + `reason "length"`) y devolver `failTurn(tenantId, context, 'semantic_unavailable', true)`.
- Se propone reutilizar `semantic_unavailable` (ya existente y con semántica de reintento en `checkpointTurn`) en lugar de crear un reason code nuevo, para no ampliar el contrato.
- Mantener `semantic_invalid` no recuperable para JSON/esquema inválido sin truncación.
- Si se prevé ejecutar otro lote pagado con esta clasificación, decidir además cómo debe comportarse el ejecutor de evaluación ante un fallo recuperable (por ejemplo, permitir reintento dentro del turno o continuar); no se incluye en esta propuesta mínima.
- **Prueba determinista mínima:** simular un modelo que lanza error de truncamiento y verificar `semantic_unavailable` con `retryable: true`; conservar la prueba de JSON inválido no truncado como `semantic_invalid` `retryable: false`.

### C. Opcional, no bloqueante: registrar tokens de razonamiento

- Añadir al log de la llamada `completion_tokens_details?.reasoning_tokens` (ya devuelto por OpenRouter) para diagnosticar futuros truncamientos. No es necesario para desbloquear el lote y no se propone como requisito.

## 6. Qué no se hace

- No se refactoriza el motor ni se crea un subsistema de recuperación/reintentos complejo.
- No se cambian modelos, prompt `a09.v19`, criterios, rúbricas, datasets ni umbrales.
- No se corrigen aún los hallazgos de calidad conversacional de `L03` (turnos 2, 6, 10 y formato `PEN`/`S/`), registrados como pendientes de evaluación.
- No se reabre, borra ni reintenta `GOLDEN-09-F1`.
- No se ejecutan pruebas pagadas ni se inicia Fase 2.

## 7. Implementación y verificación local (2026-12-23)

- **Aprobado por el responsable:** cambios A y B, más C solo si es sencillo y el proveedor aporta el dato.
- **A implementado:** `a09-naturalidad-provider.ts` usa `MAX_TOKENS = { semantic: 4096, commercial: 1500, judge: 4096 }` y elige el tope por etapa (`semantic`, `commercial`, `judge`). `a09-provider.ts` (helper anterior) no se modificó porque no lo usa el lote.
- **B implementado:** `engine.ts` añade `errorIsTruncated` (id `STRUCTURED_OUTPUT_TRUNCATED`, texto `structured_output_truncated` o mensaje `truncated` + `reason "length"`) y el `catch` semántico devuelve `semantic_unavailable` con `retryable: true`; `semantic_invalid` no recuperable se conserva para JSON/esquema inválido. No se añadieron mecanismos de retry nuevos; se reutiliza `checkpointTurn` existente.
- **C implementado:** el proveedor registra `reasoningTokens` en el ledger solo cuando `usage.completion_tokens_details.reasoning_tokens` es numérico.
- **Proveedor de producción:** verificado que no existe en el repositorio un proveedor OpenRouter de producción con límite equivalente. `ChannelModels` se inyecta en `createChannelExecutor`; `staging-channel.ts` usa modelos deterministas (`createDeterministicSemanticModel`/`createDeterministicCommercialModel`). El tope de 1500 estaba solo en los helpers de evaluación (`a09-naturalidad-provider.ts` y el antiguo `a09-provider.ts`). Si en el futuro se conecta un proveedor real, deberá configurar los límites por etapa; no se amplió el alcance.
- **Pruebas locales:** `npm.cmd test` 213/213 en 23 archivos; `npm.cmd run test:integration` 166 aprobadas y 1 omitida en 10 archivos; `npm.cmd run typecheck --workspace @gradia/backend` correcto. Prueba determinista nueva: truncación semántica (`finishReason: "length"`) → `semantic_unavailable` retryable; JSON inválido completo → `semantic_invalid` no retryable.
- **Hallazgos de calidad:** `PEN`/`S/` retirado de pendientes por decisión del responsable (ambos formatos válidos para el MVP). `L03-2`, `L03-6` y `L03-10` siguen pendientes de evaluación sin corrección.

## 8. Verificación prevista tras autorización

1. Revisar y aceptar esta propuesta.
2. Implementar solo A y B (y C si se acepta), con pruebas deterministas focalizadas y `typecheck`; sin llamadas pagadas.
3. Revisar el diff y confirmar árbol/base limpios.
4. Solo con autorización específica nueva, decidir el siguiente lote/ejecución con `a09.v19` y el límite actualizado; conservar el registro y no reutilizar `GOLDEN-09-F1`.
