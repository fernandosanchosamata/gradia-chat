# BL-A09 - Fase 1: bloques comerciales, compositor localizado, recuperación durable y shadow

**Estado:** Implementado en local; **Pendiente de validación** (revisión, LLM real y Evals/staging).  
**Fecha:** 2026-12-22  
**Base Git:** `main` en `a7f39d0`; cambios de esta fase **sin commit**.  
**Alcance:** refactor aprobado de Fase 1 del motor conversacional. No se implementó Fase 2, no se desplegó, no se migraron staging/producción y no se ejecutaron pasadas pagadas.

## 1. Resumen ejecutivo

Se implementó el contrato comercial de bloques ordenados `prose`/`quote`, el validador determinista de alias y ofertas permitidas, el Response Composer localizado con recursos versionados (`a09.locale.v1`) e `Intl.NumberFormat`, la invariante bloqueante de literales monetarios no renderizados, la recuperación con una única reformulación durable por turno, el fallback seguro compuesto desde el estado comercial aplicado y la reconciliación idempotente de Working Memory. La guarda heredada de atribución de precios se conserva en modo shadow únicamente en rutas migradas y registra discrepancias sin bloquear; disponibilidad, descuentos, confirmaciones, términos protegidos y exposición interna siguen siendo bloqueantes.

La migración local mínima `20261222000001_a09_response_reformulation.sql` fue autorizada y aplicada solo en PostgreSQL local. La suite determinista queda verde y las mediciones locales confirman que el camino normal mantiene 1 ejecución/1 llamada comercial (1 semántica + 1 comercial) y que la reformulación solo añade una llamada adicional en errores recuperables.

## 2. Cambios implementados

### 2.1 Contrato, validación y composición

| Módulo | Responsabilidad |
|---|---|
| `apps/backend/src/modules/conversation-engine/commercial-blocks.ts` | Schema estricto `{ blocks: prose | quote }`, sin `reply` libre, `claims` independientes ni placeholders/campos de precio libres. Validación determinista de alias, ofertas autorizadas para el turno, omisión de la oferta solicitada y permiso de precios. |
| `apps/backend/src/modules/conversation-engine/commercial-locale.ts` | Locale BCP-47 con recursos versionados `a09.locale.v1` (`es`/`en` inicialmente) e `Intl.NumberFormat` (`PEN`, `USD`, `EUR`, etc.). Sin supuestos de idioma/moneda en el dominio. |
| `apps/backend/src/modules/conversation-engine/response-composer.ts` | Compone identidad pública, precio y moneda desde el catálogo; genera texto localizado y metadata (`facts`, `monetaryValues`, `communicatedOfferRefs`). También compone fallbacks seguros de acción. |
| `apps/backend/src/modules/conversation-engine/commercial-guard.ts` | Invariante bloqueante de literales monetarios no renderizados (símbolos, códigos ISO y palabras de moneda acotadas), defensa en profundidad de importes permitidos y cobertura de precio solicitado. Llama a las guardas heredadas sin atribución de precio para mantener bloqueantes disponibilidad, descuentos, confirmaciones, duración y exposición interna. |

Contrato mínimo usado:

```ts
type CommercialResponse = {
  blocks: Array<
    | { type: 'prose'; text: string }
    | { type: 'quote'; offers: string[] }
  >;
};
```

- `quote` referencia únicamente alias locales (`offer-N`) de ofertas del turno; el servidor resuelve oferta, precio y moneda desde el catálogo/servicios autorizados.
- `prose` no prohíbe palabras ni dígitos en general; no se añadieron listas crecientes de palabras del negocio.
- La metadata de ofertas comunicadas nace de los bloques `quote` (deduplicada y ordenada). `deriveCommunicatedOfferRefs` ya no se usa en el camino nuevo; solo queda su prueba unitaria histórica.

### 2.2 Orquestación del motor (`engine.ts`)

- El agente comercial usa `Agent.generate` de Mastra con `structuredOutput` estricto (`errorStrategy: 'strict'`, `jsonPromptInjection: 'inline'`), tools y memoria readOnly existentes. No se introdujeron `Processor`, `RequestContext`, frameworks ni motores propios.
- Las acciones de selección/preferencia se conservan antes de generar. La reclamación de reformulación se hace bajo fence/lease válidos y revalidación de turno.
- Clasificación aplicada:
  - **Recuperables (`recoverable_output`)**: schema inválido, alias inexistente, oferta no permitida para el contexto, precio omitido o literal monetario no renderizado en prosa. Consumen como máximo una reformulación.
  - **No recuperables de seguridad**: precio no permitido, descuento no autorizado, disponibilidad no respaldada, confirmación de acción no aplicada, fuga interna/ID; no se reformulan y fallan cerradas o usan fallback seguro de dominio si hay acciones aplicadas.
  - **Transitorios**: proveedor, catálogo/conocimiento o persistencia retryable; el turno conserva `retryable: true`.
- La reformulación usa un segundo agente sin tools (`activeTools: []`, `toolChoice: 'none'`, `maxSteps: 1`) con feedback estructurado; no repite selección/preferencia ni tools con efectos secundarios.
- El fallback seguro usa datos de `commercial_state` y del turno (oferta seleccionada verificada contra estado y preferencia aplicada), sin reutilizar texto del modelo inválido.
- Se añadió `reconcileWorkingMemory` idempotente y se aplica bajo fence: alinea `currentItemRef` y preferencias aplicadas desde estado/acciones, sin marcar ofertas como comunicadas antes de `accepted`.
- La guarda heredada de atribución de precios se ejecuta en shadow solo en rutas migradas (precio cotizado o intención de precio) y registra `guard.shadow_price_discrepancy` / `guard.shadow_price_agreement` sin bloquear.
- Se registran métricas `semantic.generation` y `commercial.generation` con modo (`initial`/`reformulation`), resultado, `agentExecutions`, `modelSteps`, tokens de entrada/salida y duración, distinguiendo ejecuciones de agente de llamadas/pasos de modelo.

### 2.3 Persistencia y migración local

Migración creada y **aplicada solo en local** con `npm.cmd run migrate:local`:

```text
Aplicada: 20261222000001_a09_response_reformulation.sql
Rol gradia_runtime actualizado para el entorno local
Migraciones aplicadas: 1
```

```sql
alter table app.turns
  add column response_reformulation_used boolean not null default false;

grant update (response_reformulation_used) on app.turns to gradia_runtime;
```

`claimResponseReformulationRepository` marca el flag atómicamente con `tenant_id`, `id`, `fence`, `status = 'running'` y `response_reformulation_used = false`. Un fallo de persistencia durante la reclamación devuelve fallo retryable (`response_persistence_failed`) sin reformular ni duplicar efectos. La reclamación se conserva entre reintentos/reinicios del mismo turno lógico.

### 2.4 Prompt y modelos deterministas

- La versión protegida se actualizó a `a09.v19` (`assistant-instructions.ts`) para instruir el contrato de bloques y el feedback de recuperación. Las pruebas de guardas de versión de lotes pagados se adaptaron a la nueva versión; no se modificaron datasets, rúbricas ni criterios de evaluación (`check08`/`check09` intactos).
- `deterministic-models.ts` emite bloques `prose`/`quote`; el texto libre antiguo del modelo determinista fue retirado.
- Los mocks de integración que representaban respuestas de precio se adaptaron a bloques; las expectativas de formato monetario se actualizaron al formato localizado (`es`: `85 PEN`; `en`: `PEN 85`, `$49`, `€490`). Los casos negativos siguen bloqueantes y fallan con códigos `guard_*`.

## 3. Cobertura determinista y riesgos residuales

### 3.1 Cubierto por invariantes deterministas bloqueantes

- Schema estricto de bloques: rechazo de campos libres, `reply`, `claims`, placeholders y `amount` dentro de `quote`.
- Alias inexistente o fuera del turno; oferta existente pero no autorizada para el contexto (por ejemplo, cotizar otra oferta cuando se pidió una concreta); omisión de la oferta solicitada.
- Precio no permitido por política; precio compuesto que no coincide con catálogo/contexto autorizado.
- Literales monetarios en prosa no renderizados por el compositor (símbolos, códigos ISO como `USD`/`EUR`/`PEN`, `S/`/`S/.` y palabras de moneda acotadas como `soles`/`dólares`/`euros`).
- Contradicción prosa/bloques cuando el importe en prosa difiere del compuesto.
- Disponibilidad, descuentos, confirmaciones de acciones no aplicadas, términos protegidos, IDs internos, duración y límites de longitud siguen bloqueando mediante la guarda común/heredada.
- Shadow: discrepancias de atribución de precio registradas sin bloquear respuestas ya validadas por el contrato, solo en rutas migradas.

### 3.2 Riesgo semántico residual (documentado y probado como fuera de la invariante)

- **Precios en palabras** sin dígito/símbolo/código (p. ej. «cuesta cuarenta y nueve soles»): cuando se solicita precio directo, la omisión de `quote` bloquea; fuera de una consulta de precio, la prosa espontánea no se detecta determinísticamente. No se añadieron heurísticas lingüísticas.
- **Atribución errónea con el mismo importe**: dos ofertas con igual precio y una prosa que lo atribuye a la oferta equivocada no se distinguen solo por tokens monetarios; se cubre mediante contrato, prompt, pruebas/Evals y validación semántica selectiva futura (shadow/Evals, no camino normal).
- **Contradicciones cualitativas** en prosa sin literal monetario (condiciones, inclusiones, disponibilidad matizada) quedan bajo riesgo residual y guards heredadas para disponibilidad/descuentos/confirmaciones hasta Fase 2/3.
- Los límites de lo anterior quedan fijados en `commercial-blocks-fase1.test.ts` y este informe; no se finge cobertura determinista.

## 4. Validación local ejecutada

Entorno: Windows, Node `v24.22.1`, PostgreSQL local, `@mastra/core@1.89.0`, modelos simulados, sin red ni pagos.

| Comando | Resultado |
|---|---|
| `npm.cmd test` | **23 archivos, 211 pruebas aprobadas** (198 base + 13 nuevas de Fase 1) |
| `npm.cmd run test:integration` | **163 aprobadas y 1 omitida** (158 base + 5 nuevas; la omitida es la ya existente por diseño) |
| `npm.cmd run typecheck` | Backend y frontend correctos |
| `npm.cmd run build` | Backend y frontend correctos |
| `npm.cmd run migrate:local` | Aplicada solo migración local `20261222000001`; 1 migración |
| `node --import tsx scripts/check/a09-fase-1-metrics.ts` | Medición local reproducible sin red/pagos |

Las pruebas nuevas incluyen: validador/compositor/locale, pruebas negativas (alias incorrecto, omisión, importe no autorizado, contradicción con importe distinto, precio en palabras residual, mismo importe residual), bloqueo de disponibilidad/descuento/confirmación/fuga interna, reconciliación de WM idempotente, reformulación única durable tras reinicio/reintento, reformulación sin tools ni duplicación de selección, fallo de persistencia de reclamación, shadow de precio y métricas de generación.

### 4.1 Medición local de llamadas, pasos, tokens y latencia

Script reproducible: [`scripts/check/a09-fase-1-metrics.ts`](../../scripts/check/a09-fase-1-metrics.ts). Modelo simulado `MastraLanguageModelV2Mock`, 15 iteraciones tras calentamiento; tokens simulados `120/40/160` por paso. La latencia es local del doble de Mastra y no representa latencia de proveedor.

| Escenario | Ejecuciones de agente | Llamadas al modelo | Pasos de modelo | Tokens simulados (in/out) | caracteres de prompt | latencia local p50 / p95 |
|---|---:|---:|---:|---:|---:|---:|
| Base: 1 agente comercial con texto libre | 1 | 1 | 1 | 120 / 40 | 209 | 13,36 / 24,20 ms |
| Fase 1: 1 agente comercial con bloques estrictos | 1 | 1 | 1 | 120 / 40 | 1101 | 14,54 / 25,90 ms |
| Fase 1: error recuperable con una reformulación | 2 | 2 | 2 | 240 / 80 | 1132 | 24,54 / 40,99 ms |

El camino normal no aumenta llamadas ni pasos del agente; el schema inline incrementa los caracteres del prompt (proxy del coste del contrato). La reformulación añade exactamente una ejecución/llamada/paso. Los tokens reales del proveedor y su coste requieren una pasada autorizada con modelos reales.

## 5. Límites, deuda y pendientes

- **Sin proveedor real:** no se validó calidad, latencia ni tokens reales con `structuredOutput` + bloques + recuperación; Evals pagadas pendientes de autorización. Los lotes R3/R4/R5 usan `a09.v18` y quedaron consumidos; no deben reutilizarse con `a09.v19`.
- **Solo local:** migración y pruebas se ejecutaron en PostgreSQL local; no staging/producción, no despliegue, no cambio de workers ni frontend.
- **Plantillas deterministas heredadas:** `familyPriceQuote`, `minimumQuote`/`rejectedQuote` y la respuesta determinista de rechazo conservan formato antiguo (`S/`) fuera del contrato de bloques; su migración corresponde a Fases 2/3 (descuentos/disponibilidad/confirmaciones) y queda registrada como deuda Configuration First.
- **Shadow local:** las discrepancias se registran en logger; falta agregación/dashboard y decisión de retirada de la guarda heredada cuando exista cobertura equivalente medida con Evals.
- **Entrega y reconciliación externa:** fallos `failed`/`uncertain` de Send Gate y reconciliación de entrega quedan para Fase 2; aquí solo se mantiene la proyección `accepted` y la reconciliación de WM bajo fence.
- **Criterios de evaluación:** no se modificaron datasets ni chequeos; las pruebas locales existentes se adaptaron al nuevo contrato de bloques y al formato localizado.

## 6. Siguiente acción

1. Revisar los cambios locales y este informe; solicitar autorización específica para una validación pagada nueva con `a09.v19` y el contrato de bloques (lote/registro/bloqueo propios, sin reutilizar R3/R4/R5).
2. Tras revisión y validación, coordinar migración y despliegue de staging (pendiente de autorización; no ejecutado).
3. Mantener Fase 2 (disponibilidad, confirmaciones, entrega) separada y no iniciar sin autorización.
