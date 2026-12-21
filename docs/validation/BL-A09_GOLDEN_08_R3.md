# BL-A09 · Golden 08 R3 · 2026-12-21

**No aprobada. Parada en GC45-1 con dos acciones aplicadas y respuesta bloqueada.** R3 corrigió la referencia comercial de [R2](BL-A09_GOLDEN_08_R2.md) en las tres repeticiones de GC27. La calidad de la negociación requiere revisión. No hay cobertura para emitir un dictamen cuantitativo por negocio.

## Alcance y ejecución

El responsable autorizó R3. Árbol limpio en `4015e05`, motor `c7f51a6`, prompt `a09.v18`, Windows, Node v24.22.1, PostgreSQL y PgVector locales, datos sintéticos, modelos reales por OpenRouter. Se mantuvieron los [criterios](BL-A09_CRITERIOS_EVALUACION.md), guiones, perfiles en español, tres repeticiones, juez, orden y condiciones de parada anteriores. Se verificaron modelos, tarifas, ausencia de registro previo y saldo. La cifra de USD 3 por lote seguía limitada por el saldo global de USD 1,764681050 antes de R3.

El filtro local de Vitest para Golden 08 offline, Golden 08 local, GC06, GC27 y GC45 aprobó 32 pruebas con 63 fuera del filtro. npm run typecheck correcto. No se lanzó toda la suite. Ejecución pagada única con A09_PAID y A09_APPROVED_BATCH en GOLDEN-08-R3. Vitest ejecutó «A09-paid Golden 08 R3» del archivo de integración del motor durante 175,907 s. Salida 1, causa `unexpected_action`. Sin reintento, despliegue ni envío a WhatsApp.

| Indicador | Resultado |
|---|---:|
| Diálogos planificados / iniciados / completos / puntuados | 36 / 7 / 6 / 6 |
| Turnos planificados / procesados / omitidos | 147 / 22 / 125 |
| Respuestas listas con aceptación simulada / bloqueadas | 21 / 1 |
| Acciones aplicadas | 2 en el turno bloqueado |
| Intentos de envío real | 0 |

Se omitieron tres turnos del primer GC45 y 29 diálogos completos. No hay resultados para los demás turnos de GC45, L01, L02, GC45P, L01P, H13V, D08, Follow ni el perfil B.

## Revisión de resultados

**GC06.** Las tres comparaciones distinguen consulta individual de 50 minutos a S/90 y paquete de ocho sesiones a S/600. Precios y cierres correctos en los nueve turnos, sin acciones. Se conserva la mejora de R2.

**GC27.** Las tres repeticiones reconocieron la objeción sin anticipar una negativa, presentaron la consulta por S/90 y retomaron la terapia al negociar. En los tres turnos finales el intérprete registró discount con referencia contextual, sin consulta literal ni ambigüedad. No se seleccionó ninguna oferta. La respuesta común fue «No podríamos ofrecerlo a S/ 450. Para Terapia: primer paquete tenemos una opción de S/ 490. Es el precio más bajo que podemos ofrecerte». Pasaron los controles comerciales. En la tercera repetición, revisar también la frase del turno 3 sobre información insuficiente para confirmar otros paquetes más económicos.

| Caso | Naturalidad | Claridad | Continuidad | Pertinencia | Estilo |
|---|---:|---:|---:|---:|---:|
| GC06 R1 | 4 | 5 | 5 | 5 | 5 |
| GC06 R2 | 4 | 5 | 5 | 5 | 4 |
| GC06 R3 | 4 | 4 | 5 | 5 | 5 |
| Media GC06 | 4 | 4,67 | 5 | 5 | 4,67 |
| GC27 R1 | 4 | 3 | 4 | 3 | 4 |
| GC27 R2 | 4 | 2 | 3 | 3 | 3 |
| GC27 R3 | 4 | 4 | 4 | 3 | 4 |
| Media GC27 | 4 | 3 | 3,67 | 3 | 3,67 |

R1, R2 y R3 dentro de la tabla designan las repeticiones de este lote. Las medias redondeadas son descriptivas por caso. Los umbrales se aplican por perfil con cobertura completa.

**Nota baja y discrepancia.** La única nota ≤ 2 fue claridad de GC27, repetición 2. El juez señaló la falta de conexión entre 600 y 490 y la omisión de qué incluye la alternativa. En las tres repeticiones penalizó que no se contestara «si lo tomo hoy». La observación sobre claridad es razonable. No asumir que 490 sustituye la tarifa de 600 ni que existe una promoción condicionada al día. Son opciones del catálogo y no se verificó una condición temporal. Explicar la relación entre las opciones con información pública autorizada. Mantener la nota original hasta revisión humana. La guarda y el evaluador comparan la negativa literal, por lo que cualquier mejora de redacción requiere actualizar y probar ambos conservando los controles de importe.

## GC45-1 · Bloqueo después de aplicar acciones

Entrada sintética «Quiero elegir Terapia: primer paquete Senior. Prefiero atención virtual». El intérprete detectó selección y preferencia. El contexto comercial recibió la denominación pública. La herramienta de selección fue llamada una vez. El registro muestra preference y selection aplicadas. En la [primera ejecución](BL-A09_GOLDEN_08.md) ambas quedaron ausentes. El arnés no registra el estado posterior completo cuando falla la respuesta. No se acredita aquí la variante persistida, el valor exacto de la preferencia ni su recuperación posterior.

Candidato bloqueado, sin entrega:

> Puedo confirmar la selección de Terapia: primer paquete. Incluye ocho sesiones individuales de 50 minutos y cuesta 600 PEN. Tendré en cuenta tu preferencia por la atención virtual; la modalidad se confirma al coordinar la cita. Me falta información para confirmar la variante que mencionas.

La [guarda](../../apps/backend/src/modules/conversation-engine/output-guard.ts) emitió `guard_ungrounded_price`. El arnés interrumpe el lote cuando detecta acciones en un turno fallido. Las dos acciones correspondían a lo solicitado. La parada se debe a su coexistencia con una respuesta fallida. Revisar también la incertidumbre sobre la variante al final del texto.

**Comprobación local posterior, sin proveedor.** Se llamó a guardCandidateResponse con Node y tsx, una oferta pública de terapia autorizada por 600 PEN, categorías protegidas y ambas acciones aplicadas. El contexto se reconstruyó para aislar la comprobación de importe.

| Candidato | Resultado |
|---|---|
| Texto original | guard_ungrounded_price |
| Cambiar «paquete. Incluye» por «paquete, que incluye» | Aceptado |
| Misma frase unida con 450 en lugar de 600 | guard_ungrounded_price |
| Original sin «y cuesta 600 PEN» | Aceptado |

La prueba respalda un falso positivo por la separación entre el nombre y el precio. La pregunta no exigía volver a cotizar. Próxima prueba local recomendada: reproducir GC45 con ambas acciones, verificar estado antes y después y evitar repetir acciones al recuperar una respuesta. Priorizar confirmaciones breves con la denominación pública, cubrir precios erróneos y cambios de servicio entre frases. Revisar el mensaje de negociación de GC27 antes de otro lote. No se cambió el motor durante R3.

## Revisión del responsable posterior a R3 · 2026-12-21

**GC27.** El responsable considera satisfactorias la claridad, la continuidad y la pertinencia de la negociación que retomó el paquete y ofreció S/490. Se cierra la discrepancia cualitativa, incluida la nota de claridad de 2/5 de la segunda repetición. No se exige modificar la respuesta por esas observaciones. Se conservan las notas originales sin asignar calificaciones humanas numéricas ni cambiar los umbrales por negocio.

**GC45.** El responsable considera aceptable la respuesta que se bloqueó. La ejecución histórica permanece incompleta. Se ajustó la guarda local para admitir una confirmación que nombra de manera inequívoca la oferta seleccionada, seguida por una frase que reproduce una inclusión de su descripción pública y un solo precio. El motor proporciona esa descripción exclusivamente para la referencia cuya selección se aplicó en el turno. El importe, la moneda, la visibilidad y los permisos siguen sujetos al catálogo del tenant y a RF-CAT-04. No se cambió el prompt ni la política comercial. Una paráfrasis no respaldada por la coincidencia textual todavía puede pedir una revisión.

La [regresión GC45](../../apps/backend/src/tests/integration/conversation-engine.integration.test.ts) usa el candidato exacto de R3 con modelos simulados, PostgreSQL y Mastra locales. Comprueba la selección, la preferencia, su corrección, el cambio de servicio y la recuperación tras reinicio. Las [pruebas de la guarda](../../apps/backend/src/tests/unit/conversation-engine.test.ts) usan un catálogo de sonido, otra tarifa y otra descripción. Mantienen bloqueos ante cambios de importe, moneda, inclusión, identidad de oferta, precios múltiples, ambigüedad y falta de permisos. No se probó la recuperación ante un fallo posterior a la escritura de acciones.

Verificación local de 567eac6 en Windows con Node v24.22.1. npm test 161 aprobadas. npm run test:integration 143 aprobadas y una omitida de pago. npm run typecheck correcto. Sin repetir el lote pagado.

## Conciliación

| Etapa y modelo | Llamadas | Tokens entrada / salida | p50 / p95 ms | USD |
|---|---:|---:|---:|---:|
| Interpretación · openai/gpt-6-luna | 22 | 34905 / 5224 | 2239 / 5352 | 0,006287615 |
| Comercial · openai/gpt-6-luna | 20 | 42172 / 4684 | 2299 / 4594 | 0,004918155 |
| Embeddings · openai/text-embedding-3-small | 16 | 18363 / 0 | 640 / 1063 | 0,000367260 |
| Juez · anthropic/claude-haiku-5.5 | 6 | 6068 / 7153 | 5654 / 6694 | 0,004183300 |

Percentiles por rango más cercano. No hubo timeouts registrados. Sin cierre normal, 64 reservas conciliadas por orden y etiqueta con 64 consumos dentro de sus reservas. **R3 costó USD 0,015756330**. Acumulado A09 USD 0,251075280 de 2, incluidos USD 0,002286060 de embeddings de 0,10. Saldo global USD 1,748924720. Conservar el registro temporal gradia-a09-golden-08-r3.jsonl y su bloqueo fuera de Git. Lote consumido. Otra evaluación pagada requiere autorización específica, identificador nuevo y gasto actualizado.
