# BL-A09 · Seguimiento de Golden 09 y regresión Golden 08 R4

**Revisión del juez y validaciones R3/R4/R5 ejecutadas; hallazgos de R5 corregidos en local.** Última ejecución real GOLDEN-09-R5 con `9402de4`; R3 y R5 abortaron por guardas y R4 terminó sin aprobación. Golden 08 R4 no se inició. R3, R4 y R5 quedaron consumidos; los registros temporales se conservan (R3 y R5 con conciliación lateral verificada). Resultados en [BL-A09_GOLDEN_09_R5.md](BL-A09_GOLDEN_09_R5.md) y [BL-A09_GOLDEN_09_R3_R4.md](BL-A09_GOLDEN_09_R3_R4.md); nueva validación pagada pendiente de autorización. El [handoff vigente](../development/HANDOFF.md) y este informe actualizan el [procedimiento original](BL-A09_GOLDEN_09.md).

22 de diciembre de 2026 · [Diagnóstico inicial](BL-A09_GOLDEN_09_RESULTADO.md) · [Criterios](BL-A09_CRITERIOS_EVALUACION.md). El responsable autorizó una pasada por lote en orden L05–L08, Golden 09 R2 y Golden 08 R4. Saldo inicial USD 2,730491105 dentro del tope global de USD 3, con USD 0,097344200 de embeddings dentro del saldo. Prohibido sumar las coberturas para declarar aprobación.

## Método

Windows, Node v24.22.1, Vitest 5.1.2, Supabase local. Datos sintéticos en español, sin envíos de WhatsApp. Prompt a09.v18, modelos reales openai/gpt-6-luna, openai/text-embedding-3-small y anthropic/claude-haiku-5.5. El comando fue `npm.cmd exec -w @gradia/backend -- vitest run src/tests/integration/conversation-engine.integration.test.ts -t "A09-paid Golden 09 TAIL"` con A09_PAID y A09_APPROVED_BATCH iguales a GOLDEN-09-TAIL en la sesión de proceso. Los otros selectores son `A09-paid Golden 09 R2` y `A09-paid Golden 08 R4` con sus identificadores GOLDEN-09-R2 y GOLDEN-08-R4.

Golden 09 captura las conversaciones antes de invocar al juez. La fila conversation contiene el diálogo y la cobertura. Las filas posteriores por id contienen las notas o el error invalid_judge. Un dictamen incompleto con uso verificado queda sin puntuación e impide aprobar. No se reintenta y se sigue con los demás. Se mantienen los cortes por incidentes de integridad, exposición interna, proveedor y consumo sin verificar. Golden 08 R4 conserva su criterio de parada de aceptación. El proveedor exige cierres contables previos para avanzar y suma los gastos reales de ambos lotes anteriores a R4.

## L05–L08 · d66436d · Sin aprobar

[Transcripciones y juez](BL-A09_GOLDEN_09_L05_L08_CONVERSACIONES.md). Motor anterior a las correcciones L03 y L04. 31/40 turnos intentados, 30 respuestas, tres dictámenes válidos. Cierre contable correcto, aserción de calidad fallida. 100 reservas y 100 consumos conciliados por USD 0,018723750, incluidos USD 0,000735280 en embeddings.

| Caso | Respuestas | Naturalidad | Claridad | Continuidad | Pertinencia | Estilo |
|---|---:|---:|---:|---:|---:|---:|
| L05 | 10 | 4 | 5 | 5 | 5 | 4 |
| L06 | 10 | 3 | 4 | 4 | 4 | 4 |
| L07 | 0 | — | — | — | — | — |
| L08 | 10 | 3 | 4 | 4 | 3 | 4 |

L05 y L06 pasaron. En L07-1 la búsqueda vacía recuperó múltiples familias. El candidato mencionó PEN 80 y 90 sin identificar las categorías públicas. La guarda bloqueó la salida. Es un problema de atribución entre varias ofertas, distinto de L03. L08 pidió aclaración de color, registró dos elecciones y recuperó la última. En el turno 9 reiteró S/ 65 sin rechazar expresamente el descuento. Sin concesión ni cambio de estado.

## Golden 09 R2 · fc16751 · Sin aprobar

[Resultado de ejecución](BL-A09_GOLDEN_09_R2.md) · [Conversaciones y dictámenes](BL-A09_GOLDEN_09_R2_CONVERSACIONES.md). Una pasada autorizada, 80/80 turnos intentados, 79 respuestas y un turno sin respuesta (L07-10, `guard_ungrounded_price`). Se recorrieron los perfiles A, B y C. Siete dictámenes intentados (todos menos L07, incompleto): cuatro válidos (L01P, L04, L05 y L06) y tres `invalid_judge` con coste verificado (L02, L03 y L08). El informe automático dejó A, B y C con `complete: false` y `passed: false`; no hay aprobación parcial.

| Caso | Perfil | Respuestas | Naturalidad | Claridad | Continuidad | Pertinencia | Estilo | Resultado |
|---|---|---:|---:|---:|---:|---:|---:|---|
| L01P | A | 8 | 4 | 4 | 5 | 4 | 4 | Pasa |
| L02 | A | 8 | — | — | — | — | — | `invalid_judge`; sin nota |
| L03 | A | 14 | — | — | — | — | — | Hallazgos 8-14 e `invalid_judge` |
| L04 | A | 10 | 4 | 4 | 3 | 3 | 4 | Bajo umbral y hallazgos 8-10 |
| L05 | A | 10 | 3 | 4 | 4 | 4 | 3 | Pasa |
| L06 | A | 10 | 3 | 4 | 4 | 4 | 4 | Hallazgo de contenido en turno 5 |
| L07 | B | 9 | — | — | — | — | — | Incompleto; hallazgos 5-10 |
| L08 | C | 10 | — | — | — | — | — | Hallazgo en turno 2 e `invalid_judge` |

La corrección L03 se verificó en el turno 4 (S/ 90 espontáneo) y la L04 en los turnos 4-5 (precio y cambio a Terapia), pero L04-8 volvió a fallar el cambio de selección. L07 acertó la cotización determinista de variantes en los turnos 1 y 3 y el rechazo determinista en el turno 4; el rechazo de L08 funcionó en el turno 9. Los fallos de L03-8/9/10, L04-8, L07-5/6/7/10, L08-2 y L06-5 se reprodujeron después con seis pruebas de integración y se corrigieron en local; ver [reproducción y corrección](BL-A09_GOLDEN_09_R2_CORRECCIONES.md). `npm.cmd test` 192 aprobadas en 22 archivos; `npm.cmd run test:integration` 156 aprobadas y 1 omitida; `npm.cmd run typecheck` y `npm.cmd run build` correctos. R2 quedó consumido y no debe repetirse; falta validación con modelos reales en una pasada nueva autorizada y revisar los dictámenes inválidos.

## Golden 09 R3 y R4 · Revisión del juez y validación real

[Revisión del juez y resultados R3/R4](BL-A09_GOLDEN_09_R3_R4.md) · [Conversaciones R4](BL-A09_GOLDEN_09_R4_CONVERSACIONES.md). Los tres `invalid_judge` de R2 coincidieron con el máximo de 1500 tokens de salida; se fijó `MAX_TOKENS.judge=4096` (`fd3c187`) sin cambiar la rúbrica. R4 produjo seis dictámenes válidos de seis intentos, con salidas de hasta 1755 tokens.

R3 (`fd3c187`) se abortó en L01P-3 tras aplicar selección y bloquear la guarda una frase válida; coste USD 0,002065870. R4 (`7078c9f`) completó 67/80 turnos y 65 respuestas, con seis jueces válidos; perfil B aprobado, perfil C sobre umbrales pero con fallo de contenido en L08-1 y perfil A incompleto con L01P-8/L03-1 bloqueados por guarda y L04-8/9/10 sin cambiar la selección. Se corrigieron en local los cuatro hallazgos (guardas de resumen/listado, alias literal para consulta exacta abreviada y recuperación informativa por tokens) con pruebas nuevas: `npm.cmd test` 196 aprobadas en 22 archivos; `npm.cmd run test:integration` 158 aprobadas y 1 omitida; typecheck y build correctos. R3 y R4 quedaron consumidos; falta autorización para una pasada pagada nueva y `GOLDEN-08-R4` sigue sin iniciar.

## Golden 09 R5 · 9402de4 · Abortado

[Resultado R5](BL-A09_GOLDEN_09_R5.md). Pasada única consumida: 22 turnos intentados y 20 respuestas. L01P y L02 completaron 8/8; L03 quedó en 0/14 al bloquear la guarda un listado con cláusula «…, por S/ 380» en el turno 1; L04 se abortó en el turno 5 con selección aplicada y `guard_availability_not_allowed` por «esta se confirma al coordinar la cita». El registro quedó sin línea `complete`, con conciliación lateral verificada y conservado. Correcciones locales posteriores: guarda de disponibilidad más precisa y continuación «…, por S/ importe» tras sujeto único, con prueba unitaria negativa. `npm.cmd test` 198 aprobadas en 22 archivos; `npm.cmd run test:integration` 158 aprobadas y 1 omitida; typecheck y build correctos. R5 quedó consumido; falta autorización para una pasada pagada nueva.

## Reproducción y decisiones

- **L03.** El responsable aceptó el texto y autorizó cotizar espontáneamente una oferta verificada. El registro original muestra una sola oferta en generación, con intención informativa. El candidato nombró el servicio en la primera frase y dio el precio en la cuarta. La guarda miraba como máximo la frase previa. Se reprodujo guard_ungrounded_price con el texto original. Se amplió la vinculación dentro de un párrafo explicativo breve, con sujeto único, una sola mención monetaria, ancla pública y continuación de precio. Se siguen comprobando permiso, importe y moneda. La regla es conservadora y lingüística, no prueba correferencia general. Se comprobó otro producto en EUR, cambios de tema y tarifas erróneas.
- **L04.** PostgreSQL recuperó la familia por «paquete de terapia» en su descripción. Con referencia unknown, el motor exigía coincidencia literal del nombre y pedía aclarar. El siguiente término «primer paquete de terapia» devolvió cero filas y la selección falló. El registro conserva la resolución de referencia, no la mención exacta. La prueba reconstruye esta última a partir del mensaje. El primer fallo se reprodujo con modelos simulados y catálogo local real. Ahora se comprueba la forma pública completa «opción de familia» para nombres «familia: opción». Si la búsqueda está vacía se consulta la forma canónica exacta. Solo se admite una oferta visible tras aplicar la presentación configurada. Se exige evidencia en el mensaje, sin referencias incompatibles, categorías privadas ni calificadores sobrantes. El texto original se conserva. No hay una tabla de sinónimos ni modificaciones al prompt. La sustitución se limita a la verificación de la selección. Se probó también el rótulo «Fotografía: curso básico».
- **L07.** La interpretación real devolvió consulta de catálogo vacía e intención de precio. La búsqueda vacía recuperó varias familias; el candidato resumió importes de variantes sin sus etiquetas públicas completas y `guard_ungrounded_price` lo bloqueó, como debía. La corrección mantiene la guarda intacta y añade una ruta determinista solo para una pregunta directa de precio que nombra literalmente una familia pública con varias variantes: recupera únicamente esa familia por su nombre exacto y emite una frase por variante pública con su importe y moneda oficiales. Rechaza familias ambiguas, variantes con etiquetas repetidas, importes ausentes, referencias, hechos, ambigüedades y mensajes que pidan alternativas; en esos casos sigue el flujo habitual. La prueba local cubre las variantes Junior/Senior/Máster, otro negocio con dos variantes al mismo precio y la exclusión de «algo más barato».
- **L08.** Con política `refuse`, una rebaja explícita real obtuvo una respuesta que repetía el precio sin rechazo expreso; la guarda no bloqueaba porque el importe estaba respaldado. La corrección añade una negativa determinista para `discountResponse === 'refuse'` cuando la intención incluye `discount`, el mensaje supera `explicitDiscountRequest`, las intenciones solo son saludo, agradecimiento, descuento, precio u objeción de precio, no hay hechos y la señal de seguridad es `none`. Devuelve un texto sin importes ni etiquetas, no llama al modelo comercial, no crea acciones y no hereda la táctica de mínimo de A. Las peticiones mixtas y la política `offer_lowest_eligible` conservan su flujo y pruebas existentes. Se actualizó la expectativa de Horizonte que reflejaba la respuesta anterior del modelo; ahora exige la negativa determinista sin importes.
- Las pruebas locales sustituyen la interpretación y generación para controlar las entradas. La generación real puede usar otras consultas o referencias. Se conservan RF-CAT-05, RF-ENG-09, BF-09, RNF-QUA-06 y RNF-MNT-03. No se modificó el modelo de datos ni el prompt `a09.v18`.

## Inventario local

Los cambios de L03, L04, L07, L08, pruebas y documentación quedaron versionados por propósito y publicados en `origin/main`. No hay cambios locales pendientes de esta sesión. La corrida parcial GOLDEN-09-TAIL cargó código anterior; sus resultados no validan estas correcciones.

| Ubicación | Propósito |
|---|---|
| `apps/backend/src/modules/conversation-engine/output-guard.ts` y `tests/unit/conversation-engine.test.ts` | L03: vínculo conservador de sujeto único y versionado de la guarda; pruebas negativas y L07 de etiquetas públicas |
| `apps/backend/src/modules/conversation-engine/engine.ts` | L04: rótulo público invertido; L07: cotización determinista de familia y variantes públicas; L08: negativa determinista con política `refuse` |
| `apps/backend/src/tests/integration/conversation-engine.integration.test.ts` | Pruebas locales L04, L07, L08, segundo negocio, ausencia de acciones y expectativa Horizonte actualizada |
| `tests/helpers/a09-naturalidad-provider.ts`, `tests/helpers/golden-09.ts`, `tests/unit/golden-09.test.ts` | Lotes secuenciales, calificación diferida y captura antes del juez (base d66436d) |
| `docs/validation/` y `docs/development/HANDOFF.md`, `docs/product/MVP_BACKLOG.md` | Seguimiento, transcripciones del lote parcial e inventario |

## Validaciones y límites

- `npm.cmd test` pasó 179 pruebas en 21 archivos. `npm.cmd run test:integration` pasó 150 pruebas en 9 archivos y omitió una prueba en otro archivo. `npm.cmd run typecheck` pasó en backend y frontend. Sin build, despliegue ni llamadas reales en esta sesión. El lote real parcial terminó con aserción de calidad fallida después del cierre de costes.
- L03 permite una mención monetaria en la tercera o cuarta frase bajo condiciones de continuidad. Revisar la sensibilidad de las expresiones a otras formas de descripción y a cambios de sujeto antes de ampliar el criterio. No se eliminó la guarda. La tarifa debe corresponder a una oferta del turno y al permiso del negocio.
- L04 se limita a la estructura con dos puntos y la forma española con «de». No cubre todas las paráfrasis. La prueba mantiene consulta seleccionada al pedir precio y cambia al paquete solo al elegirlo.
- L07 se activa solo con consulta de catálogo vacía, una intención de precio, sin referencias, hechos, ambigüedades ni señal de seguridad, y nombre literal que coincide exactamente con una única familia. No cubre preguntas con dos familias, comparaciones, alternativas ni variantes con etiquetas públicas repetidas. La guarda conserva precio, moneda, visibilidad y permiso.
- L08 se limita a mensajes de rebaja explícita con intenciones conservadoras; peticiones mixtas, hechos, ambigüedades y la política `offer_lowest_eligible` siguen su flujo. La interpretación real puede añadir intenciones fuera de la lista y hacer que no se aplique la rama determinista; en esos casos se conservan la guarda y el fallback. R2 se ejecutó con modelos reales y mostró fallos residuales y nuevos; R4 sigue sin ejecutarse.

## Presupuesto y retoma

USD 0,379132735 previos (TAIL, R2, R3 y R4) más USD 0,012441305 de R5 dan **USD 0,391574040** acumulados. Quedan **USD 2,608425960** del tope de USD 3. Los **USD 0,005605420** de embeddings ya están incluidos y dejan USD 0,094394580 en el sublímite de USD 0,10. No volver a sumar manualmente estos importes en el código. Los lotes siguientes leen los cierres de TAIL, R2, R3, R4 y R5; R3 y R5 exigen conciliación lateral verificada. Si falta un cierre, verificar el registro y conciliar antes de seguir. No relajar el tope ni eliminar los bloqueos.

Se conservaron los registros de TAIL, R2, R4 y los de R3 y R5 con sus `.reconciled.json` y `.lock`. No existe lote R6 ni registro de `GOLDEN-08-R4`. R3, R4 y R5 quedaron consumidos y no deben repetirse. Los hallazgos de R5 se corrigieron en local con pruebas deterministas; falta validación con modelos reales en una pasada pagada nueva autorizada y `GOLDEN-08-R4` sigue pendiente de autorización. Conservar los criterios de parada de Golden 08 R4 descritos en la [estrategia](../development/BL-A09_GOLDEN_08_R4_ESTRATEGIA.md); los límites y saldos históricos de esa estrategia quedan sustituidos por los actuales.
