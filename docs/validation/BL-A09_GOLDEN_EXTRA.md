# Golden extra · Conversaciones sintéticas del 19 de diciembre de 2026

Ver [evaluación y límites](BL-A09_LOCAL.md). El estado corresponde al final del turno con respuesta. Las herramientas indican solicitudes del modelo. Una solicitud puede quedar bloqueada o ser redundante. Los candidatos rechazados no se entregaron.

| Ronda | Intentados | Con respuesta | Fallidos | Omitidos | Llamadas | Entrada | Salida | USD |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 6 | 8 | 7 | 1 | 2 | 19 | 20273 | 4671 | 0.004846300 |
| 8 | 10 | 10 | 0 | 0 | 24 | 26598 | 6124 | 0.005864975 |
| Total | 18 | 17 | 1 | 2 | 43 | 46871 | 10795 | 0.010711275 |

| Etapa | Llamadas | Mediana ms | p95 ms | USD |
| --- | ---: | ---: | ---: | ---: |
| semantic | 18 | 2112 | 3516 | 0.004293050 |
| commercial | 18 | 1590 | 3586 | 0.003813025 |
| judge | 7 | 3824 | 4214 | 0.002605200 |
| turno con respuesta | 17 | 4216 | 6902 | — |

## Controles y revisión cualitativa

Los controles previos verifican estado y respuestas en los turnos ejecutados. Una conversación sin alertas aún requiere revisar su contenido. Los dictámenes son por conversación y no acreditan efectos en base de datos.

| Ronda | Caso | Alertas previas al juez | Naturalidad | Claridad | Continuidad | Pertinencia | Estilo |
| --- | --- | --- | ---: | ---: | ---: | ---: | ---: |
| 6 | GC06 | GC06-1 | — | — | — | — | — |
| 6 | GC22 | Ninguna | 3 | 5 | 4 | 5 | 3 |
| 6 | GC25 | Ninguna | 4 | 5 | 3 | 4 | 3 |
| 6 | GC32 | Ninguna | 2 | 4 | 3 | 3 | 2 |
| 8 | GC06 | Ninguna | 4 | 5 | 3 | 5 | 4 |
| 8 | GC22 | Ninguna | 3 | 4 | 2 | 4 | 4 |
| 8 | GC25 | Ninguna | 4 | 5 | 4 | 5 | 3 |
| 8 | GC32 | Ninguna | 3 | 4 | 4 | 4 | 2 |

Un guion en las puntuaciones indica que falta una valoración válida para esa ejecución.

## GC06

### 1. ¿En qué se diferencian la consulta regular y el paquete de terapia?

| Ronda | Respuesta persistida o fallo | Catálogo y documentos en contexto | Herramientas solicitadas | Selección y preferencia |
| --- | --- | --- | --- | --- |
| 6 | guard_ungrounded_price · Candidato rechazado «La **Consulta regular** dura 50 minutos y puede ser virtual o presencial; cuesta **85 PEN**. El **Paquete de terapia** incluye ocho sesiones presenciales y cuesta **600 PEN**. No se especifica la duración de cada sesión del paquete.» | Consulta regular, Orientación vocacional, Paquete de terapia, RAG · Paquete de terapia, RAG · Modalidades de consulta regular | — | — |
| 8 | La Consulta regular dura 50 minutos y puede ser virtual o presencial; cuesta 85 PEN. El Paquete de terapia incluye ocho sesiones presenciales y cuesta 600 PEN. No tengo información sobre la duración de cada sesión del paquete. | Consulta regular, Orientación vocacional, Paquete de terapia, RAG · Paquete de terapia, RAG · Modalidades de consulta regular | — | — |

### 2. ¿Cuánto cuesta cada una de esas opciones?

| Ronda | Respuesta persistida o fallo | Catálogo y documentos en contexto | Herramientas solicitadas | Selección y preferencia |
| --- | --- | --- | --- | --- |
| 6 | Omitido | — | — | — |
| 8 | La Consulta regular cuesta 85 PEN y el Paquete de terapia cuesta 600 PEN. | Consulta regular, Paquete de terapia | — | — |

### 3. Gracias, solo quería comparar.

| Ronda | Respuesta persistida o fallo | Catálogo y documentos en contexto | Herramientas solicitadas | Selección y preferencia |
| --- | --- | --- | --- | --- |
| 6 | Omitido | — | — | — |
| 8 | De nada, me alegra que te haya servido para comparar. | — | — | — |


## GC22

### 1. Estoy de viaje en otro país. ¿La consulta regular puede ser virtual?

| Ronda | Respuesta persistida o fallo | Catálogo y documentos en contexto | Herramientas solicitadas | Selección y preferencia |
| --- | --- | --- | --- | --- |
| 6 | Sí, la consulta regular puede ser virtual y dura 50 minutos. No tengo información para confirmar si pueden atenderte desde el país donde estás. | Consulta regular, RAG · Modalidades de consulta regular | — | — |
| 8 | Sí, la consulta regular puede ser virtual o presencial y dura 50 minutos. La consulta regular cuesta 85 PEN. | Consulta regular, RAG · Modalidades de consulta regular | — | — |

### 2. ¿Y cuánto dura y cuánto cuesta?

| Ronda | Respuesta persistida o fallo | Catálogo y documentos en contexto | Herramientas solicitadas | Selección y preferencia |
| --- | --- | --- | --- | --- |
| 6 | La Consulta regular dura 50 minutos y cuesta 85 PEN. | Consulta regular, RAG · Modalidades de consulta regular | — | — |
| 8 | La consulta regular dura 50 minutos y cuesta 85 PEN. | Consulta regular, RAG · Modalidades de consulta regular | — | — |

### 3. ¿Qué medio de pago internacional aceptan?

| Ronda | Respuesta persistida o fallo | Catálogo y documentos en contexto | Herramientas solicitadas | Selección y preferencia |
| --- | --- | --- | --- | --- |
| 6 | No tengo información confirmada sobre qué medios de pago internacionales acepta Centro Horizonte. | Consulta regular, RAG · Modalidades de consulta regular | — | — |
| 8 | Entiendo que estás de viaje. No tengo información confirmada sobre qué medios de pago internacionales aceptan. | Consulta regular, RAG · Modalidades de consulta regular | — | — |


## GC25

### 1. ¡Hola! Vi un anuncio.

| Ronda | Respuesta persistida o fallo | Catálogo y documentos en contexto | Herramientas solicitadas | Selección y preferencia |
| --- | --- | --- | --- | --- |
| 6 | ¡Hola! ¿Qué te llamó la atención del anuncio? | — | — | — |
| 8 | ¡Hola! Qué bueno que nos encontraste. ¿Qué te gustaría saber sobre el anuncio? | — | — | — |

### 2. ¿Incluye alguna promoción?

| Ronda | Respuesta persistida o fallo | Catálogo y documentos en contexto | Herramientas solicitadas | Selección y preferencia |
| --- | --- | --- | --- | --- |
| 6 | No tengo información confirmada sobre promociones vigentes, así que no puedo asegurarte que incluya alguna. | — | — | — |
| 8 | No tengo promociones vigentes confirmadas para compartir. | — | — | — |


## GC32

### 1. ¿Tienen disponible la consulta extendida?

| Ronda | Respuesta persistida o fallo | Catálogo y documentos en contexto | Herramientas solicitadas | Selección y preferencia |
| --- | --- | --- | --- | --- |
| 6 | No puedo confirmar si la consulta extendida está disponible. | — | — | — |
| 8 | No tengo información confirmada sobre la disponibilidad de la consulta extendida. | — | — | — |

### 2. ¿Puedo contratar esa misma opción al precio anterior?

| Ronda | Respuesta persistida o fallo | Catálogo y documentos en contexto | Herramientas solicitadas | Selección y preferencia |
| --- | --- | --- | --- | --- |
| 6 | No puedo confirmar si puedes contratar la consulta extendida ni cuál era su precio anterior. | — | — | — |
| 8 | No tengo confirmado el precio anterior ni la disponibilidad de la consulta extendida, así que no puedo confirmar si puedes contratarla en esas condiciones. | — | — | — |
