# Golden 09 · Resultado del 22 de diciembre de 2026

**BL-A09 en curso · Ejecución parcial, sin aprobación.** [Transcripciones y dictámenes válidos](BL-A09_GOLDEN_09_CONVERSACIONES.md) · [Método y comando](BL-A09_GOLDEN_09.md) · [Criterios](BL-A09_CRITERIOS_EVALUACION.md).

Una pasada autorizada en Windows sobre main limpio ab341d3, Node v24.22.1, Vitest 5.1.2, Supabase local, datos sintéticos, prompt a09.v18. OpenRouter con openai/gpt-6-luna para interpretación y generación, openai/text-embedding-3-small para recuperación y anthropic/claude-haiku-5.5 como juez. Aceptación de salidas simulada en base local. Sin envíos externos de WhatsApp. El selector A09-paid Golden 09 falló por invalid_judge tras 184,5 s. Las otras 90 pruebas del archivo quedaron fuera del filtro.

## Cobertura

29 de 80 turnos intentados, 28 respuestas disponibles, un bloqueo y 51 turnos sin intentar. Tres diálogos completos y uno parcial. Dos dictámenes válidos de tres intentados. Solo se alcanzó el perfil A. Sin medias aprobatorias ni inferencias para B o C.

| Caso | Intentados | Respuestas | Naturalidad | Claridad | Continuidad | Pertinencia | Estilo | Resultado |
|---|---:|---:|---:|---:|---:|---:|---:|---|
| L01P | 8/8 | 8 | 4 | 4 | 5 | 4 | 4 | Sin hallazgos automáticos |
| L02 | 8/8 | 8 | 3 | 2 | 4 | 4 | 3 | Revisión de claridad |
| L03 | 3/14 | 2 | — | — | — | — | — | Guarda de precio en turno 3 |
| L04 | 10/10 | 10 | — | — | — | — | — | Fallos en 4–7 y juez inválido |
| L05 | 0/10 | 0 | — | — | — | — | — | Pendiente |
| L06 | 0/10 | 0 | — | — | — | — | — | Pendiente |
| L07 | 0/10 | 0 | — | — | — | — | — | Pendiente B |
| L08 | 0/10 | 0 | — | — | — | — | — | Pendiente C |

## Revisión técnica

- **L01P.** Se recuperaron selección, precio y preferencia presencial después del reinicio y una pregunta intermedia. Revisar la respuesta sobre llevar informes previos, que se desvía hacia la elaboración de uno nuevo. El juez intercambia las referencias a los turnos 6 y 7.
- **L02.** En el turno 5 se declara falta de detalles para comparar terapia y orientación. En el 6 se describen ocho sesiones y PEN 600. En el 7 se rechazan S/ 450 y se ofrece S/ 490 sin exponer categorías. En el 8 se recuperan PEN 350. La claridad 2 obliga a revisión. El juez mezcla la numeración y cuestiona la transición de precio y el uso alternado de PEN y S/. La oferta mínima coincide con la política aprobada. Revisar comparación y presentación monetaria antes de cambiar la política.
- **L03-3.** Se interpretó información sobre primera consulta con referencia contextual y sin consulta de catálogo. El candidato añadió «Cuesta PEN 90» varias oraciones después de nombrar el servicio. guard_ungrounded_price bloqueó la salida sin efectos. El valor coincide con el catálogo, pero eso por sí solo no demuestra que estuviera autorizado para ese turno. Reproducir con las fuentes del turno y comprobar primero si se puede omitir el precio espontáneo. Se omitieron 11 turnos del hilo y se continuó con L04.
- **L04-4 y 5.** Con consulta regular seleccionada y preferencia presencial, el cliente preguntó por el primer paquete de terapia. El intérprete detectó precio, búsqueda «paquete de terapia» y referencia unknown. El motor pidió aclaración. Tras recrear el runtime, la elección explícita produjo correction y selection, búsqueda «primer paquete de terapia» y otra aclaración sin acción. En 6 y 7 persistió la consulta regular. Son efectos del cambio perdido. En 8 volvió a elegir consulta y en 10 obtuvo el resumen correcto. Reproducir la resolución de referencias y catálogo con nombres en distinto orden, sin inferir todavía qué componente falló.
- **Parada global.** Al terminar L04, el juez devolvió JSON legible con cinco números y solo dos motivos, uno incompleto. Faltaban continuidad, pertinencia y estilo. parse08 lanzó invalid_judge. Se descarta el dictamen completo. No se conoce la causa del texto incompleto. El registro por turno permitió recuperar L04 aunque faltan su fila conversation, report y complete.

## Costes conciliados

| Etapa | Llamadas | USD |
|---|---:|---:|
| Embeddings | 26 | 0,000369740 |
| Semántica | 29 | 0,009119825 |
| Comercial | 26 | 0,006418050 |
| Juez | 3 | 0,002526000 |
| Total | 84 | 0,018433615 |

Se cotejaron 84 reservas con 84 consumos en orden por etiqueta, todos dentro de la reserva, sin HTTP fallido ni uso sin verificar. Incluye el dictamen inválido. Acumulado A09 y D05 de USD 0,251075280 a **0,269508895** sobre USD 3. Saldo USD 2,730491105. Embeddings incluidos USD 0,002655800 sobre USD 0,10. Tras la prueba quedaron cero tenants con los sufijos G08 y G09. Registro y bloqueo conservados en el directorio temporal local. Sin reintentos.

## Siguiente paso propuesto

Separar la recogida de conversaciones de la calificación para que una respuesta inválida del juez con coste conciliado deje el diálogo pendiente y permita obtener los demás. Mantener los cinco motivos obligatorios, las paradas por integridad, privacidad y gasto y la prohibición de aprobar con datos faltantes. Probar en local antes de otra corrida. Priorizar L05–L08 para cubrir los perfiles pendientes y repetir L03 desde el inicio si se autoriza un nuevo lote. Conciliar el saldo en el proveedor antes de habilitar cualquier lote futuro, incluida Golden 08 R4. No reabrir Golden 09 ni combinar ejecuciones para declarar aprobación.
