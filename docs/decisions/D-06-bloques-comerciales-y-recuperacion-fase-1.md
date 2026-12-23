# D-06 - Fase 1 del refactor del motor: bloques comerciales, compositor y recuperación durable

- **Fecha:** 2026-12-22
- **Estado:** Aprobada para implementación local de Fase 1; implementación **Pendiente de validación** (revisión, LLM real, Evals y staging)
- **Ámbito:** Conversation Engine, Control Plane comercial, Mastra Native, Working Memory y persistencia de turnos
- **Evidencia:** `docs/validation/BL-A09_FASE_1_REFACTOR_MOTOR.md`, `scripts/check/a09-fase-1-metrics.ts`, `apps/backend/src/tests/unit/commercial-blocks-fase1.test.ts`, pruebas de integración locales

## Decisión

Se aprueba para Fase 1 el siguiente diseño mínimo, sin ampliar el alcance del MVP:

1. **Contrato comercial de bloques ordenados** `prose`/`quote`, sin `reply` libre, `claims` separados ni placeholders de precio. `quote` referencia alias locales autorizados del turno y el servidor compone identidad pública, importe y moneda desde catálogo y fuentes autorizadas.
2. **Validador determinista** de schema, alias, ofertas autorizadas para el contexto, omisión de la oferta solicitada y permiso de precios; **Response Composer localizado** con locale BCP-47, `Intl.NumberFormat` y recursos versionados en código (`a09.locale.v1`), inicialmente `es`/`en`.
3. **Prosa libre controlada por contrato e invariante de literales monetarios**: no se prohíben palabras ni dígitos en general ni se crean listas de palabras del negocio. Se mantienen bloqueantes disponibilidad, descuentos, confirmaciones, términos protegidos/IDs, duración y límites.
4. **Guarda heredada de atribución de precios en shadow** solo en rutas migradas, registrando discrepancias sin bloquear respuestas ya validadas por el nuevo contrato. Las invariantes de seguridad siguen bloqueantes; las rutas no migradas conservan la guarda heredada bloqueante.
5. **Recuperación acotada y durable:** máximo una reformulación por turno lógico para errores recuperables de salida, sin tools de efectos secundarios, con feedback estructurado y persistencia atómica del flag `app.turns.response_reformulation_used` bajo fence/lease. Errores de seguridad no se reformulan; errores transitorios conservan el turno retryable.
6. **Consistencia de efectos y Working Memory:** selección/preferencia se mantienen antes de generar; si la salida no es válida tras la reformulación se compone un fallback seguro localizado desde `commercial_state`/acciones del turno; la reconciliación de WM es determinista e idempotente y no marca ofertas comunicadas hasta `accepted`.
7. **Mastra Native y observabilidad:** `Agent.generate` con `structuredOutput` estricto, tools y memoria readOnly existentes; sin `Processor`/`RequestContext` innecesarios. Se registran métricas por etapa (agente, pasos de modelo, tokens, latencia) distinguiendo ejecuciones de agente de llamadas/pasos de modelo.

## Motivo

Las guardas por heurísticas lingüísticas acumulaban falsos positivos/negativos en atribución de precios (R3/R4/R5) y los fallos posteriores a acciones aplicadas dejaban efectos sin respuesta o Working Memory desalineada. El contrato de bloques elimina la necesidad de inferir identidad/precio/moneda desde texto libre, mientras la invariante de literales y la guarda común mantienen las garantías de seguridad sin bloquear vocabulario legítimo. La reformulación única con flag durable evita bucles costosos entre reintentos y permite fallback seguro cuando ya existen efectos aplicados.

## Alternativas descartadas

- **Ampliar indefinidamente las regex de atribución de precios:** mantiene el problema de falsos positivos/negativos y el coste no lineal; rechazada como estrategia principal.
- **Prohibir dígitos o palabras críticas en `prose`:** reduce naturalidad, genera falsos positivos y requiere listas crecientes; rechazada.
- **Placeholders de precio independientes:** reintroducen atribución semántica; rechazados en Fase 1.
- **Validación semántica LLM síncrona en el camino normal:** añade llamada, latencia y coste no determinista; solo se evaluará en shadow/Evals o decisión posterior.
- **Mover las acciones comerciales después de validar la respuesta:** reescritura mayor del Control Plane; se difiere y se mitiga con estado congelado, reformulación sin tools y fallback seguro.

## Consecuencias y obligaciones

- La migración `20261222000001_a09_response_reformulation.sql` requiere autorización y aplicación coordinada en staging/producción antes de desplegar el nuevo motor; en esta fase solo se aplicó en local.
- El prompt protegido sube a `a09.v19`; los lotes pagados existentes con `a09.v18` quedan consumidos y no deben reutilizarse. Cualquier validación real nueva requiere autorización específica.
- Quedan como riesgo residual documentado los precios en palabras no detectados por la invariante, la atribución errónea con el mismo importe y las contradicciones cualitativas de prosa; se medirán con Evals/shadow antes de retirar guardas heredadas.
- Las plantillas deterministas heredadas de familia/mínimo/descuento (`familyPriceQuote`, `minimumQuote`, `rejectedQuote`) no se migraron a bloques en esta fase y mantienen deuda de localización/moneda para Fases 2/3.
- La entrega `failed`/`uncertain` y la reconciliación externa de Send Gate se mantienen fuera de Fase 1 hasta Fase 2.
- La aceptación final de Fase 1 requiere revisión, validación con LLM real y Evals autorizadas, medición real de tokens/latencia y verificación de staging; no se declara aceptada por el cierre local.

## Addendum - Revisión técnica del 2026-12-23

Se revisaron dos puntos sobre `f8f48f4` sin ampliar alcance ni introducir subsistemas:

1. La invariante monetaria se evalúa directamente sobre los bloques `prose` antes de la composición; cualquier literal monetario en prosa se rechaza aunque coincida con un importe renderizado por `quote`. Se elimina así la comparación de literales del texto final contra `monetaryValues`. No se añadieron heurísticas para precios escritos completamente en palabras.
2. Los fallbacks de servidor se validan con las invariantes comunes sin exigir cobertura de precio/duración (`guardServerFallback`). Si hay acciones aplicadas, el fallback seguro compone confirmaciones locales y, si el específico falla una invariante, recurre al genérico de la misma acción. Si no hay acciones y un error recuperable agota su reformulación, se compone y guarda el límite seguro localizado reutilizando `composeActionFallback`; las violaciones no recuperables de seguridad sin acciones siguen fallando cerradas. Con ello no quedan turnos sin respuesta por cobertura de precio en el fallback ni por error recuperable agotado sin acciones.

El riesgo residual se limita a precios escritos completamente en palabras y contradicciones cualitativas sin literal monetario, además de las guardas de disponibilidad/descuento/confirmación pendientes de Fases 2/3. Evidencia y resultados en el informe de Fase 1 (sección 7). Cambios locales de esta revisión sin commit al cierre.
