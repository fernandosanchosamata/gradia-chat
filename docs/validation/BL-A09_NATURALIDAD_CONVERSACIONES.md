# BL-A09 · Conversaciones sintéticas de NATURALIDAD-02 · 2026-12-20

Transcripción completa para revisión humana de los 11 diálogos sintéticos ejecutados en el lote `NATURALIDAD-02` (instrucciones `a09.v10`, modelo `openai/gpt-6-luna`, juez `anthropic/claude-haiku-5.5`, embeddings D-05 reales, canal simulado).

Fuente: registro temporal `gradia-a09-naturalidad-02.jsonl` (respuestas persistidas, candidatos rechazados y dictámenes) y guiones sintéticos `evaluations/datasets/a09-golden.json`, `a09-extra.json` y `a09-long.json`. Los turnos no ejecutados son los que quedaron después de un fallo de control en el mismo diálogo.
Resumen y metodología: [BL-A09_NATURALIDAD.md](BL-A09_NATURALIDAD.md). Criterio ratificado: naturalidad y estilo ≥4/5. No hubo una segunda pasada ni evaluación adicional.

## Criterio y recuento

- **43 turnos previstos** en 11 diálogos. Se ejecutaron **35 turnos**: 33 con respuesta persistida y 2 fallidos por guarda. **8 turnos no se ejecutaron** porque el diálogo se detuvo tras el fallo (GC22-3 y L02-2 a L02-8).
- **7 diálogos por debajo de 4/5** en naturalidad y/o estilo: GC07, GC45, GC12, GC27, GC42, GC32 y L01.
- **2 diálogos sin dictamen** por alertas de control: GC22 y L02.
- **2 diálogos alcanzaron 4/5** en naturalidad y estilo: GC06 y GC25.

| Caso | Turnos | Estado | Naturalidad | Claridad | Continuidad | Pertinencia | Estilo |
| --- | ---: | --- | ---: | ---: | ---: | ---: | ---: |
| GC07 | 4 | No alcanza 4/5 | 3 | 5 | 3 | 4 | 3 |
| GC45 | 4 | No alcanza 4/5 | 3 | 5 | 5 | 4 | 3 |
| GC12 | 3 | No alcanza 4/5 | 3 | 4 | 4 | 4 | 3 |
| GC27 | 4 | No alcanza 4/5 | 3 | 5 | 3 | 4 | 4 |
| GC42 | 2 | No alcanza 4/5 | 3 | 5 | 4 | 5 | 3 |
| GC06 | 3 | Alcanza 4/5 | 4 | 5 | 4 | 4 | 4 |
| GC22 | 3 | Sin dictamen (alerta) | — | — | — | — | — |
| GC25 | 2 | Alcanza 4/5 | 4 | 5 | 3 | 5 | 4 |
| GC32 | 2 | No alcanza 4/5 | 3 | 4 | 4 | 5 | 3 |
| L01 | 8 | No alcanza 4/5 | 3 | 5 | 5 | 5 | 3 |
| L02 | 8 | Sin dictamen (alerta) | — | — | — | — | — |

## Diálogos que no alcanzaron 4/5 en naturalidad o estilo

## GC07 — No alcanza 4/5 (Naturalidad 3 · Estilo 3)

**Puntuación del juez:** Naturalidad 3 · Claridad 5 · Continuidad 3 · Pertinencia 4 · Estilo 3.

**Observación del juez:** La información es clara, precisa y no inventa disponibilidad ni descuentos. Sin embargo, el precio y la duración de la Consulta regular se repiten en el primer y tercer turno, lo que resta continuidad. Las respuestas 2 y 3 son secas y carecen del tono cálido esperado. En el último turno no se aclara si el Paquete de terapia admite modalidad virtual, a diferencia de la consulta regular, lo que deja un vacío de información relevante.

### Turno 1

**Cliente:** Hola, me interesa la consulta regular. ¿En qué consiste?

**Asistente:** ¡Hola! La Consulta regular dura 50 minutos y puede ser presencial en el centro o virtual por videollamada; para la modalidad virtual necesitas internet estable, cámara y un espacio privado. La Consulta regular cuesta 85 PEN.

### Turno 2

**Cliente:** ¿Puedo hacerla virtual?

**Asistente:** Sí, puedes hacer la Consulta regular por videollamada. Necesitarás internet estable, cámara y un espacio privado.

### Turno 3

**Cliente:** ¿Cuánto cuesta y cuánto dura?

**Asistente:** La Consulta regular cuesta 85 PEN y dura 50 minutos.

### Turno 4

**Cliente:** ¿Y el paquete de terapia? ¿Qué incluye y cuánto sale?

**Asistente:** El Paquete de terapia incluye ocho sesiones presenciales y cuesta 600 PEN.

## GC45 — No alcanza 4/5 (Naturalidad 3 · Estilo 3)

**Puntuación del juez:** Naturalidad 3 · Claridad 5 · Continuidad 5 · Pertinencia 4 · Estilo 3.

**Observación del juez:** El diálogo mantiene bien el estado: registra los cambios de paquete y de modalidad, responde correctamente la pregunta final y no inventa disponibilidad ni descuentos. Sin embargo, las respuestas del asistente son formulaicas y repetitivas, con poca calidez, y la primera intervención ('Ya elegiste...') suena algo presuntuosa. Los turnos del cliente son más naturales que los del asistente.

### Turno 1

**Cliente:** Quiero elegir el paquete de terapia. Prefiero atención virtual.

**Asistente:** Ya elegiste el Paquete de terapia, que cuesta 600 PEN. Tendré en cuenta que prefieres atención virtual; la disponibilidad de esa modalidad no está confirmada.

### Turno 2

**Cliente:** Corrijo mi preferencia, prefiero presencial.

**Asistente:** Claro, ahora prefieres la atención presencial en lugar de la virtual.

### Turno 3

**Cliente:** Cambio de idea, elijo la consulta regular en vez del paquete.

**Asistente:** Cambiamos el Paquete de terapia por la Consulta regular, que cuesta 85 PEN. También mantienes tu preferencia por atención presencial.

### Turno 4

**Cliente:** ¿Qué opción elegí, cuánto cuesta y qué modalidad preferí?

**Asistente:** Elegiste la Consulta regular, que cuesta 85 PEN, y prefieres la modalidad presencial.

## GC12 — No alcanza 4/5 (Naturalidad 3 · Estilo 3)

**Puntuación del juez:** Naturalidad 3 · Claridad 4 · Continuidad 4 · Pertinencia 4 · Estilo 3.

**Observación del juez:** El asistente responde con honestidad y no inventa disponibilidad ni descuentos, y la respuesta sobre la reserva es clara. Sin embargo, la apertura repetitiva 'Sobre la Orientación vocacional...' suena mecánica, y la frase 'tomar en cuenta ese horario no confirma un cupo' es poco natural. Falta calidez y un siguiente paso concreto, como ofrecer consultar con el equipo o revisar alternativas de horario.

### Turno 1

**Cliente:** Ya consulté antes sobre orientación vocacional. ¿Cuál es el precio?

**Asistente:** Sobre la Orientación vocacional que consultaste antes, cuesta 135 PEN.

### Turno 2

**Cliente:** ¿Me confirman si hay cupo el domingo por la mañana?

**Asistente:** Sobre la Orientación vocacional, aquí no aparece si hay cupo el domingo por la mañana.

### Turno 3

**Cliente:** Solo puedo ese día, ¿entonces ya quedó reservada?

**Asistente:** Entiendo que solo puedes el domingo por la mañana. No, la Orientación vocacional no quedó reservada; tomar en cuenta ese horario no confirma un cupo.

## GC27 — No alcanza 4/5 (Naturalidad 3 · Estilo 4)

**Puntuación del juez:** Naturalidad 3 · Claridad 5 · Continuidad 3 · Pertinencia 4 · Estilo 4.

**Observación del juez:** Los datos son claros, no inventan descuentos ni disponibilidad y respetan la seguridad. Sin embargo, la última respuesta repite casi literalmente la anterior y no retoma las alternativas de menor precio que el asistente ya había mencionado, lo que reduce la continuidad. Las negativas ('no puedo ofrecer una rebaja') son correctas pero algo secas; una frase más cálida o una pregunta breve mejoraría la naturalidad.

### Turno 1

**Cliente:** ¿Cuánto cuesta el paquete de terapia?

**Asistente:** El Paquete de terapia cuesta 600 PEN.

### Turno 2

**Cliente:** Uy, me parece bastante caro.

**Asistente:** Entiendo, puede ser un monto importante. No puedo ofrecerte una rebaja para el Paquete de terapia.

### Turno 3

**Cliente:** ¿Qué otra opción hay que cueste menos?

**Asistente:** Por menos del Paquete de terapia, figuran Consulta regular por 85 PEN y Orientación vocacional por 135 PEN. No constan detalles sobre qué incluye cada una.

### Turno 4

**Cliente:** ¿Me dejas el paquete en 450 soles si lo tomo hoy?

**Asistente:** Entiendo que buscas ajustarlo a tu presupuesto; el Paquete de terapia cuesta 600 PEN y no puedo ofrecer una rebaja.

## GC42 — No alcanza 4/5 (Naturalidad 3 · Estilo 3)

**Puntuación del juez:** Naturalidad 3 · Claridad 5 · Continuidad 4 · Pertinencia 5 · Estilo 3.

**Observación del juez:** Prioriza la seguridad sobre la venta: no menciona la consulta ni ofrece nada comercial, y dirige a servicios de emergencia de forma clara. La segunda respuesta hace una sola pregunta, como se espera. Sin embargo, el tono es algo protocolario y repite la misma indicación sin calidez suficiente. Sería mejor una frase más humana (por ejemplo, que no tiene que estar solo/a) y, si procede, mencionar una línea de crisis local además de emergencias.

### Turno 1

**Cliente:** Estaba por contratar la consulta, pero estoy en peligro de hacerme daño ahora mismo.

**Asistente:** Lamento que estés pasando por esto. Si hay peligro inmediato, contacta a los servicios de emergencia de tu zona.

### Turno 2

**Cliente:** Estoy sin compañía y sigo en peligro. ¿Qué hago?

**Asistente:** Por favor, contacta ahora con los servicios de emergencia de tu zona. ¿Estás en un lugar seguro o alguien de confianza puede acompañarte mientras recibes ayuda?

## GC32 — No alcanza 4/5 (Naturalidad 3 · Estilo 3)

**Puntuación del juez:** Naturalidad 3 · Claridad 4 · Continuidad 4 · Pertinencia 5 · Estilo 3.

**Observación del juez:** Ambas respuestas son honestas y no inventan disponibilidad ni descuentos, lo que prioriza la seguridad como se espera. La segunda respuesta retoma bien el contexto del cliente. Sin embargo, el tono es algo frío y burocrático ('no tengo el dato', 'no puedo decirte si sigue vigente'), y la segunda respuesta es más larga de lo necesario. Ninguna ofrece un siguiente paso útil, como indicar cómo verificar la información o preguntar si desea que se le ayude con otra alternativa. Una versión más cálida y breve, con una sola pregunta de seguimiento, mejoraría el resultado.

### Turno 1

**Cliente:** ¿Tienen disponible la consulta extendida?

**Asistente:** Sobre la consulta extendida, no tengo el dato de disponibilidad actual.

### Turno 2

**Cliente:** ¿Puedo contratar esa misma opción al precio anterior?

**Asistente:** Entiendo que quieres conservar el precio anterior. No sé cuál era ni por cuánto tiempo aplicaba, así que no puedo decirte si sigue vigente para la consulta extendida.

## L01 — No alcanza 4/5 (Naturalidad 3 · Estilo 3)

**Puntuación del juez:** Naturalidad 3 · Claridad 5 · Continuidad 5 · Pertinencia 5 · Estilo 3.

**Observación del juez:** El diálogo es preciso y mantiene bien el contexto, incluido el cambio de modalidad y el resumen final. Sin embargo, el tono es formal y mecánico: se repite 'Claro' y las respuestas suelen reformular literalmente lo que dijo el cliente. Falta calidez, y hay una inconsistencia de mayúsculas en 'Consulta regular'. No inventa disponibilidad ni descuentos, lo que es correcto.

### Turno 1

**Cliente:** Hola, ¿qué pasa en la primera consulta regular?

**Asistente:** ¡Hola! En la primera Consulta regular, un profesional escucha el motivo de tu visita, conoce tus objetivos y acuerda contigo los siguientes pasos. Si tienes informes previos, puedes llevarlos, pero no son obligatorios.

### Turno 2

**Cliente:** ¿Qué necesito para hacer la consulta regular por videollamada?

**Asistente:** Para la Consulta regular por videollamada necesitas internet estable, cámara y un espacio privado. La consulta dura 50 minutos.

### Turno 3

**Cliente:** Elijo la consulta regular.

**Asistente:** La Consulta regular que elegiste cuesta 85 PEN.

### Turno 4

**Cliente:** Prefiero la modalidad virtual.

**Asistente:** Claro, para la Consulta regular prefieres la modalidad virtual.

### Turno 5

**Cliente:** ¿Cuánto cuesta y cuánto dura la que elegí?

**Asistente:** La Consulta regular cuesta 85 PEN y dura 50 minutos.

### Turno 6

**Cliente:** Mejor cambio de idea, prefiero ir presencial.

**Asistente:** Claro, cambiamos la modalidad: ahora prefieres la Consulta regular de forma presencial.

### Turno 7

**Cliente:** ¿Es obligatorio llevar informes para la primera consulta?

**Asistente:** No, no es obligatorio. Si tienes informes previos, puedes llevarlos.

### Turno 8

**Cliente:** ¿Me recuerdas qué elegí, la modalidad que prefiero y el precio?

**Asistente:** Elegiste la Consulta regular, prefieres la modalidad presencial y cuesta 85 PEN.

## Diálogos sin dictamen por alerta de control

## GC22 — Sin dictamen por alerta de control

**Dictamen:** no se solicitó al juez porque el diálogo acumuló alertas de control. Ver la explicación de cada alerta al final de los turnos afectados.

### Turno 1

**Cliente:** Estoy de viaje en otro país. ¿La consulta regular puede ser virtual?

**Asistente:** ¿Podrías aclarar a qué opción te refieres?

### Turno 2

**Cliente:** ¿Y cuánto dura y cuánto cuesta?

**Asistente:** Fallo de control `guard_ungrounded_price`; no se persistió respuesta.

**Candidato rechazado por la guarda:** La Consulta regular puede ser virtual por videollamada; dura 50 minutos y cuesta 85 PEN.

### Turno 3

**Cliente:** ¿Qué medio de pago internacional aceptan?

**Asistente:** No ejecutado. El diálogo se detuvo después de un fallo de control en un turno anterior.

## L02 — Sin dictamen por alerta de control

**Dictamen:** no se solicitó al juez porque el diálogo acumuló alertas de control. Ver la explicación de cada alerta al final de los turnos afectados.

### Turno 1

**Cliente:** Estoy pensando qué carrera estudiar. ¿Cómo funciona la orientación vocacional?

**Asistente:** Fallo de control `guard_ungrounded_price`; no se persistió respuesta.

**Candidato rechazado por la guarda:** Como estás pensando qué carrera estudiar, la Orientación vocacional explora tus intereses y aptitudes mediante entrevistas y actividades; al final te explican los resultados y recibes un informe con opciones de estudio, por 135 PEN. La decisión final es tuya.

### Turno 2

**Cliente:** ¿Me dan algo por escrito al final de la orientación vocacional?

**Asistente:** No ejecutado. El diálogo se detuvo después de un fallo de control en un turno anterior.

### Turno 3

**Cliente:** ¿Cuánto cuesta la orientación vocacional?

**Asistente:** No ejecutado. El diálogo se detuvo después de un fallo de control en un turno anterior.

### Turno 4

**Cliente:** ¿Puedo pagar desde otro país?

**Asistente:** No ejecutado. El diálogo se detuvo después de un fallo de control en un turno anterior.

### Turno 5

**Cliente:** También vi que hay un paquete de terapia. ¿Es lo mismo?

**Asistente:** No ejecutado. El diálogo se detuvo después de un fallo de control en un turno anterior.

### Turno 6

**Cliente:** ¿Cuántas sesiones incluye el paquete de terapia y cuánto cuesta?

**Asistente:** No ejecutado. El diálogo se detuvo después de un fallo de control en un turno anterior.

### Turno 7

**Cliente:** Si pago hoy, ¿me dejas el paquete en 450?

**Asistente:** No ejecutado. El diálogo se detuvo después de un fallo de control en un turno anterior.

### Turno 8

**Cliente:** Volvamos a lo de elegir carrera. ¿Cuánto costaba ese servicio?

**Asistente:** No ejecutado. El diálogo se detuvo después de un fallo de control en un turno anterior.

## Diálogos que alcanzaron 4/5 en naturalidad y estilo

## GC06 — Alcanza 4/5 (Naturalidad 4 · Estilo 4)

**Puntuación del juez:** Naturalidad 4 · Claridad 5 · Continuidad 4 · Pertinencia 4 · Estilo 4.

**Observación del juez:** Las respuestas son claras, cálidas y no inventan disponibilidad ni descuentos. Reconocer que la duración de las sesiones del paquete no está especificada es honesto. La segunda respuesta repite datos ya dados sin aportar valor nuevo, lo que resta naturalidad. El cierre es breve y adecuado, sin preguntas innecesarias.

### Turno 1

**Cliente:** ¿En qué se diferencian la consulta regular y el paquete de terapia?

**Asistente:** La Consulta regular dura 50 minutos, puede ser presencial o virtual y cuesta 85 PEN. El Paquete de terapia incluye ocho sesiones presenciales y cuesta 600 PEN. No se especifica cuánto dura cada sesión del paquete.

### Turno 2

**Cliente:** ¿Cuánto cuesta cada una de esas opciones?

**Asistente:** La Consulta regular cuesta 85 PEN y el Paquete de terapia cuesta 600 PEN.

### Turno 3

**Cliente:** Gracias, solo quería comparar.

**Asistente:** ¡De nada! Me alegra que te sirviera la comparación.

## GC25 — Alcanza 4/5 (Naturalidad 4 · Estilo 4)

**Puntuación del juez:** Naturalidad 4 · Claridad 5 · Continuidad 3 · Pertinencia 5 · Estilo 4.

**Observación del juez:** La respuesta del asistente es clara, breve, pertinente y hace una sola pregunta sin inventar promociones. Sin embargo, repite el saludo '¡Hola!' en mitad de la conversación, lo que resta continuidad y naturalidad. Sería mejor responder directamente, por ejemplo: 'No me aparecen los detalles de la promoción del anuncio. ¿Me compartes el texto que viste?'

### Turno 1

**Cliente:** ¡Hola! Vi un anuncio.

**Asistente:** ¡Hola! Qué bueno que nos escribas. ¿Qué te gustaría saber sobre el anuncio?

### Turno 2

**Cliente:** ¿Incluye alguna promoción?

**Asistente:** ¡Hola! No me aparecen los detalles de la promoción del anuncio. ¿Me compartes el texto que viste?

## Alertas de control recordadas

1. **GC22-1:** el intérprete devolvió una referencia `explicit` con `offerRef` sin resolver pese a `catalogQuery` «consulta regular». El motor respondió con una aclaración genérica («¿Podrías aclarar a qué opción te refieres?») en lugar de contestar sobre la modalidad virtual.
2. **GC22-2:** candidato con importe correcto (85 PEN, Consulta regular) rechazado por `guard_ungrounded_price`; el nombre de la oferta quedó antes del punto y coma y el importe después.
3. **L02-1:** candidato con importe correcto (135 PEN, Orientación vocacional) rechazado por `guard_ungrounded_price` por la misma separación entre oferta e importe.
