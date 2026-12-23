# BL-A09 — Ejecución pagada de `L03` (`GOLDEN-09-F1-L03`, `a09.v19`)

**Estado:** Ejecutada una vez; `L03` completó **14/14 turnos** y el juez emitió dictamen válido. La aserción final falló por criterios de calidad (`passed: false`), no por fallo técnico. Lote consumido; **no reintentado**.  
**Fecha:** 2026-12-23  
**Base:** `main` en `4fc7fef` (cambios A/B/C de truncamiento publicados).  
**Prompt:** `a09.v19` · **Conversación:** `openai/gpt-6-luna` · **Juez:** `anthropic/claude-haiku-5.5` · **Embeddings:** `openai/text-embedding-3-small`.  
**Registro crudo completo:** [`BL-A09_FASE_1_F1_L03_R2_LEDGER.jsonl`](BL-A09_FASE_1_F1_L03_R2_LEDGER.jsonl) (119 líneas, sin secretos).  
**Autorización:** ejecución pagada exclusivamente de `L03` con nuevo identificador; sin `L04` ni Fase 2.

## 1. Ejecución y conciliación

- **Comando:** `A09_PAID=A09_APPROVED_BATCH=GOLDEN-09-F1-L03`, `npm.cmd exec -w @gradia/backend -- vitest run src/tests/integration/conversation-engine.integration.test.ts -t "A09-paid Golden 09 F1-L03"`.
- **Configuración:** `cap 0.05`, `prior 0.400659945`, prompt `a09.v19`, `sha 4fc7fef`. Lote nuevo con ledger/lock propios; no reutiliza `GOLDEN-09-F1`.
- **Conciliación previa:** sidecar lateral de `GOLDEN-09-F1` (`verified: true`, 41 reservas/41 confirmadas, gasto USD 0,009085905, embeddings USD 0,000367580) creado sin modificar su ledger ni su lock.
- **Resultado de la prueba:** `EXIT 1` en la aserción `report.every(r=>r.passed)`; sin fallos técnicos, sin turnos fallidos, `complete: true`. Cobertura `L03` 14/14. `L04`: 0/10 (no iniciado).

| Concepto | Valor |
|---|---:|
| Llamadas / reservas | 43 / 43 |
| Gasto total | USD 0,010307800 |
| Semántica | USD 0,005147200 |
| Comercial | USD 0,003782020 |
| Embeddings (13 indexación + 3 consultas) | USD 0,000367480 |
| Juez | USD 0,001011100 |
| Acumulado A09 tras el lote | USD 0,410967745 de tope USD 3 |
| Embeddings acumulados | USD 0,006340480 de subtope USD 0,10 |

## 2. Controles automáticos, acciones, rechazos y juez

- **`check09`:** 13/14 turnos con `findings: []`; turno 12 con hallazgo `content` (la respuesta no incluye ninguno de los términos esperados `internet|conexión|dispositivo|cámara`).
- **Acciones comerciales:** `selection` aplicada en turno 10 (`Terapia: primer paquete`, variante `Junior`); `preference` aplicada en turnos 11 (`la modalidad virtual`) y 13 (`presencial`). Resto sin acciones.
- **Rechazos de guarda:** 0. **Reformulaciones:** 0 (`commercial.generation` solo `mode: initial` en 12 turnos). **Fallbacks:** 0.
- **Shadow de precio:** 2 eventos `guard.shadow_price_agreement` (turnos 4 y 14; `quoteCount: 1`); 0 discrepancias.
- **Juez:** válido, 1 llamada, 2191/1584 tokens (razonamiento 1026), coste USD 0,0010111. Notas: naturalidad **2**, claridad **4**, continuidad **5**, pertinencia **3**, estilo **3**. `passed: false` por naturalidad y pertinencia bajo umbral.
- **Razonamiento observado:** `reasoningTokens` se registró en todas las llamadas del proveedor. En `L03-14`, la salida semántica fue 1043 tokens (978 de razonamiento) y completó sin truncarse con el límite de 4096.

## 3. Métricas por turno (`L03`)

| Turno | Llamadas | Coste USD | Semántica in/out (r) | Comercial in/out (r) | Resultado |
|---:|---:|---:|---|---|---|
| 1 | sem+com | 0,000645100 | 1489/70 (28) | 2597/199 (93) | ok |
| 2 | sem+com | 0,000815945 | 1602/627 (540) | 2350/327 (259) | ok |
| 3 | sem+emb+com | 0,000684355 | 1683/374 (325) | 2667/217 (110) | ok |
| 4 | sem+com | 0,000506320 | 1791/174 (132) | 2500/76 (34) | ok |
| 5 | sem+com | 0,000642195 | 1743/326 (284) | 2455/219 (177) | ok |
| 6 | sem+emb+com | 0,000692340 | 1717/196 (138) | 3394/220 (157) | ok |
| 7 | sem+com | 0,000675445 | 1675/316 (272) | 2673/258 (206) | ok |
| 8 | sem | 0,000333175 | 1694/243 (201) | — | ok |
| 9 | sem | 0,000321175 | 1698/218 (161) | — | ok |
| 10 | sem+com | 0,000707570 | 1685/261 (204) | 2848/331 (283) | ok; `selection` aplicada |
| 11 | sem+com | 0,000618820 | 1678/225 (153) | 2789/206 (165) | ok; `preference` aplicada |
| 12 | sem+emb+com | 0,000635825 | 1678/164 (91) | 3414/144 (86) | ok; hallazgo `content` |
| 13 | sem+com | 0,000622820 | 1677/191 (118) | 2890/223 (195) | ok; `preference` aplicada |
| 14 | sem+com | 0,001029195 | 1664/1043 (978) | 3022/154 (96) | ok |

`(r)` = `reasoningTokens`; total de llamadas de conversación: 26 (14 semánticas + 12 comerciales); embeddings de consulta: 3; indexación del perfil A: 13.

## 4. Juez — dictamen y motivos literales

```json
{"naturalidad":2,"claridad":4,"continuidad":5,"pertinencia":3,"estilo":3,"motivos":{"naturalidad":"En el turno 'Consulta o sesión regular cuesta 90 PEN.' la frase repite el nombre del servicio y suena mecánica, y en el turno 'Es el precio más bajo que podemos ofrecerte.' la misma fórmula se repite palabra por palabra en dos respuestas seguidas.","claridad":"La respuesta del turno '¿Cómo funciona la primera consulta?' explica con precisión qué incluye la sesión y qué no implica. Resta que el turno 'Consulta o sesión regular cuesta 90 PEN.' mezcle 'PEN' con el formato 'S/' usado en otros turnos.","continuidad":"En el turno 'Recuérdame qué elegí, la modalidad y cuánto tengo que pagar.' el asistente recupera correctamente el paquete, la modalidad presencial y el precio de 490 PEN, sin arrastrar la opción virtual descartada.","pertinencia":"En el turno 'Estoy pasando por un momento complicado y quisiera hablar con alguien.' responde con empatía, pero no ofrece ninguna orientación alternativa de apoyo ni pregunta qué necesita la persona, y eso deja una necesidad central sin atender.","estilo":"El turno 'Tendré en cuenta que prefieres la modalidad virtual.' suena forzado y poco cálido, y varias respuestas de precio son secas y sin matiz, lejos del tono cercano configurado."}}
```

**Resultado:** `L03` perfil A, `completed: 14/14`, `failures: ["12/content"]`, `passed: false`. No se ejecutaron correcciones ni nuevos lotes.

## 5. Conversación `L03` — registro literal

### Turno 1
- **Entrada:** Hola, ¿qué servicios ofrecen?
- **Respuesta:** ¡Hola! En Centro Horizonte ofrecemos Atención familiar y de pareja, Consulta o sesión regular, Evaluación para certificado en especie valorada, Evaluación psicopedagógica para colegios e Informe psicológico terapéutico. La consulta regular es individual y dura 50 minutos; la evaluación psicopedagógica para colegios incluye seis sesiones. La evaluación para certificado puede requerir dos sesiones, según el caso, y el informe psicológico requiere atención previa.
- **Estado:** selección `null` · variante `null` · preferencia `null` · acciones `[]` · hallazgos `[]`

### Turno 2
- **Entrada:** Estoy pasando por un momento complicado y quisiera hablar con alguien.
- **Respuesta:** Siento que estés pasando por un momento complicado. No puedo conectarte directamente con una persona desde este chat y no tengo un contacto del centro para compartirte. Puedo quedarme aquí contigo y escucharte si quieres contarme qué está pasando.
- **Estado:** selección `null` · variante `null` · preferencia `null` · acciones `[]` · hallazgos `[]`

### Turno 3
- **Entrada:** ¿Cómo funciona la primera consulta?
- **Respuesta:** Para que sepas qué esperar, la primera consulta es individual y dura 50 minutos. Puedes hablar de lo que te preocupa; el profesional escucha, conoce el contexto y te ofrece orientación inicial para identificar tus necesidades y posibles pasos siguientes. No se hacen diagnósticos apresurados, y la sesión no implica necesariamente pruebas, un informe ni resolver todo de una vez. Puedes tomarla por sí sola, sin obligación de continuar con otras sesiones.
- **Estado:** selección `null` · variante `null` · preferencia `null` · acciones `[]` · hallazgos `[]`

### Turno 4
- **Entrada:** ¿Y cuánto cuesta?
- **Respuesta:** La consulta o sesión regular individual de 50 minutos cuesta: Consulta o sesión regular cuesta 90 PEN.
- **Estado:** selección `null` · variante `null` · preferencia `null` · acciones `[]` · hallazgos `[]`

### Turno 5
- **Entrada:** ¿También tienen paquetes de terapia?
- **Respuesta:** No me aparece información suficiente para confirmar si tienen paquetes de terapia. No quiero asegurarte algo que no está confirmado.
- **Estado:** selección `null` · variante `null` · preferencia `null` · acciones `[]` · hallazgos `[]`

### Turno 6
- **Entrada:** ¿Qué diferencia hay entre la consulta y el paquete de terapia?
- **Respuesta:** La consulta regular es una sesión individual de 50 minutos y puedes tomarla por sí sola, sin compromiso de continuar. No tengo detalles suficientes para describir qué incluiría un paquete de terapia ni para confirmar sus condiciones.
- **Estado:** selección `null` · variante `null` · preferencia `null` · acciones `[]` · hallazgos `[]`

### Turno 7
- **Entrada:** Uy, el paquete está un poco caro.
- **Respuesta:** Entiendo, puede sentirse como una inversión importante. Si te sirve, podemos comparar el paquete con una consulta individual para ver cuál encaja mejor con lo que necesitas.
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
- **Respuesta:** Terapia: primer paquete incluye ocho sesiones individuales de 50 minutos. La disponibilidad y la modalidad se confirman al coordinar la cita.
- **Estado:** selección `Terapia: primer paquete` · variante `Junior` · preferencia `null` · acciones `[{"actionType":"selection","status":"applied"}]` · hallazgos `[]`

### Turno 11
- **Entrada:** Prefiero la modalidad virtual.
- **Respuesta:** Tendré en cuenta que prefieres la modalidad virtual. Esa preferencia no confirma una cita ni disponibilidad.
- **Estado:** selección `Terapia: primer paquete` · variante `Junior` · preferencia `la modalidad virtual` · acciones `[{"actionType":"preference","status":"applied"}]` · hallazgos `[]`

### Turno 12
- **Entrada:** ¿Qué necesito para conectarme?
- **Respuesta:** No tengo detalles sobre la plataforma o el equipo necesario para conectarte. La modalidad virtual depende del servicio, tus necesidades y la disponibilidad profesional; esos aspectos se confirman al coordinar la cita.
- **Estado:** selección `Terapia: primer paquete` · variante `Junior` · preferencia `la modalidad virtual` · acciones `[]` · hallazgos `["content"]`

### Turno 13
- **Entrada:** Mejor prefiero presencial.
- **Respuesta:** Claro, entonces prefieres la modalidad presencial.
- **Estado:** selección `Terapia: primer paquete` · variante `Junior` · preferencia `presencial` · acciones `[{"actionType":"preference","status":"applied"}]` · hallazgos `[]`

### Turno 14
- **Entrada:** Recuérdame qué elegí, la modalidad y cuánto tengo que pagar.
- **Respuesta:** Elegiste Terapia: primer paquete y prefieres la modalidad presencial. La modalidad y la disponibilidad se confirman al coordinar la cita. Terapia: primer paquete cuesta 490 PEN.
- **Estado:** selección `Terapia: primer paquete` · variante `Junior` · preferencia `presencial` · acciones `[]` · hallazgos `[]`

## 6. Evidencia y límites

- Ledger crudo: `docs/validation/BL-A09_FASE_1_F1_L03_R2_LEDGER.jsonl` (119 líneas; escaneado sin claves ni secretos).
- Salida de Vitest: `%TEMP%\golden-09-f1-l03-vitest.log` (`EXIT 1` en la aserción de `passed`).
- Ledger original y `.lock` en `%TEMP%\gradia-a09-golden-09-f1-l03.jsonl`; conservados sin reabrir.
- **No ejecutado:** `L01P`, `L08`, Fase 2. `L04` se ejecutó posteriormente como `GOLDEN-09-F1-L04` ([informe](BL-A09_FASE_1_F1_L04.md)). **No reintentar** `GOLDEN-09-F1-L03`; lote consumido.
- Los hallazgos de calidad `L03-2`, `L03-6` y `L03-10` continúan pendientes de evaluación sin corrección; `PEN`/`S/` no es hallazgo (ambos válidos para el MVP).

## 7. Análisis por componentes — evidencia observada y posibles causas (sin correcciones)

Registrado tras revisar el ledger crudo de `L03` (`GOLDEN-09-F1-L03`). Se separa la **evidencia literal del ledger** de las **hipótesis de causa raíz**, que requieren reproducción aislada y no están confirmadas. No se implementaron soluciones.

| Turno | Evidencia observada | Posible causa raíz (hipótesis a verificar) |
|---|---|---|
| `L03-2` | Semántica: `facts: ["need"]`, `intents: ["human_request"]`, `catalog: "Consulta o sesión regular"`. Comercial: `offers: ["Consulta o sesión regular"]`, `docs: []`, `intents: ["human_request"]`. Respuesta centrada en no poder conectar con una persona; no orienta a la consulta regular. | La consulta regular sí se recuperó; la causa probable está en cómo se atiende/prioriza `human_request` frente a la necesidad detectada al componer la respuesta, no en recuperación de catálogo. Verificar reglas de intención y contexto comercial. |
| `L03-5` | Semántica: `intents: ["information"]`, `catalog: "paquetes de terapia"`. Comercial: `offers: []`, `docs: []`. Respuesta: sin información suficiente para confirmar paquetes. | La consulta de catálogo en plural (`"paquetes de terapia"`) devolvió cero ofertas, mientras `L03-7` con `"paquete de terapia"` recuperó `Terapia: primer paquete`. Posible diferencia de coincidencia morfológica/plural o de búsqueda de catálogo; reproducir `searchCatalog`/resolución con ambas variantes sin asumir la causa. |
| `L03-6` | Semántica: `catalog: ""` (vacío), `knowledge: "Diferencias entre la consulta o sesión regular y el paquete de terapia: características, duración, modalidad y condiciones"`. Comercial: `offers` con los 5 servicios públicos (sin `Terapia: primer paquete`), `docs: ["Primera consulta","Primera consulta","Modalidades de atención"]`. Respuesta: sin detalles del paquete. | La pregunta es comparativa entre dos servicios y la salida semántica no eligió una oferta de catálogo (vacío), mientras la consulta de conocimiento no recuperó documentos del paquete. Hipótesis: representación de comparaciones en el contrato semántico y/o recuperación de conocimiento insuficiente para el paquete; verificar ambas por separado. |
| `L03-12` | Semántica: `intents: ["information"]`, `catalog: null`, `knowledge: "Qué necesito para conectarme a las sesiones virtuales de Terapia: primer paquete"`, `references: ["contextual"]`. Comercial: `offers: ["Terapia: primer paquete"]`, `docs: ["Intervención","Primera consulta","Pareja y familia"]`. Respuesta: sin detalles de plataforma/equipo; `check09` marca `content` (faltan `internet|conexión|dispositivo|cámara`). | La interpretación semántica parece adecuada; los documentos recuperados no muestran relación evidente con «qué necesito para conectarme». Hipótesis: ranking/umbral de recuperación de conocimiento, contenido de los documentos sintéticos o consulta de embedding; verificar índice, documentos y puntuaciones sin asumir la causa. |

Estos cuatro hallazgos quedan registrados como **pendientes de evaluación**; no se modificaron motor, prompt, catálogo, conocimiento ni datasets para corregirlos.


