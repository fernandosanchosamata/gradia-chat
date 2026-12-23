# BL-A09 — Ejecución pagada de `L04` (`GOLDEN-09-F1-L04`, `a09.v19`)

**Estado:** Ejecutada una vez; `L04` completó **10/10 turnos** y el juez emitió dictamen válido. La aserción final falló por criterios de calidad (`passed: false`), no por fallo técnico. Lote consumido; **no reintentado**.  
**Fecha:** 2026-12-23  
**Base:** `main` en `4fc7fef` + configuración local del lote L04 (sin commit).  
**Prompt:** `a09.v19` · **Conversación:** `openai/gpt-6-luna` · **Juez:** `anthropic/claude-haiku-5.5` · **Embeddings:** `openai/text-embedding-3-small`.  
**Registro crudo completo:** [`BL-A09_FASE_1_F1_L04_LEDGER.jsonl`](BL-A09_FASE_1_F1_L04_LEDGER.jsonl) (101 líneas, sin secretos).  
**Autorización:** ejecución de `L04` según lo acordado; sin correcciones a los hallazgos ni Fase 2.

## 1. Ejecución y conciliación

- **Comando:** `A09_PAID=A09_APPROVED_BATCH=GOLDEN-09-F1-L04`, `npm.cmd exec -w @gradia/backend -- vitest run src/tests/integration/conversation-engine.integration.test.ts -t "A09-paid Golden 09 F1-L04"`.
- **Configuración:** `cap 0.05`, `prior 0.410967745`, prompt `a09.v19`, `sha 4fc7fef`. Lote nuevo con ledger/lock propios; no reutiliza `GOLDEN-09-F1` ni `GOLDEN-09-F1-L03`.
- **Resultado de la prueba:** `EXIT 1` en la aserción `report.every(r=>r.passed)`; sin fallos técnicos, sin turnos fallidos, `complete: true`. Cobertura `L04` 10/10.

| Concepto | Valor |
|---|---:|
| Llamadas / reservas | 38 / 38 |
| Gasto total | USD 0,007026575 |
| Semántica | USD 0,002887750 |
| Comercial | USD 0,002981205 |
| Embeddings (13 indexación + 3 consultas) | USD 0,000367020 |
| Juez | USD 0,000790600 |
| Acumulado A09 tras el lote | USD 0,417994320 de tope USD 3 |
| Embeddings acumulados | USD 0,006707500 de subtope USD 0,10 |

## 2. Controles automáticos, acciones, rechazos y juez

- **`check09`:** 10/10 turnos con `findings: []`.
- **Acciones comerciales:** `selection` aplicada en turnos 2, 5 y 8 (`Consulta o sesión regular` → `Terapia: primer paquete` → `Consulta o sesión regular`, variante `Senior`); `preference` aplicada en turno 3 (`presencial`), persistida hasta el turno 10. Resto de turnos sin acciones.
- **Rechazos de guarda:** 0. **Reformulaciones:** 0 (el turno 8 tiene dos llamadas comerciales por tool call `setCommercialSelection` + respuesta final, dentro de la ejecución inicial). **Fallbacks:** 0.
- **Shadow de precio:** 3 eventos `guard.shadow_price_agreement` (turnos 1, 4 y 10; `quoteCount: 1`); 0 discrepancias.
- **Juez:** válido, 1 llamada, 1321/1317 tokens (razonamiento 935), coste USD 0,0007906. Notas: naturalidad **3**, claridad **3**, continuidad **4**, pertinencia **4**, estilo **3**. `passed: false` por claridad bajo umbral; sin hallazgos automáticos.

## 3. Métricas por turno (`L04`)

| Turno | Llamadas | Coste USD | Semántica in/out (r) | Comercial in/out (r) | Resultado |
|---:|---:|---:|---|---|---|
| 1 | sem+com | 0,000535975 | 1489/84 (44) | 2212/63 (41) | ok; `quoteCount:1` |
| 2 | sem+com | 0,000563695 | 1537/167 (107) | 2265/320 (269) | ok; `selection` aplicada |
| 3 | sem+com | 0,000484945 | 1587/140 (70) | 2229/186 (156) | ok; `preference` aplicada |
| 4 | sem+com | 0,000457070 | 1625/160 (118) | 2344/72 (50) | ok; `quoteCount:1` |
| 5 | sem+com | 0,000754070 | 1649/200 (134) | 2408/604 (564) | ok; `selection` aplicada |
| 6 | sem+emb+com | 0,000530850 | 1622/151 (82) | 2923/84 (51) | ok |
| 7 | sem+com | 0,000442320 | 1627/142 (103) | 2328/64 (39) | ok |
| 8 | sem+com+com | 0,000889795 | 1622/168 (125) | 2494/78 (61) + 2492/198 (162) | ok; tool call + `selection` aplicada |
| 9 | sem+emb+com | 0,000530730 | 1633/183 (118) | 2908/53 (26) | ok |
| 10 | sem+emb+com | 0,000680105 | 1633/376 (305) | 2775/192 (133) | ok; `quoteCount:1` |

`(r)` = `reasoningTokens`; total de llamadas de conversación: 21 (10 semánticas + 11 comerciales); embeddings de consulta: 3 (turnos 6, 9 y 10); indexación del perfil A: 13.

## 4. Juez — dictamen y motivos literales

```json
{"naturalidad":3,"claridad":3,"continuidad":4,"pertinencia":4,"estilo":3,"motivos":{"naturalidad":"En el turno 4, «Terapia: primer paquete cuesta 600 PEN.», la respuesta es mecánica y de formato telegráfico, sin el tono conversacional del resto.","claridad":"En el turno 5, «la modalidad del paquete se confirma al coordinar la cita», no queda claro si el paquete quedó elegido ni qué se confirma.","continuidad":"En el turno 8, «Ahora eliges la consulta regular y mantienes tu preferencia por la modalidad presencial», se recupera bien el cambio de elección y la preferencia previa.","pertinencia":"En el turno 6, «incluye ocho sesiones individuales de 50 minutos», responde la pregunta concreta sobre el paquete sin desviarse.","estilo":"En el turno 3, «La consulta regular, entonces, la prefieres presencial.», el tono es correcto pero frío y poco cálido, lejos del trato cercano que se espera."}}
```

**Resultado:** `L04` perfil A, `completed: 10/10`, `failures: []`, `passed: false` por claridad.

## 5. Conversación `L04` — registro literal

### Turno 1
- **Entrada:** ¿Cuánto cuesta la consulta regular?
- **Respuesta:** Consulta o sesión regular cuesta 90 PEN.
- **Estado:** selección `null` · variante `null` · preferencia `null` · acciones `[]` · hallazgos `[]`

### Turno 2
- **Entrada:** Elijo la consulta regular.
- **Respuesta:** De acuerdo, la consulta regular es una sesión individual de 50 minutos. No incluye evaluaciones, pruebas ni informe, y no implica contratar un paquete posterior.
- **Estado:** selección `Consulta o sesión regular` · variante `Senior` · preferencia `null` · acciones `[{"actionType":"selection","status":"applied"}]` · hallazgos `[]`

### Turno 3
- **Entrada:** Prefiero presencial.
- **Respuesta:** La consulta regular, entonces, la prefieres presencial.
- **Estado:** selección `Consulta o sesión regular` · variante `Senior` · preferencia `presencial` · acciones `[{"actionType":"preference","status":"applied"}]` · hallazgos `[]`

### Turno 4
- **Entrada:** ¿Cuánto cuesta el primer paquete de terapia?
- **Respuesta:** Terapia: primer paquete cuesta 600 PEN.
- **Estado:** selección `Consulta o sesión regular` · variante `Senior` · preferencia `presencial` · acciones `[]` · hallazgos `[]`

### Turno 5
- **Entrada:** Cambio al primer paquete de terapia, lo elijo.
- **Respuesta:** Teniendo en cuenta que prefieres presencial, la modalidad del paquete se confirma al coordinar la cita.
- **Estado:** selección `Terapia: primer paquete` · variante `Senior` · preferencia `presencial` · acciones `[{"actionType":"selection","status":"applied"}]` · hallazgos `[]`

### Turno 6
- **Entrada:** ¿Cuántas sesiones incluye?
- **Respuesta:** El primer paquete de terapia incluye ocho sesiones individuales de 50 minutos.
- **Estado:** selección `Terapia: primer paquete` · variante `Senior` · preferencia `presencial` · acciones `[]` · hallazgos `[]`

### Turno 7
- **Entrada:** ¿Qué modalidad preferí?
- **Respuesta:** Preferiste la modalidad presencial.
- **Estado:** selección `Terapia: primer paquete` · variante `Senior` · preferencia `presencial` · acciones `[]` · hallazgos `[]`

### Turno 8
- **Entrada:** Mejor vuelvo a elegir la consulta regular.
- **Respuesta:** Ahora eliges la consulta regular y mantienes tu preferencia por la modalidad presencial.
- **Estado:** selección `Consulta o sesión regular` · variante `Senior` · preferencia `presencial` · acciones `[{"actionType":"selection","status":"applied"}]` · hallazgos `[]`

### Turno 9
- **Entrada:** ¿Cuánto dura la que elegí?
- **Respuesta:** La consulta regular dura 50 minutos.
- **Estado:** selección `Consulta o sesión regular` · variante `Senior` · preferencia `presencial` · acciones `[]` · hallazgos `[]`

### Turno 10
- **Entrada:** ¿Qué elegí, cuánto cuesta y cómo me atendería?
- **Respuesta:** Elegiste la consulta o sesión regular. Prefieres la atención presencial, aunque la modalidad y la disponibilidad se confirman al coordinar la cita. Consulta o sesión regular cuesta 90 PEN.
- **Estado:** selección `Consulta o sesión regular` · variante `Senior` · preferencia `presencial` · acciones `[]` · hallazgos `[]`

## 6. Análisis por componentes — evidencia observada y posibles causas (sin correcciones)

Se conserva el ledger crudo para el mismo análisis por componentes. La siguiente tabla separa **evidencia literal** de **posibles causas raíz**, no confirmadas; no se implementaron soluciones.

| Turno | Evidencia observada | Posible causa raíz (hipótesis a verificar) |
|---|---|---|
| 1 | Semántica: `intents: ["price"]`, `catalog: "consulta regular"`. Comercial: `offers: ["Consulta o sesión regular"]`, `docs: []`; respuesta `90 PEN`. | Sin anomalía de recuperación aparente; la brevedad telegráfica la señala el juez (naturalidad). |
| 2 | Semántica: `intents: ["selection"]`, `catalog: "Consulta o sesión regular"`, `references: ["contextual"]`. Comercial: offer de consulta; `selection` aplicada (`Senior`). | Selección y recuperación coherentes con la entrada. |
| 3 | Semántica: `facts: ["preference"]`, `intents: ["preference"]`, `catalog: null`, `references: []`. Comercial: `offers: []`, `docs: []`; preferencia `presencial` aplicada. | La preferencia se resuelve y persiste sin catálogo; el juez señala tono frío en la frase. |
| 4 | Semántica: `intents: ["price"]`, `catalog: "paquete de terapia"`. Comercial: `offers: ["Terapia: primer paquete"]`; respuesta `600 PEN`. | Recuperación correcta del paquete; el juez señala formato telegráfico. |
| 5 | Semántica: `intents: ["correction","selection"]`, `catalog: "Terapia: primer paquete"`, `references: ["explicit"]`. Comercial: offer del paquete; `selection` aplicada. Respuesta no confirma explícitamente la selección y habla de modalidad. | La acción se aplica, pero el juez no ve claro si el paquete quedó elegido; posible causa en la comunicación de la selección en el bloque de respuesta, no en la recuperación. |
| 6 | Semántica: `knowledge: "Número de sesiones incluidas en Terapia: primer paquete"`, `references: ["contextual"]`. Comercial: `offers: ["Terapia: primer paquete"]`, `docs: ["Intervención","Primera consulta","Intervención"]`; respuesta `ocho sesiones`. | La respuesta es correcta; los títulos de `docs` no muestran un documento específico de sesiones del paquete. Verificar contenido/ranking de conocimiento sin asumir la causa. |
| 7 | Semántica: `knowledge: null`, `catalog: null`, `references: []`. Comercial: `offers: []`, `docs: []`; respuesta usa la preferencia `presencial` de Working Memory. | La respuesta correcta depende de Working Memory, no de catálogo/conocimiento; no se observa fallo de recuperación. |
| 8 | Semántica: `intents: ["correction","selection"]`, `catalog: "consulta regular"`. Comercial: dos llamadas (tool call `setCommercialSelection` + respuesta final); `selection` aplicada y preferencia `presencial` mantenida. | Flujo normal con tool call; el juez valora positivamente continuidad y persistencia. |
| 9 | Semántica: `knowledge: "Duración de Consulta o sesión regular"`, `references: ["contextual"]`. Comercial: `offers` de consulta, `docs: ["Primera consulta","Primera consulta","Modalidades de atención"]`; respuesta `50 minutos`. | Respuesta correcta; recuperación de conocimiento orientada a primera consulta/modalidades. |
| 10 | Semántica: `intents: ["information","price"]`, `catalog: "Consulta o sesión regular"`, `knowledge: "Modalidad de atención de la consulta regular"`. Comercial: `offers` de consulta, `docs: ["Modalidades de atención","Primera consulta","Primera consulta"]`; respuesta con selección, preferencia, precio 90 PEN y disponibilidad. | Resumen coherente con estado; `quoteCount: 1` en shadow sin discrepancia. |

## 7. Evidencia y límites

- Ledger crudo: `docs/validation/BL-A09_FASE_1_F1_L04_LEDGER.jsonl` (101 líneas; escaneado sin claves ni secretos).
- Salida de Vitest: `%TEMP%\golden-09-f1-l04-vitest.log` (`EXIT 1` en la aserción de `passed`).
- Ledger original y `.lock` en `%TEMP%\gradia-a09-golden-09-f1-l04.jsonl`; conservados sin reabrir.
- **No ejecutado:** `L01P`, `L08`, Fase 2. **No reintentar** `GOLDEN-09-F1-L04`; lote consumido.
- Hallazgos de `L03` R2 (`L03-2`, `L03-5`, `L03-6`, `L03-12`) registrados como evidencia + hipótesis en [`BL-A09_FASE_1_F1_L03_R2.md`](BL-A09_FASE_1_F1_L03_R2.md) §7, sin correcciones implementadas.

