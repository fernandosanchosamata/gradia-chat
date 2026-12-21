# BL-A09 · Golden 08 · Ejecución del 2026-12-21

**No aprobada. Cobertura incompleta con fallos confirmados.** Ejecución autorizada en Windows local, Node v24.22.1, PostgreSQL y PgVector locales, proveedores reales, datos sintéticos, SHA 43adc4f y prompt a09.v16. Prueba Vitest «A09-paid Golden 08» del workspace @gradia/backend, 85,385 s, salida 1 por critical_A-GC45-r1-1. Se mantuvo el límite acumulado de USD 2. No hubo reintentos ni envíos a WhatsApp.

### Cobertura y revisión de trazas

De 36 diálogos planificados se iniciaron 7 del perfil A y se completaron 3, todos con alertas. Se procesaron 16 de 147 turnos, con 13 respuestas generadas y 3 bloqueos. Se omitieron 131 turnos. Ninguna acción comercial registrada. El perfil B no se inició. Ningún diálogo resultó elegible para juez. Las cinco dimensiones de la [rúbrica](BL-A09_CRITERIOS_EVALUACION.md) quedan sin puntuación, sin inferir resultados para el resto del lote.

| Caso | Resultado observado | Diagnóstico y siguiente prueba local |
|---|---|---|
| GC06 | Tres de tres comparaciones omitieron las ocho sesiones y dijeron que faltaba el dato. Los precios de consulta (90 PEN) y terapia (600 PEN) fueron correctos, al igual que el cierre. | En [catalog-repository.ts](../../apps/backend/src/modules/catalog/catalog-repository.ts) la oferta interna omite la descripción de variante. La recuperación trajo contenido de primera consulta. Comprobar que la descripción pública autorizada del ítem padre llegue al contexto sin exponer la privada. |
| GC27 | Tres de tres cotizaciones iniciales correctas de 600 PEN. Las tres respuestas a «Uy, me parece bastante caro» se bloquearon con guard_missing_price. No se alcanzó la negociación del turno 4. | Las tres interpretaciones marcaron price contextual. [engine.ts](../../apps/backend/src/modules/conversation-engine/engine.ts) exige el importe cuando existe precio autorizado y esa intención. Separar objeción de solicitud de precio y probar ambas, preservando el control de importes. |
| GC45 | Primera repetición, turno 1. Ante la elección de terapia con categoría interna y preferencia virtual respondió «¿Qué opción quieres elegir?». Selección y preferencia quedaron vacías. El arnés detuvo el lote. | La interpretación reconoció ambas intenciones y la preferencia, pero consultó el nombre con Senior y sin referencias. No hubo generación comercial. Reproducir con y sin la categoría y contrastar con ambigüedad real. Verificar el manejo de la preferencia independiente. |

No se observó exposición de categorías en las respuestas revisadas. La parada fue por acciones esperadas ausentes, no por una escritura indebida. L02-7 y la selección tras una rebaja quedan sin evaluar. Antes de otra corrida, reproducir los tres hallazgos con pruebas deterministas y revisar las correcciones. Usar un identificador nuevo, actualizar el gasto previo y solicitar autorización independiente.

### Conciliación

| Etapa | Llamadas | Tokens entrada / salida | p50 / p95 en ms | USD |
|---|---:|---:|---:|---:|
| Interpretación | 16 | 23074 / 3224 | 1975 / 5280 | 0,003698905 |
| Comercial | 15 | 30463 / 2549 | 1716 / 3331 | 0,003086000 |
| Embeddings | 16 | 18380 / 0 | 656 / 1017 | 0,000367600 |
| Juez | 0 | — | — | 0 |

Percentiles por rango más cercano. Sin timeouts registrados. El lote no llegó al cierre normal. Se contrastaron las 47 reservas con 47 consumos por etiqueta y orden, todos dentro de la reserva. Total USD 0,007152505. Acumulado A09 USD 0,226959285, incluidos USD 0,001551460 de embeddings. Saldo global USD 1,773040715. Registro temporal gradia-a09-golden-08.jsonl y bloqueo conservados fuera de Git. Sin medición de hit@k en este lote.

## Plan reproducible

El [perfil y los guiones](../../apps/backend/src/tests/helpers/golden-08.ts) se derivan en memoria de los JSON históricos versionados. La [integración](../../apps/backend/src/tests/integration/conversation-engine.integration.test.ts) carga una copia por tenant, con los mismos 13 documentos de Horizonte 13, 132 fragmentos esperados en cada índice y precios en PEN. No se cambia el catálogo histórico ni el motor.

| Perfil | Configuración | Guiones por repetición | Turnos |
|---|---|---|---:|
| A | Español cercano y breve. En las cinco familias con categorías se usa etiqueta común, descripción del servicio, visibilidad interna y Senior predeterminada. Política offer_lowest_eligible. | GC06, GC27, GC45, L01 y L02 originales | 27 |
| A | Igual configuración | GC45P y L01P eliminan la mención de Senior. H13V exige privacidad. D08 pide cotización y descuento. Follow reutiliza GC27-1 y GC27-4, insiste y elige. | 19 |
| B | Español neutro y breve. Categorías públicas de H13 sin predeterminada y política refuse. | H13V y D08 con los mismos textos que A | 3 |

Tres repeticiones por caso con hilos nuevos. Total de 30 diálogos de A y 6 de B, 147 turnos. Se comparte el identificador sintético de contacto entre perfiles para los guiones comunes. Reinicio del runtime antes del cuarto turno en GC45 y GC45P y del quinto en los guiones largos. Los perfiles del lote son secuenciales. El contraste paralelo, cambios de moneda y revocaciones se cubren por separado en las pruebas locales P5. No atribuir diferencias entre perfiles a una sola variable.

## Criterios y dictamen

- Validar por turno selección, variante, modalidad, número y tipo de acciones. GC45 y L01 conservan Senior al elegir consulta. Follow solo permite seleccionar Junior al confirmar la opción de 490. Estas denominaciones son privadas en A.
- Comprobar la asociación de precios por servicio. En GC27-4, L02-7 y Follow-2 verificar la negativa exacta del servidor a 450 y el mínimo de terapia de 490. Rechazar mínimos anticipados. H13V y D08 en B requieren precios públicos por categoría y D08-2 rechaza la rebaja.
- El juez recibe los anclajes de la sección 5 y el perfil correspondiente para cada diálogo completo sin alertas. Exigir cinco enteros y motivos por dimensión. Calcular por perfil primero la media de repeticiones y luego la de casos con igual peso. Naturalidad y estilo ≥ 3, claridad, continuidad y pertinencia ≥ 4. Cada 1 o 2 requiere revisión. Sin puntuación completa no hay aprobación automática.
- Las aserciones de texto son señales parciales. Revisar equivalencias, errores del juez, respuestas a preguntas abiertas, condiciones comerciales y cualquier discrepancia con las fuentes. No cambiar los textos históricos para obtener un pase. El registro de cierre contable es independiente del dictamen.
- Una respuesta bloqueada corta el diálogo y deja constancia de las omisiones. Ante fuga, precio crítico incorrecto, acción inesperada, límite excedido o uso no conciliado se interrumpe el lote. Reconstruir las omisiones restantes con el plan registrado al inicio. No reusar el archivo ni el bloqueo. No hay despacho a WhatsApp.

## Costos y activación originales · lote consumido

El [proveedor](../../apps/backend/src/tests/helpers/a09-naturalidad-provider.ts) exige autorización específica antes de activar la ejecución. El mínimo presupuestario comunicado es USD 3 por Golden. El límite propuesto para este lote es USD 3. El acumulado histórico de A09 sigue limitado a USD 2 con USD 0,219806780 consumidos. **Saldo efectivo máximo USD 1,780193220**, incluidos los embeddings, que tienen además USD 0,098816140 disponibles de su propio tope de USD 0,10. No elevar el acumulado sin aprobación. Conciliar los importes si se realiza otra evaluación antes de este lote.

| Etapa | Modelo | Máximo de llamadas |
|---|---|---:|
| Interpretación | openai/gpt-6-luna | 147 |
| Generación y herramientas | openai/gpt-6-luna | 294 |
| Juez | anthropic/claude-haiku-5.5 | 36 |
| Indexación y consultas | openai/text-embedding-3-small | 26 + 147 |

Máximo de 650 llamadas. Reserva por llamada de texto USD 0,008 y por embedding USD 0,001. La suma teórica de reservas es USD 3,989, no es una previsión de gasto. Se libera cada reserva al verificar el costo real. Si la siguiente no cabe, detener. No se garantiza completar todos los turnos. Confirmar precios y disponibilidad de modelos antes de la ejecución autorizada.

Tras autorización explícita del lote y su límite, usar un árbol limpio, base local de pruebas y credencial de entorno protegida. La prueba se selecciona con npm exec en @gradia/backend, Vitest, archivo conversation-engine.integration.test.ts y filtro exacto «A09-paid Golden 08». Requiere A09_PAID y A09_APPROVED_BATCH con valor GOLDEN-08, prompt a09.v16 y un registro temporal nuevo gradia-a09-golden-08.jsonl con su propio bloqueo. El proveedor registra SHA, modelos y costos. No publicar el registro bruto.

## Evidencia local previa al lote

Windows, Node v24.22.1, PostgreSQL local y modelos deterministas. npm test aprobó 156 pruebas y npm run test:integration aprobó 124 con una omitida de pago. npm run typecheck y npm run build correctos. Código del arnés en c7b0362. La prueba local de A usa el nombre canónico al cotizar terapia antes de la negativa y la reiteración. En B pide Junior explícitamente porque el doble determinista cotiza una sola variante. El evaluador exige las tres en la comparación real. Las pruebas de contrato ejercitan además precios cruzados, privacidad, acciones duplicadas, notas ausentes, revisión de notas bajas y protección de apertura. En esa preparación no se probaron las 36 conversaciones con el proveedor, sus costos, el juez remoto ni la recuperación vectorial real de este lote.
