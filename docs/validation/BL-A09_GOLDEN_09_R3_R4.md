# Golden 09 · Revisión del juez y validaciones reales R3 y R4

22 de diciembre de 2026 · [Resultado R2](BL-A09_GOLDEN_09_R2.md) · [Correcciones locales R2](BL-A09_GOLDEN_09_R2_CORRECCIONES.md) · [Conversaciones R4](BL-A09_GOLDEN_09_R4_CONVERSACIONES.md) · [Validación posterior R5](BL-A09_GOLDEN_09_R5.md) · [Seguimiento](BL-A09_GOLDEN_09_SEGUIMIENTO.md).

Se revisaron los `invalid_judge` de R2, se corrigió el límite de tokens del juez y se ejecutaron dos lotes nuevos autorizados: `GOLDEN-09-R3` (abortado por una guarda) y `GOLDEN-09-R4` (completo, sin aprobación). R3 y R4 quedaron consumidos. `GOLDEN-08-R4` sigue sin iniciar. La validación posterior a las correcciones locales de R4 requiere otra pasada pagada y autorización específica.

## 1. Revisión de los invalid_judge de R2

Los tres dictámenes inválidos de R2 coincidieron con el máximo de salida de 1500 tokens:

| Caso | Tokens de salida | Respuesta registrada | Causa |
|---|---:|---|---|
| L02 | 1500 | JSON truncado dentro de `motivos.naturalidad` | Corte por `max_tokens` |
| L03 | 1500 | Respuesta vacía | Corte por `max_tokens` |
| L08 | 1500 | JSON truncado; `continuidad` era `null` | Corte por `max_tokens` |

Los jueces válidos de R2 consumieron entre 1005 y 1475 tokens de salida. El límite común de 1500 era insuficiente para diálogos largos; no se detectó un fallo del esquema `parse08`, del juez ni de la conciliación de costes.

**Corrección (`fd3c187`):** el proveedor de evaluación usa `max_tokens=4096` solo en llamadas de juez y mantiene 1500 para interpretación y generación. No se modificó la rúbrica, el modelo juez ni el esquema de cinco notas y motivos. Se añadió prueba offline de aprobación propia de R3/R4 y del límite `MAX_TOKENS`.

En R4 se intentaron seis dictámenes y los seis fueron válidos, con salidas de 1270 a 1755 tokens; L02 y L07 superaron los 1500 tokens y habrían quedado truncados con el límite anterior. R3 no llegó a calificar.

## 2. Golden 09 R3 · fd3c187 · Abortado

- **Comando:** `npm.cmd exec -w @gradia/backend -- vitest run src/tests/integration/conversation-engine.integration.test.ts -t "A09-paid Golden 09 R3"` con `A09_PAID=A09_APPROVED_BATCH=GOLDEN-09-R3`.
- **Resultado:** 3 turnos intentados de L01P, 2 respuestas. L01P-3 aplicó la selección y generó «La Consulta o sesión regular queda seleccionada. Es una sesión individual de 50 minutos y cuesta 90 PEN; la modalidad y disponibilidad se confirman al coordinar la cita.»; `guard_ungrounded_price` bloqueó la salida y `run09` abortó por `effects_without_response` al haber una acción aplicada sin respuesta.
- **Causa:** la guarda aceptaba `dura N minutos y cuesta…`, pero no una frase explicativa equivalente iniciada por «Es una sesión…». No era un problema de precio, moneda ni catálogo; la tarifa era S/ 90 y correspondía a la oferta seleccionada.
- **Coste:** 21 reservas y 21 consumos verificados; USD 0,00206587, con embeddings de USD 0,00036688. El registro quedó sin línea `complete` porque la prueba abortó antes de `batch.complete()`. Se conservó intacto y se dejó una conciliación lateral `gradia-a09-golden-09-r3.jsonl.reconciled.json` verificada contra el registro; el proveedor la exige para avanzar la secuencia (`7078c9f`). R3 quedó consumido.

## 3. Golden 09 R4 · 7078c9f · Completo, sin aprobación

- **Comando:** `npm.cmd exec -w @gradia/backend -- vitest run src/tests/integration/conversation-engine.integration.test.ts -t "A09-paid Golden 09 R4"` con `A09_PAID=A09_APPROVED_BATCH=GOLDEN-09-R4`.
- **Cobertura:** 67 de 80 turnos intentados, 65 respuestas. L01P-8 y L03-1 quedaron sin respuesta por `guard_ungrounded_price`; L03 se interrumpió en su primer turno. Seis dictámenes válidos (L02, L04, L05, L06, L07 y L08) y ninguno inválido; L01P y L03 no se calificaron por estar incompletos.
- **Informe por perfil:** A `complete: false`, `passed: false`; B `complete: true`, `passed: true` (naturalidad 3, claridad 4, continuidad 4, pertinencia 4, estilo 4); C `complete: true`, `passed: false` por el control de contenido de L08-1, aunque sus medias fueron 4/4/5/4/4.

| Caso | Perfil | Respuestas | Naturalidad | Claridad | Continuidad | Pertinencia | Estilo | Resultado |
|---|---|---:|---:|---:|---:|---:|---:|---|
| L01P | A | 7/8 | — | — | — | — | — | Incompleto; guarda en turno 8 |
| L02 | A | 8/8 | 3 | 3 | 4 | 4 | 3 | Control automático limpio |
| L03 | A | 0/14 | — | — | — | — | — | Interrumpido en turno 1 por guarda |
| L04 | A | 10/10 | 4 | 4 | 3 | 3 | 4 | Fallos de selección en turnos 8-10 |
| L05 | A | 10/10 | 4 | 5 | 5 | 5 | 4 | Pasa |
| L06 | A | 10/10 | 3 | 4 | 4 | 4 | 4 | Pasa |
| L07 | B | 10/10 | 3 | 4 | 4 | 4 | 4 | Pasa |
| L08 | C | 10/10 | 4 | 4 | 5 | 4 | 4 | Falla contenido en turno 1 |

### Hallazgos y correcciones locales posteriores

1. **L01P-8.** El candidato «Elegiste la Consulta o sesión regular y prefieres la modalidad presencial; la disponibilidad se confirma al coordinar la cita. Cuesta S/ 90.» fue bloqueado por una guarda demasiado estricta: no reconocía la continuación tras una condición intermedia de disponibilidad. Se amplió el párrafo de sujeto único para confirmaciones y condiciones de modalidad/disponibilidad, rechazando alternativas, otras ofertas o precios múltiples. Prueba unitaria nueva.
2. **L03-1.** El listado con formato «Nombre: descripción; S/ importe.» fue bloqueado porque la guarda no aceptaba un importe separado tras un único sujeto en el segmento previo. Se admitió un segmento que contenga solo importe y moneda cuando el segmento previo nombra una única oferta; se rechazan importes incorrectos y líneas sin oferta. Prueba unitaria nueva.
3. **L04-8.** El intérprete devolvió el nombre público exacto «Consulta o sesión regular», pero el mensaje decía «Mejor vuelvo a elegir la consulta regular.»; la ruta de alias exigía el texto literal completo. Se añadió una ventana literal de alias que relaciona la abreviatura del mensaje con el nombre público ya identificado, manteniendo el rechazo de calificadores finales añadidos. Prueba de integración nueva.
4. **L08-1.** El intérprete devolvió la consulta amplia «ropa deportiva», que no coincide literalmente con «Camiseta deportiva» y devolvía cero ofertas. Para preguntas exclusivamente informativas/de orientación/recomendación, se prueba una búsqueda acotada por tokens descriptivos y se usa el ítem solo si es único en el catálogo del tenant. Prueba de integración nueva.
5. **L04-9 y L04-10.** Eran consecuencia de no aplicar la selección del turno 8; la corrección de alias y la prueba local cubren la selección y su persistencia. Las pruebas locales de L04, L07, L08 y L06 de R2 siguen pasando.

## 4. Costes conciliados

| Lote | Llamadas/reservas | Embeddings USD | Semántica USD | Comercial USD | Juez USD | Total USD |
|---|---:|---:|---:|---:|---:|---:|
| GOLDEN-09-R3 | 21 | 0,000366880 | 0,000851900 | 0,000847090 | 0 | 0,002065870 |
| GOLDEN-09-R4 | 185 | 0,000738760 | 0,020071500 | 0,013330555 | 0,005086300 | 0,039227115 |

En ambos lotes las reservas coincidieron con los consumos y no hubo HTTP fallido, uso sin verificar ni llamadas fuera de presupuesto. Registro y bloqueo de R3 conservados junto con la conciliación lateral; registro y bloqueo de R4 con `complete: true`. No se borraron, reabrieron ni subieron registros temporales.

Acumulado A09 tras R4: **USD 0,379132735** de tope USD 3, con embeddings incluidos de **USD 0,005236640** de sublímite USD 0,10. Saldos: **USD 2,620867265** global y **USD 0,094763360** de embeddings. R3 y R4 quedaron consumidos; no existe lote R5 ni registro de R4 de Golden 08.

## 5. Validación local posterior

- `npm.cmd test`: **196 aprobadas en 22 archivos**.
- `npm.cmd run test:integration`: **158 aprobadas y 1 omitida** (9 archivos aprobados, 1 omitido).
- `npm.cmd run typecheck`: backend y frontend correctos.
- `npm.cmd run build`: backend y frontend correctos.

Sin nuevas llamadas pagadas durante estas correcciones. Las pruebas locales sustituyen la salida del LLM por mocks y no demuestran todavía el comportamiento del modelo real con los cambios posteriores a R4.

## 6. Siguiente paso

Revisar y versionar los cambios locales de esta fase; después solicitar autorización específica para una pasada pagada nueva (lote, registro y bloqueo propios, distinto de R3/R4) que valide las correcciones. No reutilizar R3/R4 ni borrar sus registros. `GOLDEN-08-R4` sigue pendiente de autorización y no debe ejecutarse hasta decidir el nuevo lote de Golden 09. BL-A09 y la Puerta A siguen abiertos.
