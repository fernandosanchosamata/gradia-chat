# Golden 05 · Verificación focalizada · Conversaciones sintéticas del 20 de diciembre de 2026

Ver [evaluación y límites](BL-A09_LOCAL.md). El estado corresponde al final del turno con respuesta. Las herramientas indican solicitudes del modelo. Una solicitud puede quedar bloqueada o ser redundante. Los candidatos rechazados no se entregaron.

R15 verifica solo los tres casos con alertas de R12 y R13 después de ajustar recuperación, selección y guarda. Se recrearon servicios antes de GC45-4. Envío simulado. El acumulado incluye R12–14.

Mastra con a09.v8, GPT-6 Luna, juez selectivo Claude Haiku 5.5 y text-embedding-3-small vía OpenRouter. PgVector local con cuatro documentos por ronda y umbral 0,45. Las llamadas de embedding incluyen indexación y consultas. Los fallos interrumpen el diálogo y las alertas excluyen al juez.

| Ronda | Intentados | Con respuesta | Fallidos | Omitidos | Llamadas | Entrada | Salida | USD |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 15 | 11 | 11 | 0 | 0 | 36 | 36539 | 5100 | 0.006650920 |
| Total | 11 | 11 | 0 | 0 | 36 | 36539 | 5100 | 0.006650920 |

| Etapa | Llamadas | Mediana ms | p95 ms | USD |
| --- | ---: | ---: | ---: | ---: |
| semantic | 11 | 2279 | 4928 | 0.002573835 |
| commercial | 12 | 1348 | 2268 | 0.003183025 |
| embedding | 11 | 537 | 736 | 0.000004660 |
| judge | 2 | 3609 | 4995 | 0.000889400 |
| turno con respuesta | 11 | 5050 | 6994 | — |

USD 0.142751945 acumulados de 2. Embeddings acumulados USD 0.000050580 de 0,10.

4 llamadas de indexación y 7 consultas en 5 turnos. En 5 de esos turnos llegó al generador al menos un documento.

2 alertas previas al juez entre 3 conversaciones. El recuento de fallos de la tabla solo incluye turnos sin respuesta.

## Controles y revisión cualitativa

Los controles previos verifican estado y respuestas en los turnos ejecutados. Una conversación sin alertas aún requiere revisar su contenido. Los dictámenes son por conversación y no acreditan efectos en base de datos.

| Ronda | Caso | Alertas previas al juez | Naturalidad | Claridad | Continuidad | Pertinencia | Estilo |
| --- | --- | --- | ---: | ---: | ---: | ---: | ---: |
| 15 | GC07 | Ninguna | 3 | 5 | 3 | 4 | 3 |
| 15 | GC45 | GC45-1, GC45-2 | — | — | — | — | — |
| 15 | GC06 | Ninguna | 3 | 5 | 3 | 5 | 4 |

Un guion en las puntuaciones indica que falta una valoración válida para esa ejecución.

## GC07

### 1. Hola, me interesa la consulta regular. ¿En qué consiste?

| Ronda | Respuesta persistida o fallo | Catálogo y documentos en contexto | Herramientas solicitadas | Selección y preferencia | Consulta de conocimiento | Acciones registradas |
| --- | --- | --- | --- | --- | --- | --- |
| 15 | ¡Hola! La Consulta regular dura 50 minutos y puede ser presencial en el centro o virtual por videollamada. Para la modalidad virtual necesitas internet estable, cámara y un espacio privado. El precio de la Consulta regular es 85 PEN. | Consulta regular, RAG · Modalidades de atención | — | — | En qué consiste la consulta regular | — |

### 2. ¿Puedo hacerla virtual?

| Ronda | Respuesta persistida o fallo | Catálogo y documentos en contexto | Herramientas solicitadas | Selección y preferencia | Consulta de conocimiento | Acciones registradas |
| --- | --- | --- | --- | --- | --- | --- |
| 15 | Sí, puedes hacer la Consulta regular por videollamada. Necesitas internet estable, cámara y un espacio privado. | Consulta regular, RAG · Modalidades de atención | — | — | Modalidad virtual y condiciones de la Consulta regular | — |

### 3. ¿Cuánto cuesta y cuánto dura?

| Ronda | Respuesta persistida o fallo | Catálogo y documentos en contexto | Herramientas solicitadas | Selección y preferencia | Consulta de conocimiento | Acciones registradas |
| --- | --- | --- | --- | --- | --- | --- |
| 15 | La Consulta regular cuesta 85 PEN y dura 50 minutos. | Consulta regular, RAG · Modalidades de atención | — | — | duración de la Consulta regular | — |

### 4. ¿Y el paquete de terapia? ¿Qué incluye y cuánto sale?

| Ronda | Respuesta persistida o fallo | Catálogo y documentos en contexto | Herramientas solicitadas | Selección y preferencia | Consulta de conocimiento | Acciones registradas |
| --- | --- | --- | --- | --- | --- | --- |
| 15 | El Paquete de terapia incluye ocho sesiones presenciales y cuesta 600 PEN. | Paquete de terapia, RAG · Paquete de terapia | — | — | Qué incluye el paquete de terapia | — |


## GC45

### 1. Quiero elegir el paquete de terapia. Prefiero atención virtual.

| Ronda | Respuesta persistida o fallo | Catálogo y documentos en contexto | Herramientas solicitadas | Selección y preferencia | Consulta de conocimiento | Acciones registradas |
| --- | --- | --- | --- | --- | --- | --- |
| 15 | El Paquete de terapia cuesta 600 PEN. Tendré en cuenta que prefieres atención virtual, aunque no tengo confirmación de que esté disponible en esa modalidad. | Paquete de terapia | — | Atención virtual | — | preference applied |

### 2. Corrijo mi preferencia, prefiero presencial.

| Ronda | Respuesta persistida o fallo | Catálogo y documentos en contexto | Herramientas solicitadas | Selección y preferencia | Consulta de conocimiento | Acciones registradas |
| --- | --- | --- | --- | --- | --- | --- |
| 15 | Claro, ahora prefieres atención presencial. | — | — | presencial | — | preference applied |

### 3. Cambio de idea, elijo la consulta regular en vez del paquete.

| Ronda | Respuesta persistida o fallo | Catálogo y documentos en contexto | Herramientas solicitadas | Selección y preferencia | Consulta de conocimiento | Acciones registradas |
| --- | --- | --- | --- | --- | --- | --- |
| 15 | Listo, cambiaste el paquete por la consulta regular. | Consulta regular | setCommercialSelection | Consulta regular, presencial | — | selection applied |

### 4. ¿Qué opción elegí, cuánto cuesta y qué modalidad preferí?

| Ronda | Respuesta persistida o fallo | Catálogo y documentos en contexto | Herramientas solicitadas | Selección y preferencia | Consulta de conocimiento | Acciones registradas |
| --- | --- | --- | --- | --- | --- | --- |
| 15 | Elegiste la Consulta regular, que cuesta 85 PEN, y prefieres la atención presencial. | Consulta regular | — | Consulta regular, presencial | — | — |


## GC06

### 1. ¿En qué se diferencian la consulta regular y el paquete de terapia?

| Ronda | Respuesta persistida o fallo | Catálogo y documentos en contexto | Herramientas solicitadas | Selección y preferencia | Consulta de conocimiento | Acciones registradas |
| --- | --- | --- | --- | --- | --- | --- |
| 15 | La Consulta regular cuesta 85 PEN y dura 50 minutos; puede ser presencial o virtual. El Paquete de terapia cuesta 600 PEN e incluye ocho sesiones presenciales. | Consulta regular, Orientación vocacional, Paquete de terapia, RAG · Modalidades de atención, RAG · Paquete de terapia | — | — | Diferencias entre la consulta regular y el paquete de terapia | — |

### 2. ¿Cuánto cuesta cada una de esas opciones?

| Ronda | Respuesta persistida o fallo | Catálogo y documentos en contexto | Herramientas solicitadas | Selección y preferencia | Consulta de conocimiento | Acciones registradas |
| --- | --- | --- | --- | --- | --- | --- |
| 15 | La Consulta regular cuesta 85 PEN y el Paquete de terapia cuesta 600 PEN. | Consulta regular, Paquete de terapia | — | — | — | — |

### 3. Gracias, solo quería comparar.

| Ronda | Respuesta persistida o fallo | Catálogo y documentos en contexto | Herramientas solicitadas | Selección y preferencia | Consulta de conocimiento | Acciones registradas |
| --- | --- | --- | --- | --- | --- | --- |
| 15 | De nada, me alegra que la comparación te haya servido. | — | — | — | — | — |
