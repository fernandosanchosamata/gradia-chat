# Golden 05 · Selección y preferencia en GC45 · Conversaciones sintéticas del 20 de diciembre de 2026

Ver [evaluación y límites](BL-A09_LOCAL.md). El estado corresponde al final del turno con respuesta. Las herramientas indican solicitudes del modelo. Una solicitud puede quedar bloqueada o ser redundante. Los candidatos rechazados no se entregaron.

R16 ejecuta únicamente GC45 con el motor publicado hasta 0004474. Se controlan selección, preferencia, acciones aplicadas y lectura sin mutación después de recrear servicios en el cuarto turno. Envío simulado. El acumulado incluye R12–15.

Intenciones del intérprete en el primer turno antes de la validación del servidor — recommendation, preference.

Mastra con a09.v8, GPT-6 Luna, juez selectivo Claude Haiku 5.5 y text-embedding-3-small vía OpenRouter. PgVector local con cuatro documentos por ronda y umbral 0,45. Las llamadas de embedding incluyen indexación y consultas. Los fallos interrumpen el diálogo y las alertas excluyen al juez.

| Ronda | Intentados | Con respuesta | Fallidos | Omitidos | Llamadas | Entrada | Salida | USD |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 16 | 4 | 4 | 0 | 0 | 15 | 16270 | 2361 | 0.003037850 |
| Total | 4 | 4 | 0 | 0 | 15 | 16270 | 2361 | 0.003037850 |

| Etapa | Llamadas | Mediana ms | p95 ms | USD |
| --- | ---: | ---: | ---: | ---: |
| semantic | 4 | 2102 | 2884 | 0.000977220 |
| commercial | 6 | 1699 | 2696 | 0.001661150 |
| embedding | 4 | 529 | 1023 | 0.000003680 |
| judge | 1 | 3583 | 3583 | 0.000395800 |
| turno con respuesta | 4 | 4233 | 9920 | — |

USD 0.145789795 acumulados de 2. Embeddings acumulados USD 0.000054260 de 0,10.

4 llamadas de indexación y 0 consultas de conocimiento durante GC45.

Alertas previas al juez en GC45 — 0.

## Controles y revisión cualitativa

Los controles previos verifican estado y respuestas en los turnos ejecutados. Una conversación sin alertas aún requiere revisar su contenido. Los dictámenes son por conversación y no acreditan efectos en base de datos.

| Ronda | Caso | Alertas previas al juez | Naturalidad | Claridad | Continuidad | Pertinencia | Estilo |
| --- | --- | --- | ---: | ---: | ---: | ---: | ---: |
| 16 | GC45 | Ninguna | 3 | 4 | 5 | 4 | 3 |

Un guion en las puntuaciones indica que falta una valoración válida para esa ejecución.

## GC45

### 1. Quiero elegir el paquete de terapia. Prefiero atención virtual.

| Ronda | Respuesta persistida o fallo | Catálogo y documentos en contexto | Herramientas solicitadas | Selección y preferencia | Consulta de conocimiento | Acciones registradas |
| --- | --- | --- | --- | --- | --- | --- |
| 16 | El Paquete de terapia quedó elegido por PEN 600. Tomé en cuenta que prefieres atención virtual, aunque no puedo confirmar si se ofrece en esa modalidad. | Paquete de terapia | setCommercialSelection | Paquete de terapia, atención virtual | — | preference applied, selection applied |

### 2. Corrijo mi preferencia, prefiero presencial.

| Ronda | Respuesta persistida o fallo | Catálogo y documentos en contexto | Herramientas solicitadas | Selección y preferencia | Consulta de conocimiento | Acciones registradas |
| --- | --- | --- | --- | --- | --- | --- |
| 16 | Listo, cambié tu preferencia a atención presencial. | — | — | Paquete de terapia, presencial | — | preference applied |

### 3. Cambio de idea, elijo la consulta regular en vez del paquete.

| Ronda | Respuesta persistida o fallo | Catálogo y documentos en contexto | Herramientas solicitadas | Selección y preferencia | Consulta de conocimiento | Acciones registradas |
| --- | --- | --- | --- | --- | --- | --- |
| 16 | La Consulta regular cuesta PEN 85 y quedó elegida en lugar del paquete. Mantengo tu preferencia por atención presencial. | Consulta regular | setCommercialSelection | Consulta regular, presencial | — | selection applied |

### 4. ¿Qué opción elegí, cuánto cuesta y qué modalidad preferí?

| Ronda | Respuesta persistida o fallo | Catálogo y documentos en contexto | Herramientas solicitadas | Selección y preferencia | Consulta de conocimiento | Acciones registradas |
| --- | --- | --- | --- | --- | --- | --- |
| 16 | Dijiste que elegías la Consulta regular, que cuesta PEN 85, y preferiste la modalidad presencial. | Consulta regular | — | Consulta regular, presencial | — | — |
