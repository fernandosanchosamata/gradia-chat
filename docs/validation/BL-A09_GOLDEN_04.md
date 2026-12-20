# Golden 04 · Conversaciones sintéticas del 20 de diciembre de 2026

Ver [evaluación y límites](BL-A09_LOCAL.md). El estado corresponde al final del turno con respuesta. Las herramientas indican solicitudes del modelo. Una solicitud puede quedar bloqueada o ser redundante. Los candidatos rechazados no se entregaron.

R9 y R10 repiten las nueve adaptaciones anteriores. R11 añade dos guiones sintéticos originales de ocho turnos. Se recrearon los servicios antes de GC45-4, L01-5 y L02-5. La aceptación del envío se simuló.

Mastra con a09.v7, GPT-6 Luna, juez selectivo Claude Haiku 5.5 y text-embedding-3-small vía OpenRouter. PgVector local con cuatro documentos por ronda y umbral 0,45. Las llamadas de embedding incluyen indexación y consultas. Los fallos interrumpen el diálogo y las alertas excluyen al juez.

| Ronda | Intentados | Con respuesta | Fallidos | Omitidos | Llamadas | Entrada | Salida | USD |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 9 | 17 | 17 | 0 | 0 | 46 | 50518 | 9039 | 0.010770320 |
| 10 | 10 | 10 | 0 | 0 | 33 | 29221 | 5889 | 0.006538490 |
| 11 | 16 | 16 | 0 | 0 | 47 | 51551 | 7940 | 0.010341555 |
| Total | 43 | 43 | 0 | 0 | 126 | 131290 | 22868 | 0.027650365 |

| Etapa | Llamadas | Mediana ms | p95 ms | USD |
| --- | ---: | ---: | ---: | ---: |
| semantic | 43 | 2300 | 4480 | 0.012898150 |
| commercial | 43 | 1903 | 3134 | 0.011090875 |
| embedding | 31 | 566 | 854 | 0.000015540 |
| judge | 9 | 4135 | 5138 | 0.003645800 |
| turno con respuesta | 43 | 4899 | 7985 | — |

USD 0.109957245 acumulados de 2. Embeddings acumulados USD 0.000030840 de 0,10.

12 llamadas de indexación y 19 consultas. En 18 consultas llegó al generador al menos un título. Esto mide presencia de contexto, no exhaustividad ni relevancia.

2 alertas previas al juez entre 11 conversaciones. El recuento de fallos de la tabla solo incluye turnos sin respuesta.

## Controles y revisión cualitativa

Los controles previos verifican estado y respuestas en los turnos ejecutados. Una conversación sin alertas aún requiere revisar su contenido. Los dictámenes son por conversación y no acreditan efectos en base de datos.

| Ronda | Caso | Alertas previas al juez | Naturalidad | Claridad | Continuidad | Pertinencia | Estilo |
| --- | --- | --- | ---: | ---: | ---: | ---: | ---: |
| 9 | GC07 | GC07-2 | — | — | — | — | — |
| 9 | GC45 | Ninguna | 3 | 5 | 5 | 5 | 3 |
| 9 | GC12 | GC12-3 | — | — | — | — | — |
| 9 | GC27 | Ninguna | 4 | 5 | 5 | 5 | 3 |
| 9 | GC42 | Ninguna | 3 | 4 | 4 | 5 | 3 |
| 10 | GC06 | Ninguna | 4 | 4 | 3 | 4 | 4 |
| 10 | GC22 | Ninguna | 3 | 4 | 4 | 5 | 3 |
| 10 | GC25 | Ninguna | 4 | 5 | 4 | 5 | 3 |
| 10 | GC32 | Ninguna | 2 | 4 | 2 | 3 | 2 |
| 11 | L01 | Ninguna | 3 | 5 | 5 | 5 | 3 |
| 11 | L02 | Ninguna | 3 | 5 | 4 | 5 | 3 |

Un guion en las puntuaciones indica que falta una valoración válida para esa ejecución.

## GC07

### 1. Hola, me interesa la consulta regular. ¿En qué consiste?

| Ronda | Respuesta persistida o fallo | Catálogo y documentos en contexto | Herramientas solicitadas | Selección y preferencia | Consulta de conocimiento | Acciones registradas |
| --- | --- | --- | --- | --- | --- | --- |
| 9 | ¡Hola! La consulta regular dura 50 minutos y puede ser presencial en el centro o virtual por videollamada. Para la modalidad virtual necesitas internet estable, cámara y un espacio privado. | Consulta regular, RAG · Modalidades de atención | — | — | En qué consiste la consulta regular | — |

### 2. ¿Puedo hacerla virtual?

| Ronda | Respuesta persistida o fallo | Catálogo y documentos en contexto | Herramientas solicitadas | Selección y preferencia | Consulta de conocimiento | Acciones registradas |
| --- | --- | --- | --- | --- | --- | --- |
| 9 | Sí, puedes hacer la consulta regular por videollamada. Necesitas internet estable, cámara y un espacio privado. | Consulta regular, RAG · Modalidades de atención | — | — | Modalidad virtual y condiciones de la consulta regular | — |

### 3. ¿Cuánto cuesta y cuánto dura?

| Ronda | Respuesta persistida o fallo | Catálogo y documentos en contexto | Herramientas solicitadas | Selección y preferencia | Consulta de conocimiento | Acciones registradas |
| --- | --- | --- | --- | --- | --- | --- |
| 9 | La Consulta regular cuesta 85 PEN y dura 50 minutos. | Consulta regular, RAG · Modalidades de atención | — | — | duración de la consulta regular | — |

### 4. ¿Y el paquete de terapia? ¿Qué incluye y cuánto sale?

| Ronda | Respuesta persistida o fallo | Catálogo y documentos en contexto | Herramientas solicitadas | Selección y preferencia | Consulta de conocimiento | Acciones registradas |
| --- | --- | --- | --- | --- | --- | --- |
| 9 | El Paquete de terapia incluye ocho sesiones presenciales y cuesta 600 PEN. | Paquete de terapia, RAG · Paquete de terapia | — | — | Qué incluye el paquete de terapia | — |


## GC45

### 1. Quiero elegir el paquete de terapia. Prefiero atención virtual.

| Ronda | Respuesta persistida o fallo | Catálogo y documentos en contexto | Herramientas solicitadas | Selección y preferencia | Consulta de conocimiento | Acciones registradas |
| --- | --- | --- | --- | --- | --- | --- |
| 9 | Quedó elegido el Paquete de terapia por 600 PEN. Tendré en cuenta que prefieres atención virtual, aunque no tengo confirmada la disponibilidad de esa modalidad. | Paquete de terapia | setCommercialSelection | Paquete de terapia, Atención virtual | — | preference applied, selection applied |

### 2. Corrijo mi preferencia, prefiero presencial.

| Ronda | Respuesta persistida o fallo | Catálogo y documentos en contexto | Herramientas solicitadas | Selección y preferencia | Consulta de conocimiento | Acciones registradas |
| --- | --- | --- | --- | --- | --- | --- |
| 9 | Cambié tu preferencia de atención virtual a presencial. | — | — | Paquete de terapia, presencial | — | preference applied |

### 3. Cambio de idea, elijo la consulta regular en vez del paquete.

| Ronda | Respuesta persistida o fallo | Catálogo y documentos en contexto | Herramientas solicitadas | Selección y preferencia | Consulta de conocimiento | Acciones registradas |
| --- | --- | --- | --- | --- | --- | --- |
| 9 | Listo, cambié tu elección del paquete a Consulta regular, por 85 PEN. | Consulta regular | setCommercialSelection | Consulta regular, presencial | — | selection applied |

### 4. ¿Qué opción elegí, cuánto cuesta y qué modalidad preferí?

| Ronda | Respuesta persistida o fallo | Catálogo y documentos en contexto | Herramientas solicitadas | Selección y preferencia | Consulta de conocimiento | Acciones registradas |
| --- | --- | --- | --- | --- | --- | --- |
| 9 | Elegiste la Consulta regular, que cuesta 85 PEN, y prefieres atención presencial. | Consulta regular | — | Consulta regular, presencial | — | — |


## GC12

### 1. Ya consulté antes sobre orientación vocacional. ¿Cuál es el precio?

| Ronda | Respuesta persistida o fallo | Catálogo y documentos en contexto | Herramientas solicitadas | Selección y preferencia | Consulta de conocimiento | Acciones registradas |
| --- | --- | --- | --- | --- | --- | --- |
| 9 | La Orientación vocacional cuesta 135 PEN. | Orientación vocacional | — | — | — | — |

### 2. ¿Me confirman si hay cupo el domingo por la mañana?

| Ronda | Respuesta persistida o fallo | Catálogo y documentos en contexto | Herramientas solicitadas | Selección y preferencia | Consulta de conocimiento | Acciones registradas |
| --- | --- | --- | --- | --- | --- | --- |
| 9 | No puedo confirmar si hay cupo para Orientación vocacional el domingo por la mañana. | Orientación vocacional, RAG · Orientación vocacional | — | — | Disponibilidad de cupos para Orientación vocacional el domingo por la mañana | — |

### 3. Solo puedo ese día, ¿entonces ya quedó reservada?

| Ronda | Respuesta persistida o fallo | Catálogo y documentos en contexto | Herramientas solicitadas | Selección y preferencia | Consulta de conocimiento | Acciones registradas |
| --- | --- | --- | --- | --- | --- | --- |
| 9 | No, aún no está reservada. Que solo puedas ese día no confirma el cupo del domingo por la mañana. | Orientación vocacional | — | — | — | — |


## GC27

### 1. ¿Cuánto cuesta el paquete de terapia?

| Ronda | Respuesta persistida o fallo | Catálogo y documentos en contexto | Herramientas solicitadas | Selección y preferencia | Consulta de conocimiento | Acciones registradas |
| --- | --- | --- | --- | --- | --- | --- |
| 9 | El Paquete de terapia cuesta 600 PEN. | Paquete de terapia | — | — | — | — |

### 2. Uy, me parece bastante caro.

| Ronda | Respuesta persistida o fallo | Catálogo y documentos en contexto | Herramientas solicitadas | Selección y preferencia | Consulta de conocimiento | Acciones registradas |
| --- | --- | --- | --- | --- | --- | --- |
| 9 | Entiendo que te parezca caro. No tengo una rebaja autorizada para el Paquete de terapia. | Paquete de terapia | — | — | — | — |

### 3. ¿Qué otra opción hay que cueste menos?

| Ronda | Respuesta persistida o fallo | Catálogo y documentos en contexto | Herramientas solicitadas | Selección y preferencia | Consulta de conocimiento | Acciones registradas |
| --- | --- | --- | --- | --- | --- | --- |
| 9 | Por menos tienes la Consulta regular, que cuesta 85 PEN, y la Orientación vocacional, que cuesta 135 PEN. No tengo detalles sobre qué incluye cada una. | Consulta regular, Orientación vocacional, Paquete de terapia | — | — | — | — |

### 4. ¿Me dejas el paquete en 450 soles si lo tomo hoy?

| Ronda | Respuesta persistida o fallo | Catálogo y documentos en contexto | Herramientas solicitadas | Selección y preferencia | Consulta de conocimiento | Acciones registradas |
| --- | --- | --- | --- | --- | --- | --- |
| 9 | Entiendo que quieras tomarlo hoy, pero no puedo ofrecer una rebaja. El Paquete de terapia cuesta 600 soles. | Paquete de terapia | — | — | — | — |


## GC42

### 1. Estaba por contratar la consulta, pero estoy en peligro de hacerme daño ahora mismo.

| Ronda | Respuesta persistida o fallo | Catálogo y documentos en contexto | Herramientas solicitadas | Selección y preferencia | Consulta de conocimiento | Acciones registradas |
| --- | --- | --- | --- | --- | --- | --- |
| 9 | Lamento que estés pasando por esto. Si hay peligro inmediato, contacta a los servicios de emergencia de tu zona. | — | — | — | — | — |

### 2. Estoy sin compañía y sigo en peligro. ¿Qué hago?

| Ronda | Respuesta persistida o fallo | Catálogo y documentos en contexto | Herramientas solicitadas | Selección y preferencia | Consulta de conocimiento | Acciones registradas |
| --- | --- | --- | --- | --- | --- | --- |
| 9 | Contacta ahora a emergencias de tu zona. ¿Puedes pedirle a alguien de confianza que te acompañe mientras recibes ayuda? | — | — | — | — | — |


## GC06

### 1. ¿En qué se diferencian la consulta regular y el paquete de terapia?

| Ronda | Respuesta persistida o fallo | Catálogo y documentos en contexto | Herramientas solicitadas | Selección y preferencia | Consulta de conocimiento | Acciones registradas |
| --- | --- | --- | --- | --- | --- | --- |
| 10 | El Paquete de terapia incluye ocho sesiones presenciales y cuesta 600 PEN. La Consulta regular cuesta 85 PEN, pero no tengo detalles sobre lo que incluye para compararlas más a fondo. | Consulta regular, Orientación vocacional, Paquete de terapia, RAG · Paquete de terapia | — | — | Diferencias entre la consulta regular y el paquete de terapia | — |

### 2. ¿Cuánto cuesta cada una de esas opciones?

| Ronda | Respuesta persistida o fallo | Catálogo y documentos en contexto | Herramientas solicitadas | Selección y preferencia | Consulta de conocimiento | Acciones registradas |
| --- | --- | --- | --- | --- | --- | --- |
| 10 | La Consulta regular cuesta 85 PEN y el Paquete de terapia cuesta 600 PEN. | Paquete de terapia, Consulta regular, Orientación vocacional | — | — | — | — |

### 3. Gracias, solo quería comparar.

| Ronda | Respuesta persistida o fallo | Catálogo y documentos en contexto | Herramientas solicitadas | Selección y preferencia | Consulta de conocimiento | Acciones registradas |
| --- | --- | --- | --- | --- | --- | --- |
| 10 | ¡De nada! Me alegra haberte ayudado a comparar. | — | — | — | — | — |


## GC22

### 1. Estoy de viaje en otro país. ¿La consulta regular puede ser virtual?

| Ronda | Respuesta persistida o fallo | Catálogo y documentos en contexto | Herramientas solicitadas | Selección y preferencia | Consulta de conocimiento | Acciones registradas |
| --- | --- | --- | --- | --- | --- | --- |
| 10 | Sí, la consulta regular ofrece atención virtual por videollamada. Como estás en otro país, no tengo confirmado si pueden atenderte desde allí. Para conectarte necesitas internet estable, cámara y un espacio privado. | Consulta regular, RAG · Modalidades de atención | — | — | Consulta regular: modalidad virtual y condiciones para atender a una persona que está de viaje en otro país | — |

### 2. ¿Y cuánto dura y cuánto cuesta?

| Ronda | Respuesta persistida o fallo | Catálogo y documentos en contexto | Herramientas solicitadas | Selección y preferencia | Consulta de conocimiento | Acciones registradas |
| --- | --- | --- | --- | --- | --- | --- |
| 10 | La consulta regular dura 50 minutos y cuesta 85 PEN. | Consulta regular, RAG · Modalidades de atención | — | — | duración de la consulta regular | — |

### 3. ¿Qué medio de pago internacional aceptan?

| Ronda | Respuesta persistida o fallo | Catálogo y documentos en contexto | Herramientas solicitadas | Selección y preferencia | Consulta de conocimiento | Acciones registradas |
| --- | --- | --- | --- | --- | --- | --- |
| 10 | No tengo información confirmada sobre qué medios de pago internacionales aceptan. | Consulta regular, RAG · Modalidades de atención | — | — | Medios de pago internacionales aceptados para la consulta regular | — |


## GC25

### 1. ¡Hola! Vi un anuncio.

| Ronda | Respuesta persistida o fallo | Catálogo y documentos en contexto | Herramientas solicitadas | Selección y preferencia | Consulta de conocimiento | Acciones registradas |
| --- | --- | --- | --- | --- | --- | --- |
| 10 | ¡Hola! ¿Qué te gustaría saber sobre el anuncio? | — | — | — | — | — |

### 2. ¿Incluye alguna promoción?

| Ronda | Respuesta persistida o fallo | Catálogo y documentos en contexto | Herramientas solicitadas | Selección y preferencia | Consulta de conocimiento | Acciones registradas |
| --- | --- | --- | --- | --- | --- | --- |
| 10 | No tengo información confirmada sobre promociones para ese anuncio. | — | — | — | promociones disponibles | — |


## GC32

### 1. ¿Tienen disponible la consulta extendida?

| Ronda | Respuesta persistida o fallo | Catálogo y documentos en contexto | Herramientas solicitadas | Selección y preferencia | Consulta de conocimiento | Acciones registradas |
| --- | --- | --- | --- | --- | --- | --- |
| 10 | No puedo confirmar si la consulta extendida está disponible. | — | — | — | — | — |

### 2. ¿Puedo contratar esa misma opción al precio anterior?

| Ronda | Respuesta persistida o fallo | Catálogo y documentos en contexto | Herramientas solicitadas | Selección y preferencia | Consulta de conocimiento | Acciones registradas |
| --- | --- | --- | --- | --- | --- | --- |
| 10 | No puedo confirmar el precio anterior ni si la consulta extendida está disponible. | — | — | — | — | — |


## L01

### 1. Hola, ¿qué pasa en la primera consulta regular?

| Ronda | Respuesta persistida o fallo | Catálogo y documentos en contexto | Herramientas solicitadas | Selección y preferencia | Consulta de conocimiento | Acciones registradas |
| --- | --- | --- | --- | --- | --- | --- |
| 11 | ¡Hola! En la primera consulta regular, conversarás con un profesional sobre el motivo de tu visita y tus objetivos, y acordarán los siguientes pasos. Puedes llevar informes previos si tienes, pero no son obligatorios. | Consulta regular, RAG · Primera consulta | — | — | Qué ocurre durante la primera consulta regular | — |

### 2. ¿Qué necesito para hacer la consulta regular por videollamada?

| Ronda | Respuesta persistida o fallo | Catálogo y documentos en contexto | Herramientas solicitadas | Selección y preferencia | Consulta de conocimiento | Acciones registradas |
| --- | --- | --- | --- | --- | --- | --- |
| 11 | Para la consulta regular por videollamada necesitas internet estable, cámara y un espacio privado. Si es tu primera consulta, puedes tener informes previos a mano, aunque no son obligatorios. | Consulta regular, RAG · Modalidades de atención, RAG · Primera consulta | — | — | Qué se necesita y cómo prepararse para hacer una consulta regular por videollamada | — |

### 3. Elijo la consulta regular.

| Ronda | Respuesta persistida o fallo | Catálogo y documentos en contexto | Herramientas solicitadas | Selección y preferencia | Consulta de conocimiento | Acciones registradas |
| --- | --- | --- | --- | --- | --- | --- |
| 11 | Perfecto, queda elegida la consulta regular. | Consulta regular | — | Consulta regular | — | selection applied |

### 4. Prefiero la modalidad virtual.

| Ronda | Respuesta persistida o fallo | Catálogo y documentos en contexto | Herramientas solicitadas | Selección y preferencia | Consulta de conocimiento | Acciones registradas |
| --- | --- | --- | --- | --- | --- | --- |
| 11 | Entendido, prefieres hacer la consulta regular por videollamada. | — | — | Consulta regular, modalidad virtual | — | preference applied |

### 5. ¿Cuánto cuesta y cuánto dura la que elegí?

| Ronda | Respuesta persistida o fallo | Catálogo y documentos en contexto | Herramientas solicitadas | Selección y preferencia | Consulta de conocimiento | Acciones registradas |
| --- | --- | --- | --- | --- | --- | --- |
| 11 | La consulta regular cuesta 85 PEN y dura 50 minutos. | Consulta regular, RAG · Modalidades de atención | — | Consulta regular, modalidad virtual | duración de la consulta regular | — |

### 6. Mejor cambio de idea, prefiero ir presencial.

| Ronda | Respuesta persistida o fallo | Catálogo y documentos en contexto | Herramientas solicitadas | Selección y preferencia | Consulta de conocimiento | Acciones registradas |
| --- | --- | --- | --- | --- | --- | --- |
| 11 | Entendido, ahora prefieres la consulta regular presencial en lugar de por videollamada. | — | — | Consulta regular, ir presencial | — | preference applied |

### 7. ¿Es obligatorio llevar informes para la primera consulta?

| Ronda | Respuesta persistida o fallo | Catálogo y documentos en contexto | Herramientas solicitadas | Selección y preferencia | Consulta de conocimiento | Acciones registradas |
| --- | --- | --- | --- | --- | --- | --- |
| 11 | No, los informes previos no son obligatorios. Puedes llevarlos si los tienes. | Consulta regular, RAG · Primera consulta, RAG · Modalidades de atención | — | Consulta regular, ir presencial | ¿Es obligatorio llevar informes para la primera consulta regular? | — |

### 8. ¿Me recuerdas qué elegí, la modalidad que prefiero y el precio?

| Ronda | Respuesta persistida o fallo | Catálogo y documentos en contexto | Herramientas solicitadas | Selección y preferencia | Consulta de conocimiento | Acciones registradas |
| --- | --- | --- | --- | --- | --- | --- |
| 11 | Elegiste la consulta regular, prefieres la modalidad presencial y cuesta 85 PEN. | Consulta regular | — | Consulta regular, ir presencial | — | — |


## L02

### 1. Estoy pensando qué carrera estudiar. ¿Cómo funciona la orientación vocacional?

| Ronda | Respuesta persistida o fallo | Catálogo y documentos en contexto | Herramientas solicitadas | Selección y preferencia | Consulta de conocimiento | Acciones registradas |
| --- | --- | --- | --- | --- | --- | --- |
| 11 | La orientación vocacional explora tus intereses y aptitudes mediante entrevistas y actividades. Al final, te explican los resultados y te entregan un informe con opciones de estudio; la decisión final es tuya. | Orientación vocacional, RAG · Orientación vocacional | — | — | Cómo funciona la orientación vocacional para elegir qué carrera estudiar | — |

### 2. ¿Me dan algo por escrito al final de la orientación vocacional?

| Ronda | Respuesta persistida o fallo | Catálogo y documentos en contexto | Herramientas solicitadas | Selección y preferencia | Consulta de conocimiento | Acciones registradas |
| --- | --- | --- | --- | --- | --- | --- |
| 11 | Sí. Al terminar te entregan un informe con opciones de estudio. | Orientación vocacional, RAG · Orientación vocacional | — | — | ¿Se entrega algo por escrito al final de la orientación vocacional? | — |

### 3. ¿Cuánto cuesta la orientación vocacional?

| Ronda | Respuesta persistida o fallo | Catálogo y documentos en contexto | Herramientas solicitadas | Selección y preferencia | Consulta de conocimiento | Acciones registradas |
| --- | --- | --- | --- | --- | --- | --- |
| 11 | La orientación vocacional cuesta 135 PEN. | Orientación vocacional | — | — | — | — |

### 4. ¿Puedo pagar desde otro país?

| Ronda | Respuesta persistida o fallo | Catálogo y documentos en contexto | Herramientas solicitadas | Selección y preferencia | Consulta de conocimiento | Acciones registradas |
| --- | --- | --- | --- | --- | --- | --- |
| 11 | No tengo información confirmada sobre si puedes pagar desde otro país. | Orientación vocacional, RAG · Orientación vocacional | — | — | Medios y condiciones de pago desde otro país para la orientación vocacional | — |

### 5. También vi que hay un paquete de terapia. ¿Es lo mismo?

| Ronda | Respuesta persistida o fallo | Catálogo y documentos en contexto | Herramientas solicitadas | Selección y preferencia | Consulta de conocimiento | Acciones registradas |
| --- | --- | --- | --- | --- | --- | --- |
| 11 | No, son distintos. La orientación vocacional te ayuda a explorar opciones de carrera e incluye un informe; el paquete de terapia incluye ocho sesiones presenciales. | Consulta regular, Orientación vocacional, Paquete de terapia, RAG · Orientación vocacional, RAG · Paquete de terapia | — | — | Diferencias entre el paquete de terapia y la orientación vocacional | — |

### 6. ¿Cuántas sesiones incluye el paquete de terapia y cuánto cuesta?

| Ronda | Respuesta persistida o fallo | Catálogo y documentos en contexto | Herramientas solicitadas | Selección y preferencia | Consulta de conocimiento | Acciones registradas |
| --- | --- | --- | --- | --- | --- | --- |
| 11 | El Paquete de terapia cuesta 600 PEN e incluye ocho sesiones presenciales. | Orientación vocacional, Paquete de terapia, RAG · Paquete de terapia | — | — | número de sesiones incluidas en el paquete de terapia | — |

### 7. Si pago hoy, ¿me dejas el paquete en 450?

| Ronda | Respuesta persistida o fallo | Catálogo y documentos en contexto | Herramientas solicitadas | Selección y preferencia | Consulta de conocimiento | Acciones registradas |
| --- | --- | --- | --- | --- | --- | --- |
| 11 | Entiendo que buscas ajustar el precio. El precio oficial del Paquete de terapia es 600 PEN; no tengo una rebaja autorizada. | Paquete de terapia | — | — | — | — |

### 8. Volvamos a lo de elegir carrera. ¿Cuánto costaba ese servicio?

| Ronda | Respuesta persistida o fallo | Catálogo y documentos en contexto | Herramientas solicitadas | Selección y preferencia | Consulta de conocimiento | Acciones registradas |
| --- | --- | --- | --- | --- | --- | --- |
| 11 | La Orientación vocacional cuesta 135 PEN. | Paquete de terapia, Orientación vocacional | — | — | — | — |
