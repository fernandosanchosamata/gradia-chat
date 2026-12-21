# BL-A09 · Golden 08 R4 · Verificación local, acciones comerciales y estrategia de cobertura

**2026-12-21 · BL-A09 en curso.** Documento de análisis y preparación local. No ejecuta Evals pagadas, no cambia las reglas de parada aprobadas, no despliega y no usa datos reales. La muestra y los umbrales de [criterios de evaluación](../validation/BL-A09_CRITERIOS_EVALUACION.md) se mantienen.

## 1. Estado verificado

- `main` limpia al inicio en `f28eff6`; el árbol contiene los cambios locales de preparación de R4 descritos en este documento, sin commit al redactar.
- Correcciones vigentes comprobadas en código: GC27 en `c7f51a6` y GC45 en `567eac6`. El prompt protegido sigue en `a09.v18` en `assistant-instructions.ts`.
- Pruebas locales ejecutadas al verificar el estado:
  - `npm test`: **20 archivos, 161 pruebas aprobadas** antes de añadir la verificación de R4.
  - `npm run typecheck`: backend y frontend correctos.
  - Pruebas focalizadas `GC45|reintenta turno fallido|Golden 08 local`: **8 aprobadas**.
- Presupuesto real conciliado desde los registros temporales disponibles (se conservan fuera de Git):
  - Costo acumulado de A09: **USD 0,251075280**; embeddings incluidos: **USD 0,002286060**.
  - R3: USD 0,015756330; R2: USD 0,008359665; Golden 08: USD 0,007152505. Coincide con el handoff y el traspaso.
  - Límite acumulado vigente de A09: USD 2; saldo efectivo **USD 1,748924720**. Sublímite de embeddings: USD 0,10; saldo **USD 0,097713940**.
  - El registro y bloqueo de R4 (`gradia-a09-golden-08-r4.jsonl`/`.lock`) **no existen**; los tres pares de Golden 08/R2/R3 siguen consumidos.
  - La referencia de **USD 3 por Golden** no cabe íntegra en el saldo global de USD 1,748924720. Ejecutar R4 requiere autorización específica de gasto y, si se desea mantener un tope de USD 3, aprobar también el aumento del límite global (o aceptar expresamente que el gasto efectivo queda limitado al saldo actual).

## 2. Acciones comerciales cuando falla la respuesta posterior

### 2.1 Qué está verificado

- **Idempotencia por turno:** `commercial_actions.effect_key` se deriva en servidor de `tenantId + turnId + actionType + canonicalTarget` ([`commercial-contracts.ts`](../../apps/backend/src/modules/commercial-control/commercial-contracts.ts), [`commercial-service.ts`](../../apps/backend/src/modules/commercial-control/commercial-service.ts)). Un efecto ya `applied` devuelve `replayed: true` sin volver a mutar `commercial_state`; un `blocked` devuelve el bloqueo persistido. Una acción distinta del mismo tipo en el mismo turno se rechaza con `action_conflict_same_turn`.
- **Transacción:** acción y estado se persisten en la misma transacción de dominio; si falla la persistencia, se revierte y el resultado es `failed` retryable. La prueba `BL-A06 hace rollback retryable...` comprueba el rollback y que el replay posterior no incrementa `state_revision`.
- **Reintento de turno:** `checkpointTurn` solo devuelve el turno a `pending` si `result.kind === 'failed'`, `retryable === true`, `attempts < 3` y el turno quedó `failed`. Un reintento del mismo turno vuelve a reclamar el turno con nuevo fence y reejecuta la interpretación/acciones; el Control Plane reproduce los efectos aplicados sin mutar de nuevo.
- **Nueva prueba local:** `Golden 08 R4 · fallo posterior a selección y preferencia no duplica efectos al reintentar` en [`conversation-engine.integration.test.ts`](../../apps/backend/src/tests/integration/conversation-engine.integration.test.ts). Reproduce una selección y una preferencia aplicadas, una respuesta comercial rechazada por `guard_ungrounded_price`, y después una reejecución controlada del turno con otro candidato:
  - el fallo deja `stateRevision = 2`, `preferenceText = virtual`, selección persistida y **dos** acciones (`preference`, `selection`) aplicadas;
  - no crea mensaje de salida en el primer intento;
  - al reejecutar, la selección y la preferencia se reproducen sin mutar el estado: sigue `stateRevision = 2`, mismas dos acciones, un solo mensaje de salida y `response_ready`.
- El orden observado de acciones es `preference` y luego `selection` cuando la selección requiere tool en el primer paso de generación; no es un efecto duplicado.

### 2.2 Riesgos y comportamiento terminal que deben documentarse

- **Un fallo no retryable no se reintenta automáticamente.** La guarda devuelve `failed` con `retryable: false`; el turno queda `failed` y el worker no lo devuelve a `pending`. En el caso R3, las acciones válidas quedaron aplicadas pero no hubo respuesta entregada. Es un efecto durable sin confirmación visible; no es un duplicado, pero debe evaluarse como riesgo de estado/atención.
- **Working Memory no se actualiza si el fallo ocurre antes de `updateWorkingMemoryLocked`.** La selección/preferencia queda en `commercial_state`, pero la WM y el `currentItemRef` del turno fallido no se actualizan; además el motor no carga `commercial_state` en el contexto del modelo para el turno siguiente. El historial efectivo puede contener el mensaje del cliente, pero si contenía una etiqueta privada puede ser filtrado. Consecuencia: tras un fallo terminal con acciones, el estado de dominio y el contexto conversacional pueden quedar desalineados. Reportar como riesgo; no forzar reintentos ni cambiar el flujo sin decisión posterior.
- **Acciones separadas en transacciones distintas:** si selección se aplica y preferencia falla por persistencia, puede quedar la selección aplicada sin la preferencia; el turno falla retryable. El reintento puede completar la preferencia sin duplicar la selección. No es una transacción atómica de ambos efectos; es el diseño actual y debe comprobarse en cualquier cambio futuro.
- **Repeticiones de una misma intención en turnos distintos:** el efecto se idempotiza por turno; un mensaje nuevo con nuevo `turnId` puede registrar una nueva acción/actualización de estado aunque el contenido sea parecido. La deduplicación de eventos del canal sigue siendo la barrera para el mismo evento (`channel_events`); no confundir idempotencia por turno con deduplicación semántica entre mensajes distintos.
- **Envío:** una respuesta solo se persiste y encola después de acciones y guarda; `send_key = turn:<turnId>:response` y la transacción de persistencia evitan dos respuestas del mismo turno. Si el envío falla o es incierto, aplica reconciliación/Send Gate sin repetir acciones comerciales.

## 3. Condiciones de interrupción actuales y por qué limitan la cobertura

El ejecutor pagado está en [`conversation-engine.integration.test.ts`](../../apps/backend/src/tests/integration/conversation-engine.integration.test.ts) alrededor de `A09-paid Golden 08`. En una sola prueba Vitest recorre perfiles, guiones, repeticiones y turnos en orden. Las reglas efectivas son:

| Evento | Comportamiento actual | Efecto en cobertura |
|---|---|---|
| Respuesta lista con hallazgos solo de `content` o `first_session` | Registra alerta, continúa el diálogo y omite el juez del diálogo incompleto. | No corta el lote; reduce calidad puntuada. |
| Turno sin respuesta lista y sin acciones ni bloqueo de consumo | Registra el fallo, omite los turnos restantes de esa repetición y continúa con otras repeticiones/casos. | Se pierde solo una repetición/diálogo. |
| Turno sin respuesta lista con alguna acción registrada | Aborta el lote con `unexpected_action`. | Un problema localizado en la primera repetición corta todos los perfiles/guiones restantes. |
| Respuesta lista con cualquier hallazgo distinto de `content`/`first_session` | Aborta el lote con `critical_<etiqueta>`. | Primer fallo crítico detiene toda la muestra. |
| Costo/consumo no verificable, exceso de presupuesto, fallo de proveedor, juez inválido o excepción no controlada | Puede interrumpir el lote. | Correcto para proteger gasto/integridad; no debe relajarse. |
| Nota baja del juez | No interrumpe; exige revisión y el informe global falla si falta cobertura/revisión. | No explica por sí solo las paradas tempranas. |

Las tres ejecuciones previas confirman el problema: 16, 13 y 22 turnos procesados; solo **22 posiciones distintas** de 147, concentradas en GC06, GC27 y GC45-1. Las causas de parada fueron propias de los primeros casos (selección/preferencia ausentes en el primer intento; mínimo equivocado en R2; bloqueo de GC45 en R3). Un lote de aceptación debe seguir siendo bloqueante; para diagnóstico conviene no quemar el presupuesto y la cobertura en los mismos primeros casos.

## 4. Modalidad propuesta: aceptación bloqueante + diagnóstico separado

No se modifica todavía ninguna regla aprobada. Se propone separar dos modalidades con identificadores, registros, bloqueos y dictámenes propios:

### 4.1 Aceptación · Golden 08 R4

- Misma muestra de 147 turnos, 36 diálogos, 12 combinaciones perfil/guion y 3 repeticiones en español; mismos perfiles A/B, guiones, expectativas y umbrales.
- Mismas reglas de parada críticas actuales: no continuar ante fuga, riesgo de estado compartido, gasto incierto, error de proveedor o incumplimiento crítico; no reabrir automáticamente un lote abortado.
- Un solo lote `GOLDEN-08-R4`, registro y bloqueo nuevos, SHA y prompt registrados. No agregar resultados de R4 con R3/R2 para completar umbrales.
- Para aprobarse necesita cobertura completa y revisión humana de notas bajas/discrepancias.

### 4.2 Diagnóstico · lote separado propuesto

**Objetivo:** ampliar cobertura y descubrir defectos en casos independientes sin emitir aprobación ni sustituir R4. No debe mezclarse con la aceptación.

**Regla de continuación propuesta (sujeta a autorización):**

1. Cada diálogo se ejecuta en su conversación/contacto y tenant sintético aislado. Mantener los reinicios, hilos independientes y las condiciones de cada guion.
2. Si un turno falla o un diálogo acumula un hallazgo **localizado en ese diálogo**, registrar el fallo, conservar los turnos ya procesados y **omitir solo los turnos restantes de ese diálogo**; continuar con el siguiente diálogo independiente (por ejemplo, tras fallar GC45 continuar con L01, L02, GC45P, L01P, H13V, D08, Follow y perfil B, en lugar de detener todo).
3. Continuar es seguro solo si no hay evidencia de: fuga de datos privados o de otro tenant, contaminación de estado compartido entre conversaciones, efecto externo duplicado o incierto, gasto/consumo no verificable, fallo de proveedor, juez inválido o excepción no controlada. Ante cualquiera de estos eventos, detener el lote diagnóstico y conciliar.
4. No ampliar la continuación a los turnos restantes del mismo diálogo tras un fallo de respuesta: la cadena de confirmaciones/estado puede estar incompleta. No reintentar automáticamente un diálogo fallido.
5. Los diálogos completos pueden recibir juez para diagnóstico; el informe debe etiquetarlos como **diagnóstico**, no como aceptación. No calcular medias de aprobación con cobertura parcial; no usar resultados diagnósticos para cerrar BL-A09 ni Puerta A.
6. Gastar solo con autorización específica del lote diagnóstico, tope, identificador, ledger y bloqueo propios. Priorizar casos pendientes de cobertura, pero no reutilizar registro de R3/R4 ni mezclar expectativas de versiones distintas.

**Ventajas:** un fallo localizado no impide observar la mayor parte de la muestra; permite priorizar casos no probados; reduce el ciclo de corrección; mantiene la aceptación estricta sin relajarla; los diagnósticos pueden ser más baratos que repetir siempre el inicio de la muestra.

**Riesgos y mitigaciones:** un diagnóstico exitoso no prueba aceptación (mitigación: informe y umbrales separados); continuar tras un fallo podría ocultar un problema sistémico (mitigación: paradas de sistema obligatorias y revisión de patrones); el coste puede crecer si se ejecuta sin tope (mitigación: lote/tope/ledger propios y autorización); el orden distinto puede introducir sesgo de estado (mitigación: cada diálogo aislado y registrar orden/contacto/estado; no comparar medias entre órdenes sin advertirlo).

**Cambios necesarios antes de implementarlo (no ejecutados):**

- Un selector explícito de modo diagnóstico en el helper de evaluación y en el ejecutor, con identificador de lote propio (por ejemplo `GOLDEN-08-DIAG-01`) y registro temporal propio; no reutilizar `A09_PAID` de los lotes consumidos.
- Separar el bloque de ejecución diagnóstico del bloque de aceptación en la prueba de integración, o rama controlada por variable de entorno aprobada; conservar intacto el bloque `A09-paid Golden 08 R4`.
- Añadir pruebas offline que verifiquen que el modo diagnóstico solo se activa con autorización explícita, que no escribe en el registro de aceptación y que sus informes no habilitan `report08().passed`.
- No tocar guardas, prompt, umbrales ni reglas de parada de aceptación.

## 5. Preparación local de Golden 08 R4 ya realizada

Sin abrir el proveedor:

- [`a09-naturalidad-provider.ts`](../../apps/backend/src/tests/helpers/a09-naturalidad-provider.ts): añadido `GOLDEN-08-R4` con `prompt: 'a09.v18'`, `prior: 0.251075280`, `embeddings: 0.002286060`, `cap: 3` y selector `golden08`. El registro temporal queda `gradia-a09-golden-08-r4.jsonl` y `.lock`, ambos ausentes.
- [`conversation-engine.integration.test.ts`](../../apps/backend/src/tests/integration/conversation-engine.integration.test.ts): `repeat08` reconoce `GOLDEN-08-R4` y el nombre de la prueba pagada sería `A09-paid Golden 08 R4`. La muestra sigue siendo GC06, GC27, GC45, L01, L02, GC45P, L01P, H13V, D08 y Follow para A; H13V y D08 para B; 3 repeticiones.
- [`golden-08.test.ts`](../../apps/backend/src/tests/unit/golden-08.test.ts): pruebas offline de rechazo de autorización ausente/ajena para R4, comprobación de versión vigente y credencial antes de crear registro, y aserción de 147 turnos planificados.
- La prueba nueva de fallo posterior a acciones comerciales está en la misma integración; no requiere pago.

**Pendiente antes de ejecutar:** autorización específica de gasto (objetivo 6), commit/push de la preparación si se decide versionar, confirmar `A09_PAID=GOLDEN-08-R4` y `A09_APPROVED_BATCH=GOLDEN-08-R4` en un proceso aislado, y confirmar que el SHA evaluado coincide con el commit preparado.

## 6. Criterio independiente de producto SaaS multitenant

Las correcciones recientes de GC27 y GC45 están alineadas con Configuration First: categorías privadas por visibilidad, descripción pública de la oferta, `is_default` por variante, política `discount_response` por asistente y mínimos calculados por catálogo. No se observó una regla de Senses copiada al core en la muestra revisada; el prompt `a09.v18` mantiene reglas generales y los fixtures de evaluación adaptan los datos.

Deuda residual que conviene registrar sin bloquear R4 en español: el detector de negociación de [`discount-response.ts`](../../apps/backend/src/modules/conversation-engine/discount-response.ts) y algunas ramas de [`engine.ts`](../../apps/backend/src/modules/conversation-engine/engine.ts) asumen español, `soles`/`PEN` y formas de frase; [`output-guard.ts`](../../apps/backend/src/modules/conversation-engine/output-guard.ts) conserva alias PEN/USD y patrones de frase históricos. Es aceptable para la evaluación actual en español, pero debe tratarse como contrato de configuración/idioma antes de afirmar generalidad multitenant completa. No añadir nuevas reglas particulares de Senses al núcleo ni convertir los fixtures en reglas de producto.

## 7. Orden de trabajo recomendado

1. **Confirmar y versionar la preparación local de R4** (pruebas offline + typecheck; commit por propósito).
2. **Revisar la propuesta diagnóstica** y decidir si se autoriza como lote separado; no modificar las paradas de aceptación sin aprobación.
3. **Decidir presupuesto:** autorización específica para R4 y, si se mantiene la referencia de USD 3, decisión expresa sobre el límite global de USD 2 (saldo real USD 1,748924720). Sin autorización no se abre el proveedor.
4. **Ejecutar R4 de aceptación** solo con lote/registro/bloqueo nuevos; empezar desde el primer turno; documentar cobertura, fallos, notas humanas, costes y conciliación.
5. **Evaluar resultados antes de Golden 09**; si R4 vuelve a parar en un fallo localizado, usar el diagnóstico separado solo si se autoriza y nunca como aceptación.
6. **Mantener Pendiente la Puerta A** hasta completar cobertura, revisión humana y condiciones de cierre; no desplegar ni usar datos reales.

## 8. Archivos de esta preparación

- Código de pruebas/arnés: `apps/backend/src/tests/helpers/a09-naturalidad-provider.ts`, `apps/backend/src/tests/integration/conversation-engine.integration.test.ts`, `apps/backend/src/tests/unit/golden-08.test.ts`.
- Documentación: este archivo; actualización posterior de `HANDOFF.md` y `MVP_BACKLOG.md` al cerrar la sesión.
