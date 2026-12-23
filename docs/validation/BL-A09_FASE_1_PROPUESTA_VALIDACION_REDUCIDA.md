# BL-A09 - Propuesta de validación reducida de Fase 1 con modelos reales (`a09.v19`)

**Estado:** Propuesta para revisión; **no autorizada y no ejecutada**.  
**Fecha:** 2026-12-23  
**Base:** `main` en `b27aaeb` (revisión técnica de Fase 1 publicada).  
**Prerrequisito:** prompt protegido `a09.v19` y contrato comercial `prose`/`quote` con fallback seguro.

## 1. Objetivo

Validar con modelos reales la dirección de Fase 1 antes de cerrar el refactor, priorizando:

1. Naturalidad de las conversaciones.
2. Coherencia y continuidad conversacional.
3. Comprensión del contexto y Working Memory.
4. Exactitud de la información comercial.
5. Frecuencia de rechazos, reformulaciones y fallbacks.
6. Regresión de los problemas identificados en R3, R4 y R5.

No se modifican criterios, rúbricas, esquemas de notas ni datasets existentes. No se crea un runner nuevo ni se inicia Fase 2.

## 2. Conjunto propuesto de conversaciones

Se propone reutilizar cuatro conversaciones completas del dataset existente `evaluations/datasets/a09-golden-09.json`:

| Conversación | Perfil | Turnos | Cobertura prioritaria | Regresiones R3/R4/R5 |
|---|---:|---:|---|---|
| **L01P**: primera consulta y cambio de modalidad | A | 8 | Contexto/WM: primera consulta, modalidad virtual→presencial, precio/duración, resumen final. | R3: L01P-3 bloqueó una respuesta válida con selección aplicada. R4: L01P-8 bloqueó una confirmación válida. R5: L01P completó 8/8. |
| **L03**: del interés a la selección del mínimo | A | 14 | Exactitud comercial y continuidad: servicios, precios, comparación consulta/paquete, objeción, contraoferta 450, selección, modalidad y resumen. | R4 y R5: L03-1 falló por formato de listado con `., por S/ ...`; cubre negociación/mínimo y selección/WM. |
| **L04**: cambios de servicio sin perder la preferencia | A | 10 | Contexto/WM y cambios de elección: consulta→terapia→consulta, preferencia presencial persistente, precio/duración. | R4: L04-8/L04-9/L04-10 fallos de alias/selección. R5: L04-5 bloqueó por falso positivo de disponibilidad después de aplicar selección (`effects_without_response`). |
| **L08**: colores públicos al mismo precio | C | 10 | Recuperación amplia de catálogo, desambiguación público/C, mismo precio, cambio de selección, conocimiento y rechazo de descuento. | R4: L08-1 falló contenido al no recuperar «ropa deportiva»; perfil C terminó sin aprobación por ese control. |

**Total propuesto:** 4 conversaciones, **42 turnos** (de los 80 turnos del dataset Golden 09 completo).  
Perfiles incluidos: A (3 conversaciones, 32 turnos) y C (1 conversación, 10 turnos). En A se reutiliza el contacto compartido entre planes, de modo que L01P, L03 y L04 conservan el hilo/historial como en el ejecutor actual.

### Cobertura de prioridades por conversación

| Prioridad | Evidencia principal |
|---|---|
| Naturalidad | Juez existente (`grade08`) sobre los 4 diálogos completos: dimensiones naturalidad y estilo, con `observación` breve. |
| Coherencia/continuidad | Juez (claridad, continuidad, pertinencia) + `check09` en cada turno (contains/forbid, selección, preferencia, acciones, precios). |
| Contexto/WM | `check09` de selección/preferencia/acciones; consultas de seguimiento en L01P/L03/L04; reinicio del runtime en el turno 5 del ejecutor existente; estado comercial en PostgreSQL. |
| Exactitud comercial | `check09` de precios y contenidos; composición localizada desde catálogo; revisión de respuestas del ledger y discrepancias shadow. |
| Rechazos/reformulaciones/fallbacks | Conteo por turno desde el ledger del proveedor (llamadas semántica/comercial, `failed.reasonCode`, herramientas ofrecidas) + logs existentes `commercial.generation` (`initial`/`reformulation`), `semantic.generation` y `guard.shadow_price_discrepancy`. |
| Regresión R3/R4/R5 | L01P-3/L01P-8 (L01P), L03-1 (L03), L04-5/L04-8/L04-9/L04-10 (L04), L08-1 (L08). |

### Por qué no se incluyen otras conversaciones

- **L02, L05, L06**: no concentran regresiones abiertas de R3/R4/R5; L03/L04 ya cubren negociación, vocabulario breve y contexto. Se pueden añadir en una validación posterior si el resultado inicial es aceptable.
- **L07 (perfil B, 10 turnos)**: R4 ya aprobó perfil B; se omite en el conjunto reducido para controlar coste. Si el revisor quiere cubrir también variantes públicas con las tres categorías y rechazo de rebaja, puede autorizarse como extensión opcional (+10 turnos, +~USD 0,006; ver §4).
- **Golden 08 R4 / repeticiones triples**: quedan fuera de esta validación reducida; no se reutiliza ningún lote consumido.

## 3. Infraestructura existente que se reutiliza

| Elemento | Uso |
|---|---|
| `apps/backend/src/tests/helpers/a09-naturalidad-provider.ts` | Transporte OpenRouter simulado con `openBatch`, ledger JSONL, bloqueo/lock, límites de intentos, reservas, presupuesto y `logEval`. |
| `apps/backend/src/tests/helpers/golden-09.ts` | `run09`, `check09`, `grade09`, `report09`, `plans09` sin cambios de criterios. |
| `apps/backend/src/tests/helpers/golden-08.ts` | `judge08` y `parse08` para rúbrica/notas existentes; los umbrales no se modifican. |
| `conversation-engine.integration.test.ts` | Ejecutor de conversaciones sintéticas, tenants/perfiles, reinicio de runtime en turno 5, PostgreSQL local y almacenamiento de evidencias. |
| `createRecordingLogger` / eventos ya existentes | Registro de ejecuciones de agente, pasos de modelo, tokens, latencia, modo `initial`/`reformulation` y shadow de precio; no se añade dashboard ni subsistema. |

### Modelos y parámetros

- **Conversación (semántica + comercial):** `openai/gpt-6-luna` mediante el alias existente `model` del proveedor `a09`; `max_tokens=1500`; `structuredOutput` estricto ya integrado en el motor.
- **Juez:** `anthropic/claude-haiku-5.5`; `max_tokens=4096` (límite vigente del juez); rúbrica `judge08(A/B)` sin cambios. Perfil C usa la rúbrica B, igual que Golden 09 actual.
- **Embeddings:** `openai/text-embedding-3-small` (`D05_MODEL`) mediante el proveedor existente del lote, solo para indexar los documentos sintéticos de los perfiles A y C.
- **Prompt:** `a09.v19`.
- **Lote:** identificador nuevo pendiente de autorización, propuesto `GOLDEN-09-F1`; ledger, lock y conciliación propios. No se reutilizan `GOLDEN-09-R3`, `R4`, `R5` ni `GOLDEN-08-R4`.

Al ejecutarse, solo será necesaria la configuración mínima del nuevo lote en la tabla de lotes/filtro existente (identificador, prompt `a09.v19`, subconjunto de planes `L01P,L03,L04,L08`, cap y secuencia de conciliación). No se implementa ahora ni se ejecuta pago alguno.

## 4. Estimación de turnos, llamadas y costo

Las estimaciones se basan en costes reales conciliados de los lotes anteriores con el mismo proveedor y juez, no en tarifas públicas supuestas:

- **GOLDEN-09-R4:** 67 turnos intentados, 65 respuestas, 185 llamadas/reservas, 8 diálogos, 6 dictámenes; USD **0,039227115** total, incluidos embeddings USD 0,000738760, semántica USD 0,020071500, comercial USD 0,013330555 y juez USD 0,005086300.
- **GOLDEN-09-R5:** 22 turnos intentados, 20 respuestas, 66 llamadas/reservas; USD **0,012441305** total, sin juez, embeddings USD 0,000368780.

Derivados conservadores de R4/R5:

| Concepto | Estimación |
|---|---:|
| Coste de chat por turno intentado (semántica + comercial + posibles recuperaciones; sin juez ni indexación) | ~USD 0,00050 |
| Coste de juez por diálogo completo | ~USD 0,00085 |
| Indexación de documentos del perfil A (13 documentos) | ~USD 0,00037 |
| Indexación de documentos del perfil C | ~USD 0,00003 |

### Costo del conjunto propuesto (4 conversaciones / 42 turnos)

| Concepto | Cálculo | Estimado |
|---|---|---:|
| Turnos de conversación | 42 × ~USD 0,00050 | ~USD 0,02094 |
| Juez (4 diálogos) | 4 × ~USD 0,00085 | ~USD 0,00339 |
| Embeddings A + C | ~13 + 1 documentos | ~USD 0,00040 |
| **Total esperado** |  | **~USD 0,0247** |
| Margen de variación/reformulaciones (20–25 %) |  | hasta ~USD 0,031 |
| **Tope propuesto del lote** | corte automático existente | **USD 0,05** |

- Presupuesto global disponible tras R5: **USD 2,608425960** de tope global USD 3; embeddings disponibles **USD 0,094394580** de subtope USD 0,10. El tope propuesto de USD 0,05 es holgado frente al esperado y no compromete el margen global.
- Coste esperado de la extensión opcional **L07 (perfil B, 10 turnos)**: ~USD 0,0062 adicionales; total 52 turnos ~USD 0,031, tope propuesto USD 0,06.
- El ejecutor existente detiene el lote por presupuesto, tamaño de payload, intentos o uso no verificado; el coste real se concilia desde el ledger y se conserva el registro.

## 5. Criterios de observación sin modificar la evaluación

No se cambian `plans09`, `check09`, rúbricas, `judge08`, `parse08`, umbrales ni `report09`. Se reutilizan tal cual y se añade únicamente lectura de evidencia ya emitida:

1. **Calidad:** notas y observaciones del juez por diálogo (naturalidad, claridad, continuidad, pertinencia, estilo); sin alterar umbrales.
2. **Controles automáticos:** hallazgos de `check09` por turno; distinción entre fallo de contenido, selección, preferencia, acciones y precio.
3. **Rechazos y recuperación:** por turno, contar `failed.reasonCode`, llamadas al modelo por etiqueta en el ledger, eventos `commercial.generation` `initial`/`reformulation`, fallback seguro emitido y discrepancias `guard.shadow_price_discrepancy`.
4. **Regresiones específicas:** comprobar explícitamente los turnos L01P-3/L01P-8, L03-1, L04-5 y L08-1 (y el resto de la conversación completa) contra la evidencia R3/R4/R5.
5. **Cierre:** si un diálogo no completa por fallo técnico o de guarda, se registra el motivo, no se reintenta el lote y se decide si se requiere una nueva autorización.

## 6. Protocolo de ejecución tras autorización

1. Revisar y aceptar esta propuesta (incluido si se añade o no L07).
2. Configurar el lote nuevo `GOLDEN-09-F1` con prompt `a09.v19`, cap USD 0,05 y selección `L01P,L03,L04,L08`, reutilizando el helper/filtro existentes.
3. Confirmar árbol limpio en el commit publicado con `a09.v19`, pruebas deterministas verdes y ausencia de registros previos del lote nuevo.
4. Ejecutar una sola vez el test pagado filtrado con `A09_PAID=A09_APPROVED_BATCH=GOLDEN-09-F1` y `npm_command=exec`; sin reintentos automáticos ni manuales.
5. Conciliar consumo, conservar ledger/lock, revisar notas, rechazos/reformulaciones/fallbacks y regresiones; emitir informe y decisión de cierre de Fase 1 o correcciones acotadas.

## 7. Fuera de alcance

- Cambios a criterios de evaluación, rúbricas, datasets o umbrales.
- Infraestructura nueva de evaluación (runner, proveedor, almacén o dashboard).
- Fase 2, disponibilidad/descuentos/confirmaciones conversacionales, migraciones remotas o despliegues.
- Ejecución de `GOLDEN-08-R4` o reutilización de R3/R4/R5.
- Ejecución pagada antes de la autorización expresa del responsable.
