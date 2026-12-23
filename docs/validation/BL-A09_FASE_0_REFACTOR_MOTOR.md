# BL-A09 · Fase 0 · Spike y congelación de línea base para el refactor del motor

**Estado:** Fase 0 ejecutada en local; pendiente de revisión y aprobación.  
**Base analizada:** `main` en `a7f39d0`.  
**Alcance:** solo spike local, línea base, revisión del contrato de bloques, evaluación de control de prosa libre y definición de criterios. Sin cambios funcionales en producción, sin migraciones y sin llamadas pagadas.

## 1. Resultados del spike local

Script reproducible: [`scripts/check/a09-fase-0-refactor-spike.ts`](../../scripts/check/a09-fase-0-refactor-spike.ts).

Comando:

```text
node --import tsx scripts/check/a09-fase-0-refactor-spike.ts
```

Entorno/versiones comprobadas: Node v24.22.1, TypeScript 6, `@mastra/core@1.89.0`, `@mastra/memory@1.44.0`, `@mastra/pg@1.40.1`. Modelo simulado `MastraLanguageModelV2Mock`, almacenamiento `InMemoryStore`; sin red, sin proveedor real, sin PostgreSQL y sin migraciones.

### 1.1 Contrato de bloques

| Comprobación | Resultado |
|---|---|
| Schema estricto con `prose` y `quote` | Acepta bloques válidos |
| Campo libre `amount` dentro de `quote` | Rechazado por `strictObject` |
| Prosa con dígitos y palabras naturales (`3`, `citas`, `disponible`, `descuento`) | Aceptada por el schema; no se prohíbe vocabulario |

Este resultado confirma que el bloque `quote` puede ser la unidad que controla conjuntamente oferta, precio y moneda; el precio no se acepta como campo libre del modelo.

### 1.2 Structured Output + tool + memoria + prepareStep

Escenario con `Agent.generate()` usando:

- `structuredOutput` estricto (`blocksSchema`, `errorStrategy: 'strict'`, `jsonPromptInjection: 'inline'`);
- una tool `setSelection` con efecto contado;
- `Memory` con `readOnly: true`, `lastMessages: false`, `workingMemory.enabled: false` para la inyección del agente;
- `maxSteps: 2` y `prepareStep` que activa la tool en el primer paso y la desactiva en el segundo;
- modelo simulado que primero devuelve una llamada a tool y después JSON de bloques.

Resultado:

| Métrica | Resultado |
|---|---:|
| Generación completada | Sí |
| Llamadas al modelo | 2 |
| Pasos del agente | 2 |
| Ejecuciones de la tool | 1 |
| `result.object` válido contra `blocksSchema` | Sí |
| `result.text` contiene JSON | Sí |
| Mensajes nuevos persistidos en memoria readOnly | 0 |
| Hilo de memoria modificado | No |

Conclusión: en esta versión de Mastra, `structuredOutput` + tool + `prepareStep` + `Memory` readOnly funciona en una única ejecución del agente con dos pasos de modelo (tool-call y respuesta estructurada final), sin una llamada adicional de structuring y sin escrituras de memoria del agente.

**Límite:** el spike usa `InMemoryStore` y el modelo simulado. No cubre todavía `PostgresStore`, concurrencia real, ni el camino completo de Working Memory nativa con `workingMemory.enabled: true`; eso queda para la validación de integración de Fase 1.

### 1.3 Error estructurado y recuperación sin repetir tools

Escenario de recuperación:

1. Primera generación: la tool se ejecuta una vez y el segundo paso devuelve un bloque `quote` con un campo `amount` no permitido. `errorStrategy: 'strict'` lanza `StructuredOutputValidationFailed` y no hay respuesta válida.
2. Segunda generación dentro de la misma prueba conceptual: se repite la llamada con `activeTools: []`, `toolChoice: 'none'` y mismo `Memory` readOnly; el modelo devuelve bloques válidos.
3. Se comprueba el contador de efectos y los mensajes de memoria.

Resultado:

- La primera generación falla por validación estricta.
- El efecto de la tool ocurre una sola vez antes del fallo.
- La segunda generación se completa con una llamada al modelo y `result.object` válido.
- El contador de efectos no aumenta durante la recuperación.
- El hilo de memoria sigue sin mensajes nuevos.

Conclusión: Mastra permite la recuperación en una llamada adicional sin volver a ejecutar tools si se desactivan explícitamente. La garantía de “una sola reformulación por turno” no puede depender solo de la memoria del proceso; requiere el mecanismo durable descrito en la sección 4.

**Limitación del mock:** el modelo simulado no representa variabilidad real de proveedor ni latencia/coste; solo valida el contrato técnico de Mastra. No se ejecutaron llamadas pagadas.

## 2. Congelación de la línea base

### 2.1 Git y entorno

- Commit base: `a7f39d0`.
- Sin cambios en `apps/backend/src` ni en migraciones durante Fase 0.
- Artefactos de Fase 0: este informe y el script de spike.
- No se ejecutaron llamadas pagadas ni se modificaron registros temporales.

### 2.2 Resultados locales congelados

| Comando | Resultado |
|---|---|
| `npm.cmd test` | 22 archivos, **198 pruebas aprobadas** |
| `npm.cmd run test:integration` | 9 archivos aprobados y 1 omitido; **158 pruebas aprobadas y 1 omitida** |
| `npm.cmd run typecheck` | Backend y frontend correctos |
| `node --import tsx scripts/check/a09-fase-0-refactor-spike.ts` | Spike determinista correcto según secciones 1.1–1.3 |

### 2.3 Evidencia congelada de problemas actuales

La línea base conserva como evidencia de regresión:

- [R3/R4](BL-A09_GOLDEN_09_R3_R4.md) y [R5](BL-A09_GOLDEN_09_R5.md): falsos positivos de `guard_ungrounded_price` y `guard_availability_not_allowed` en respuestas correctas.
- R3/L01P-3: «Es una sesión individual de 50 minutos y cuesta 90 PEN».
- R4/R5 L03-1: listados con «…, por S/ 150/380» y cláusulas tras punto y coma.
- R4/L04-8 y R4/L08-1: alias abreviado frente a nombre público exacto y consulta amplia de catálogo.
- R5/L04-5: selección aplicada y respuesta bloqueada por «esta se confirma al coordinar la cita», dejando `effects_without_response`.
- [R2](BL-A09_GOLDEN_09_R2.md) y [R2 correcciones](BL-A09_GOLDEN_09_R2_CORRECCIONES.md): antecedentes de atribución de variantes, descuentos y alias.

Estos casos se consideran fixtures de aceptación para la Fase 1; no se reescriben ni se eliminan.

### 2.4 Métricas de complejidad actuales

- `conversation-engine/engine.ts`: 1.235 líneas.
- `conversation-engine/output-guard.ts`: 494 líneas; contiene segmentación, extracción, atribución de precios, variantes, disponibilidad, descuentos, confirmaciones y cobertura.
- `conversation-engine` contiene múltiples módulos con regex/heurísticas de entrada y salida; el inventario detallado está en [RESPUESTA_ANALISIS_MOTOR.md](../../RESPUESTA_ANALISIS_MOTOR.md).

## 3. Revisión del contrato de bloques

### 3.1 Recomendación para Fase 1

Se mantiene el contrato de bloques ordenados y tipados, con estas restricciones:

- **Sin `reply` libre independiente ni colección separada de `claims`.**
- **Sin placeholders de precio en la Fase 1.** El bloque crítico completo es la unidad de control.
- `quote` controla conjuntamente:
  - alias de oferta(s) autorizadas del turno;
  - nombre público;
  - importe y moneda oficiales del catálogo;
  - formato localizado por el compositor.
- `prose` conserva la naturalidad y **no se somete a listas crecientes de palabras prohibidas ni a prohibición general de dígitos**.
- En la primera fase, la duración y las condiciones pueden seguir usando la verificación existente contra fuentes autorizadas mientras no exista un campo estructurado de duración; no se convierte el texto libre en fuente de precio/moneda.

Contrato mínimo recomendado para Fase 1:

```ts
type PhaseOneResponse = {
  blocks: Array<
    | { type: 'prose'; text: string }
    | { type: 'quote'; offers: string[] }
  >;
};
```

- `quote` puede contener una oferta, varias ofertas de una misma familia o una lista corta de ofertas autorizadas.
- El servidor valida que todos los alias existan en las ofertas del turno y que el precio/moneda se obtenga del catálogo, no del modelo.
- Las confirmaciones, disponibilidad y descuentos se incorporan como bloques completos en Fases 2/3; en Fase 1 los fallbacks seguros de consistencia de acciones pueden usar un bloque/mensaje servidor mínimo, sin confiar en texto libre del modelo para confirmar efectos.

### 3.2 Revisión de placeholders

Se acepta la precisión del responsable: **no se incorporan placeholders independientes de precio en Fase 1**. Un placeholder como `{{price:offer-1}}` dentro de una frase que pueda referirse a otra oferta reintroduce el problema de atribución. Si en el futuro se justifica, deberá estar ligado a un bloque completo y validado; no es requisito de la primera fase.

## 4. Control de la prosa libre: alternativas evaluadas

Se rechaza la prohibición general de dígitos o de palabras como `cita`, `disponible`, `descuento` o `rebaja`: generaría falsos positivos, reduciría naturalidad y trasladaría el problema a listas léxicas crecientes.

### 4.1 Alternativas

| Alternativa | Ventajas | Riesgos / coste | Latencia / tokens | Evaluación |
|---|---|---|---|---|
| **A. Prohibir dígitos/palabras críticas en `prose`** | Fácil de implementar; bloqueo determinista | Falsos positivos, rigidez, listas crecientes por idioma y negocio; contradice naturalidad | Sin llamada extra | **Descartada** |
| **B. Solo contrato de bloques + prompt + compositor** | Sin listas ni bloqueo de vocabulario; máxima naturalidad; sin coste adicional | Una afirmación crítica no autorizada podría colarse en prosa libre; solo la detectan pruebas/Evals o revisión | Sin coste añadido | **Base recomendada**, insuficiente como única garantía de seguridad sin métricas |
| **C. Invariante de literales monetarios** | No prohíbe dígitos ni palabras en general; detecta tokens monetarios (símbolos/códigos ISO configurados) que no provengan del compositor; determinista | No detecta necesariamente números sin símbolo/código ni afirmaciones cualitativas; requiere cuidado con formatos regionales | Muy bajo | **Complemento recomendado** de B; es verificación de tokens, no atribución semántica |
| **D. Validación semántica selectiva con LLM** | Puede detectar contradicciones/afirmaciones en prosa que B/C no ven | Añade llamada, latencia, coste y no determinismo; no es garantía de seguridad; riesgo de falsos positivos/negativos | +1 llamada en turnos seleccionados; latencia y tokens adicionales | **No en camino normal de Fase 1**; evaluar en shadow/Evals y, si se autoriza, en turnos de alto riesgo con umbral medido |
| **E. Validador LLM offline / juez A09** | Sirve para medir y bloquear regresiones antes de publicar; sin coste por turno en producción | No impide una afirmación no vista en producción hasta que aparezca | Coste solo en lotes autorizados | **Recomendada** como parte de Evals y shadow |
| **F. Composer-only para turnos de alto riesgo** | Cero prosa libre en preguntas críticas; máxima consistencia | Reduce naturalidad y puede sonar plantilla; no debe ser el modo general | Sin llamada extra | **Fallback opcional por política**, no modo global |
| **G. Segunda pasada/autovalidación del mismo LLM sin llamada extra** | Coste cero adicional aparente | No es una validación independiente fiable; puede repetir el mismo error; añade complejidad al schema | Similar | **No recomendada** como control de seguridad |
| **H. Guarda heredada en shadow + invariantes bloqueantes** | Permite medir divergencias sin detener respuestas ya validadas; mantiene seguridad interna | La guarda shadow no debe usarse como autoridad; requiere interpretación de métricas | Bajo | **Recomendada durante transición** (ver sección 6) |

### 4.2 Recomendación para prosa libre

1. **No prohibir vocabulario ni dígitos.**
2. Los hechos críticos nacen solo en bloques tipados y el compositor controla identidad+precio+moneda.
3. Activar una **invariante de literales monetarios**: si el texto renderizado contiene un importe con símbolo/código de moneda que no corresponde a un hecho renderizado por el compositor, se considera violación de invariante y se recupera o falla de forma segura. No es atribución semántica de frases ni una lista de palabras del negocio.
4. Mantener las **invariantes de seguridad** (términos internos, IDs, acciones no aplicadas, límites) como bloqueantes.
5. Tratar la prosa libre con **riesgo residual documentado**:
   - frases cualitativas o de disponibilidad sin literal monetario podrían no ser detectadas por C;
   - medir este riesgo con el juez A09 y con un **validador semántico en modo shadow/Evals** sobre todos o una muestra de diálogos;
   - si los resultados muestran riesgo inaceptable, habilitar validación semántica selectiva síncrona **solo por configuración de riesgo del turno** (por ejemplo, disponibilidad/descuento en políticas sensibles), con presupuesto y umbral de latencia aprobados; no lista de palabras.
6. No meter una segunda llamada LLM en el camino normal sin evidencia; coste/latencia se medirán antes de decidir.

## 5. Consistencia y recuperación: hallazgos y mínima persistencia necesaria

### 5.1 Qué se reutiliza

- `commercial_actions.effect_key` + `commercial_state.state_revision`: idempotencia y replay de selección/preferencia (`commercial-service.ts`).
- `validateAuthorizedCommercialTurnRepository`: revalidación de turno, fence, lease, modo y revisión.
- `send_key = turn:<turnId>:response`: evita dos respuestas del mismo turno (`engine.ts` / migración M04).
- `turns.fence`, `attention_epoch`, `activation_epoch`, `attempt_count` y `conversation.active_turn_id`.
- `savePendingResponse`: inserta mensaje, refs y job en transacción bajo fence.
- `projectAcceptedOffers`: solo proyecta ofertas de mensajes `accepted`.
- `send-gate.ts`: distingue `accepted`, `failed`, `uncertain`, `cancelled`; `uncertain` no se reintenta y va a reconciliación.

### 5.2 Límite encontrado

`app.turns.attempt_count` y `app.jobs.attempt_count` cuentan reclamaciones de trabajo, no reformulaciones internas del agente. Si el proceso cae después de una reformulación fallida y antes de persistir el fallo, un reintento de job podría volver a reformular. Por tanto, **los mecanismos actuales no garantizan estrictamente una única reformulación por turno lógico** sin un registro durable adicional.

Además, `commercial_actions` no guarda el objetivo concreto (solo `effect_key`, tipo, estado y revisión); para recuperar la confirmación puede usarse `commercial_state` si su `state_revision` coincide con la última acción aplicada del turno. Si otra acción posterior cambió el estado, no se debe reconstruir la oferta desde el estado actual; un fallback seguro debe ser genérico o el turno debe quedar en reconciliación.

### 5.3 Modificación mínima recomendada (para aprobar en Fase 1; no ejecutada)

La opción mínima justificada es añadir a `app.turns` un campo durable, por ejemplo:

- `response_reformulation_used boolean not null default false` (o `response_reformulation_at timestamptz`).

Reglas:

- Se marca atómicamente bajo el mismo fence/lease del turno antes de invocar la reformulación.
- Si ya está marcado, no se vuelve a reformular: se usa fallback seguro o se mantiene el fallo reconciliable.
- No crea tablas ni motores paralelos; reutiliza el turno, su fence y la transacción de dominio existente.
- Requiere migración y revisión de grants de `app.turns` en Fase 1; no se ha creado en Fase 0.

Para congelar acciones aplicadas en el reintento se propone **no añadir snapshot inicialmente**: consultar `commercial_actions` del turno y `commercial_state`; si la revisión de estado coincide con la última acción aplicada del turno, usar las ofertas/preferencia actuales para el fallback/conformación; si no coincide, emitir un fallback seguro genérico o reconciliar sin nombrar una oferta no verificable. Si las pruebas de crash/concurrencia demuestran que esto no basta, se justificará aparte una instantánea mínima (columna JSON) sin tocar el Control Plane.

### 5.4 Fallos de entrega WhatsApp

Para el diseño de Fase 1/2:

- `accepted`: único caso que proyecta ofertas comunicadas y alimenta el historial efectivo.
- `uncertain`: nunca reenviar automáticamente; mantener `needs_reconciliation`; reconciliación con evidencia externa; alinear estado comercial/WM cuando se confirme.
- `failed` definitivo: no duplicar envío; reconciliar turno/estado/WM. Un reintento de entrega solo se considerará si el proveedor garantiza no entrega previa y se aprueba una política específica; no se relaja `send_attempts=0` sin análisis.
- Acciones aplicadas + fallo de entrega: sincronizar Working Memory con `commercial_state` aplicado (idempotente y bajo fence), sin marcar ofertas como comunicadas hasta `accepted`.

## 6. Mastra Native y modo shadow de guardas heredadas

### 6.1 Decisión técnica sobre Mastra

- Usar `Agent.generate` con `structuredOutput` y `errorStrategy: 'strict'` para el agente comercial.
- Mantener una sola llamada normal; `jsonPromptInjection: 'inline'` no añadió una segunda llamada en el spike.
- Usar `Memory`/`PostgresStore` y tools existentes; no introducir un `Processor` o `RequestContext` por el solo hecho de usar Mastra Native. Un `Processor` solo se incorporará si aporta trazabilidad/tripwire o integración concreta; el flujo de recuperación actual necesita capturar el error y decidir reformulación/fallback en el orquestador.
- No se añaden frameworks de plantillas, DSL ni motores propios.

### 6.2 Diferencia entre guardas bloqueantes y shadow

Propuesta para Fase 1:

**Bloqueantes siempre:**

- Schema de bloques y validación de alias/ofertas/acciones.
- Coherencia con Control Plane: no confirmar acción no aplicada.
- Permisos de precio/descuento/disponibilidad y términos protegidos/IDs internos.
- Invariante de literal monetario no renderizado por el compositor.
- Límite de respuesta, formato y estado de turno/fence/lease.
- Fallo seguro si no se puede componer respuesta válida.

**Shadow durante la comparación:**

- La guarda heredada de atribución semántica (`priceMentionsAreGrounded`, regex de disponibilidad/descuento y detección de frases de confirmación) calcula `would_block` y `reasonCode` **sin bloquear** las respuestas cuya información crítica ya fue validada por el nuevo contrato, **solo en las rutas migradas y cuando la cobertura equivalente esté demostrada**.
- Se registran métricas: número de `would_block`, motivos, ejemplos sintéticos, diferencias entre guarda nueva y heredada.
- Las rutas no migradas mantienen la guarda heredada bloqueante hasta su fase.
- No se elimina la guarda heredada hasta que las pruebas y la matriz A09/R3-R5 demuestren cobertura equivalente o superior.

## 7. Criterios de aceptación y métricas de Fase 1

### 7.1 Calidad y seguridad

- 100 % de pruebas deterministas existentes verdes y nuevas pruebas de bloques/validador/compositor verdes.
- Cero importes/monedas no autorizados renderizados o aceptados en pruebas negativas y fuzz.
- Cero falsos positivos de atribución de precio en los fixtures de R3/R4/R5 y en la muestra A09 definida.
- Cero confirmaciones de acciones no aplicadas; cero duplicados de `commercial_actions`/`messages`.
- Recuperación: todo error `recoverable_output` tiene como máximo una reformulación; si falla, fallback seguro o estado reconciliable; las tools no se repiten.
- Reintento/crash: mismo `turnId` no duplica efectos ni respuestas; Working Memory reconciliada si hubo acción aplicada.
- Entrega: `accepted` proyecta ofertas; `failed`/`uncertain` no proyecta ofertas no aceptadas y no reenvía a ciegas.

### 7.2 Métricas a medir

- Falsos positivos y falsos negativos de guardas (bloqueantes y shadow) por caso y perfil.
- Tasa de respuestas compuestas y tasa de reformulación/fallback.
- Llamadas LLM por turno: camino normal debe ser 1 semántica + 1 comercial; reformulación solo en fallo recuperable; sin llamada extra de structuring.
- Tokens de entrada/salida y latencia p50/p95 por etapa (semántica, comercial, reformulación, validación/composición).
- Resultados A09/Golden 08 con juez selectivo cuando se autoricen pasadas pagadas; no combinar coberturas.

### 7.3 Criterios provisionales de latencia/coste

- No aumentar el número de llamadas LLM en el camino normal.
- Medir el coste de tokens del schema de bloques frente a la línea base; fijar umbral con datos antes de aprobar Fase 1 en producción.
- Validación semántica LLM síncrona no forma parte del camino normal de Fase 1; solo shadow/Evals o decisión posterior con presupuesto y latencia medidos.

## 8. Alcance definitivo propuesto para Fase 1

Incluye:

1. Contrato `prose` + `quote` completo; sin placeholders.
2. Validador determinista de bloques/alias/ofertas/moneda/acciones.
3. Response Composer localizado (locale BCP-47, `Intl.NumberFormat`, recursos versionados es/en) para `quote`.
4. Metadata de ofertas comunicadas desde bloques; Working Memory/proyección sin parsear texto final.
5. Invariante de literales monetarios no renderizados; resto de invariantes de seguridad activas.
6. Recuperación: reformulación única sin tools, fallback seguro, reconciliación de Working Memory, usando idempotencia/fencing existentes; modificación mínima de `app.turns` para el flag de reformulación si se aprueba migración.
7. Guarda heredada de atribución de precio en shadow solo en rutas migradas; resto sigue bloqueando.
8. Pruebas unitarias, integración local, regresiones R3/R4/R5 y medición de latencia/tokens sin pagos.

Queda expresamente fuera de Fase 1:

- placeholders de precio;
- bloques de disponibilidad/descuento/confirmación conversacionales completos (salvo fallback seguro mínimo para consistencia de acciones);
- retirada de guardas heredadas de disponibilidad/descuento/confirmación;
- heurísticas semánticas de entrada;
- validación LLM síncrona en producción;
- migraciones ejecutadas, cambios de producción y pasadas pagadas.

## 9. Limitaciones de Fase 0

- El spike usa modelos simulados y `InMemoryStore`; no valida variabilidad real de proveedor ni `PostgresStore`/concurrencia en el nuevo contrato comercial.
- No se probó todavía una llamada real con `structuredOutput` + tools + Memory en el proveedor; requiere autorización pagada.
- El contrato de bloques es conceptual; no existe aún validador/compositor implementado.
- La invariante de literales monetarios y la validación semántica selectiva son propuestas de diseño, no código ejecutado.
- La persistencia de reformulación única y la reconciliación de fallos de entrega requieren implementación y aprobación de Fase 1.
- Las pruebas locales actuales no cubren todavía el flujo futuro de bloques; la línea base es la del motor actual.
