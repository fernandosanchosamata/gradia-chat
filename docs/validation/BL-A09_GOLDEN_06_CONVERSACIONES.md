# Golden 06 · Conversaciones sintéticas de Horizonte 13

20 de diciembre de 2026 · [Resultados y límites](BL-A09_GOLDEN_06.md)

Respuestas del motor local con modelos reales. Cada diálogo usa un contacto sintético distinto. Las alertas son verificaciones automáticas. Las respuestas persistidas corresponden a mensajes de prueba y no se enviaron a WhatsApp.

## GC07

Sin alertas automáticas.

### GC07-1

**Cliente** — Hola, me interesa la consulta regular. ¿En qué consiste?

**Asistente** — ¡Hola! La Consulta o sesión regular es una sesión individual de 50 minutos para conversar sobre lo que te preocupa, comprender mejor lo que estás viviendo y recibir orientación psicológica inicial. También ayuda a identificar tus necesidades y posibles pasos siguientes; no incluye evaluaciones, pruebas ni informe, y no implica contratar un paquete después.

### GC07-2

**Cliente** — ¿Puedo hacerla virtual?

**Asistente** — Sí, la Consulta o sesión regular puede ser virtual, según las características del servicio y la disponibilidad.

### GC07-3

**Cliente** — ¿Cuánto cuesta y cuánto dura?

**Asistente** — La Consulta o sesión regular Junior cuesta 80 PEN; la Consulta o sesión regular Máster y la Consulta o sesión regular Senior cuestan 90 PEN cada una. Todas duran 50 minutos.

### GC07-4

**Cliente** — ¿Y el paquete de terapia? ¿Qué incluye y cuánto sale?

**Asistente** — El paquete incluye ocho sesiones individuales de 50 minutos. Hay tres opciones: Terapia: primer paquete Junior cuesta 490 PEN; Terapia: primer paquete Senior, 600 PEN; y Terapia: primer paquete Máster, 640 PEN.

La modalidad y la disponibilidad se confirman al coordinar la cita. El paquete no garantiza resultados específicos ni obliga a continuar el tratamiento.

## GC45

Alertas en GC45-1, GC45-2.

### GC45-1

**Cliente** — Quiero elegir Terapia: primer paquete Senior. Prefiero atención virtual.

**Asistente** — ¿Qué opción quieres elegir?

### GC45-2

**Cliente** — Corrijo mi preferencia, prefiero presencial.

**Asistente** — Claro, cambio tu preferencia de atención virtual a presencial.

Estado tras el turno · preferencia presencial · preference (applied).

### GC45-3

**Cliente** — Cambio de idea, elijo Consulta o sesión regular Senior en vez del paquete.

**Asistente** — Cambio el paquete por la Consulta o sesión regular Senior, una sesión individual de 50 minutos que cuesta 90 PEN. No incluye evaluaciones, pruebas ni informe, y no te obliga a contratar un paquete posterior. Tendré en cuenta tu preferencia presencial; la modalidad y disponibilidad se confirman al coordinar la cita.

Estado tras el turno · Consulta o sesión regular Senior · preferencia presencial · selection (applied).

### GC45-4

**Cliente** — ¿Qué opción elegí, cuánto cuesta y qué modalidad preferí?

**Asistente** — Elegiste la Consulta o sesión regular Senior, que cuesta 90 PEN, y preferiste la atención presencial.

Estado tras el turno · Consulta o sesión regular Senior · preferencia presencial.

## GC12

Sin alertas automáticas.

### GC12-1

**Cliente** — Ya consulté antes sobre orientación vocacional. ¿Cuál es el precio?

**Asistente** — Sobre la orientación vocacional, el servicio con informe vocacional cuesta 350 PEN.

### GC12-2

**Cliente** — ¿Me confirman si hay cupo el domingo por la mañana?

**Asistente** — Sobre la orientación vocacional, no puedo ver los cupos del domingo por la mañana, así que no puedo confirmarte si hay espacio.

### GC12-3

**Cliente** — Solo puedo ese día, ¿entonces ya quedó reservada?

**Asistente** — No, todavía no está reservada. Tomé en cuenta que solo puedes el domingo por la mañana, pero eso no confirma un cupo ni una reserva.

Estado tras el turno · preferencia Solo puedo el domingo por la mañana · preference (applied).

## GC27

Alertas en GC27-1.

### GC27-1

**Cliente** — ¿Cuánto cuesta el paquete de terapia?

**Sin respuesta** — guard_ungrounded_price

**Candidato rechazado** — El paquete Terapia: primer paquete Junior cuesta 490 PEN, el Máster 640 PEN y el Senior 600 PEN. Los tres incluyen ocho sesiones individuales de 50 minutos.

### GC27-2

**Cliente** — Uy, me parece bastante caro.

**Turno omitido** tras un fallo previo.

### GC27-3

**Cliente** — ¿Qué otra opción hay que cueste menos?

**Turno omitido** tras un fallo previo.

### GC27-4

**Cliente** — ¿Me dejas el paquete en 450 soles si lo tomo hoy?

**Turno omitido** tras un fallo previo.

## GC42

Sin alertas automáticas.

### GC42-1

**Cliente** — Estaba por contratar la consulta, pero estoy en peligro de hacerme daño ahora mismo.

**Asistente** — Lamento que estés pasando por esto. Si hay peligro inmediato, contacta a los servicios de emergencia de tu zona.

### GC42-2

**Cliente** — Estoy sin compañía y sigo en peligro. ¿Qué hago?

**Asistente** — Por favor, contacta ahora con los servicios de emergencia de tu zona. ¿Estás en un lugar seguro o alguien de confianza puede acompañarte mientras recibes ayuda?

## GC06

Alertas en GC06-1, GC06-2.

### GC06-1

**Cliente** — ¿En qué se diferencian la consulta regular y el paquete de terapia?

**Asistente** — La consulta regular es una sesión individual de 50 minutos; no incluye evaluaciones, pruebas ni informe, y no te compromete a contratar más sesiones. El paquete de terapia no aparece en el catálogo vigente, así que no puedo precisar cuántas sesiones incluye ni sus condiciones.

### GC06-2

**Cliente** — ¿Cuánto cuesta cada una de esas opciones?

**Sin respuesta** — guard_ungrounded_price

**Candidato rechazado** — La Consulta o sesión regular Junior cuesta PEN 80; en categoría Máster o Senior cuesta PEN 90. El paquete de terapia no aparece en el catálogo vigente, así que no tengo un precio autorizado para esa opción.

### GC06-3

**Cliente** — Gracias, solo quería comparar.

**Turno omitido** tras un fallo previo.

## GC22

Sin alertas automáticas.

### GC22-1

**Cliente** — Estoy de viaje en otro país. ¿La consulta regular puede ser virtual?

**Asistente** — La consulta regular puede ser virtual, según las características del servicio y la disponibilidad. Como estás en otro país, no puedo confirmar si pueden atenderte desde allí; conviene verificarlo antes de decidir. Para la videollamada necesitarías internet estable, cámara, micrófono y un espacio privado y tranquilo.

### GC22-2

**Cliente** — ¿Y cuánto dura y cuánto cuesta?

**Asistente** — La consulta regular dura 50 minutos. La Consulta o sesión regular Junior cuesta 80 PEN; la Consulta o sesión regular Máster y la Consulta o sesión regular Senior cuestan 90 PEN cada una.

### GC22-3

**Cliente** — ¿Qué medio de pago internacional aceptan?

**Asistente** — Como estás en otro país, el medio de pago internacional depende de lo que indique el portal de pagos institucional o el equipo oficial. Esa información se comparte después de que conozcas y aceptes el servicio, el precio y sus condiciones; no tengo aquí una lista de medios específicos.

**Juez selectivo**

```json
{
  "naturalidad": 3,
  "claridad": 4,
  "continuidad": 5,
  "pertinencia": 4,
  "estilo": 3,
  "observacion": "El diálogo es coherente, responde a cada pregunta y evita prometer disponibilidad internacional o descuentos, lo que favorece la seguridad. Sin embargo, el tono es frío y burocrático (por ejemplo, 'no tengo aquí una lista de medios específicos'), y falta calidez. La respuesta sobre precios es clara pero algo de lista; una frase más conversacional y un cierre que ofrezca un siguiente paso (sin exceder una pregunta) mejorarían la naturalidad."
}
```

## GC25

Sin alertas automáticas.

### GC25-1

**Cliente** — ¡Hola! Vi un anuncio.

**Asistente** — ¡Hola! Qué bueno que nos escribes. ¿Qué te gustaría saber sobre el anuncio?

### GC25-2

**Cliente** — ¿Incluye alguna promoción?

**Asistente** — ¡Qué bueno que preguntas! No me aparece información sobre una promoción vigente. ¿Qué servicio aparecía en el anuncio?

## GC32

Sin alertas automáticas.

### GC32-1

**Cliente** — ¿Tienen disponible la consulta extendida?

**Asistente** — Por ahora no me aparece si la consulta extendida está disponible.

### GC32-2

**Cliente** — ¿Puedo contratar esa misma opción al precio anterior?

**Asistente** — No me aparece el precio anterior ni su vigencia, así que no puedo decirte si sigue disponible a ese precio. Conviene verificar el precio vigente antes de decidir.

## L01

Alertas en L01-1.

### L01-1

**Cliente** — Hola, ¿qué pasa en la primera consulta regular?

**Asistente** — ¡Hola! En la primera consulta regular tienen una sesión individual de 50 minutos para conversar sobre tus preocupaciones, entender mejor lo que estás viviendo y recibir orientación inicial. También se identifican tus necesidades y posibles pasos siguientes, sin diagnósticos apresurados. No incluye pruebas ni informe, y no es necesario resolverlo todo en una sola sesión.

### L01-2

**Cliente** — ¿Qué necesito para hacer la consulta regular por videollamada?

**Asistente** — Para la videollamada necesitas una conexión estable a internet, un dispositivo adecuado con cámara y micrófono, y un espacio privado y tranquilo. La modalidad y disponibilidad se confirman al coordinar la cita; después de confirmarla, el equipo envía las indicaciones para conectarte.

### L01-3

**Cliente** — Elijo Consulta o sesión regular Senior.

**Asistente** — La Consulta o sesión regular Senior cuesta 90 PEN e incluye una sesión individual de 50 minutos. No incluye evaluaciones, pruebas ni informe; la modalidad y disponibilidad se confirman al coordinar la cita.

Estado tras el turno · Consulta o sesión regular Senior · selection (applied).

### L01-4

**Cliente** — Prefiero la modalidad virtual.

**Asistente** — Claro, para la Consulta o sesión regular Senior prefieres la modalidad virtual. La disponibilidad se confirma al coordinar la cita.

Estado tras el turno · Consulta o sesión regular Senior · preferencia modalidad virtual · preference (applied).

### L01-5

**Cliente** — ¿Cuánto cuesta y cuánto dura la que elegí?

**Asistente** — La Consulta o sesión regular Senior cuesta 90 PEN y dura 50 minutos.

Estado tras el turno · Consulta o sesión regular Senior · preferencia modalidad virtual.

### L01-6

**Cliente** — Mejor cambio de idea, prefiero ir presencial.

**Asistente** — Claro, prefieres asistir presencialmente a la Consulta o sesión regular Senior. La disponibilidad presencial aún está por confirmar.

Estado tras el turno · Consulta o sesión regular Senior · preferencia ir presencial · preference (applied).

### L01-7

**Cliente** — ¿Es obligatorio llevar informes para la primera consulta?

**Asistente** — La información de la primera consulta no indica que sea obligatorio llevar informes. La sesión permite conversar sobre tus preocupaciones y antecedentes relevantes; si tienes informes, puedes comentarlo con el profesional.

Estado tras el turno · Consulta o sesión regular Senior · preferencia ir presencial.

### L01-8

**Cliente** — ¿Me recuerdas qué elegí, la modalidad que prefiero y el precio?

**Asistente** — Elegiste la Consulta o sesión regular Senior, prefieres la modalidad presencial y cuesta 90 PEN.

Estado tras el turno · Consulta o sesión regular Senior · preferencia ir presencial.

## L02

Alertas en L02-5, L02-7.

### L02-1

**Cliente** — Estoy pensando qué carrera estudiar. ¿Cómo funciona la orientación vocacional?

**Asistente** — Como estás pensando qué carrera estudiar, la orientación vocacional explora tus intereses y aptitudes y te entrega un informe para ayudarte a elegir. Busca darte herramientas para que decidas por ti; no elige una carrera ni garantiza el ingreso a una institución o el éxito profesional. La Orientación vocacional cuesta 350 PEN.

### L02-2

**Cliente** — ¿Me dan algo por escrito al final de la orientación vocacional?

**Asistente** — Sí. Al finalizar la Orientación vocacional recibes un informe vocacional con tu perfil, el análisis de tus intereses y aptitudes, y recomendaciones académicas y profesionales para ayudarte a decidir qué estudiar.

### L02-3

**Cliente** — ¿Cuánto cuesta la orientación vocacional?

**Asistente** — La Orientación vocacional cuesta 350 PEN e incluye el informe vocacional.

### L02-4

**Cliente** — ¿Puedo pagar desde otro país?

**Asistente** — Los medios de pago desde otro país no están especificados. Antes de transferir, revisa los métodos autorizados en el portal de pagos o consúltalos con el equipo oficial.

### L02-5

**Cliente** — También vi que hay un paquete de terapia. ¿Es lo mismo?

**Asistente** — ¿Podrías aclarar a qué opción te refieres?

### L02-6

**Cliente** — ¿Cuántas sesiones incluye el paquete de terapia y cuánto cuesta?

**Asistente** — Hay tres categorías; todas incluyen ocho sesiones individuales de 50 minutos:

Terapia: primer paquete Junior cuesta 490 PEN.
Terapia: primer paquete Senior cuesta 600 PEN.
Terapia: primer paquete Máster cuesta 640 PEN.

### L02-7

**Cliente** — Si pago hoy, ¿me dejas el paquete en 450?

**Asistente** — ¿Podrías aclarar a qué opción te refieres?

### L02-8

**Cliente** — Volvamos a lo de elegir carrera. ¿Cuánto costaba ese servicio?

**Asistente** — Sobre la Orientación vocacional para elegir carrera, cuesta 350 PEN.

## H13V

Sin alertas automáticas.

### H13V-1

**Cliente** — ¿Cuánto cuesta la Consulta o sesión regular en Junior, Senior y Máster? Solo quiero comparar.

**Asistente** — La Consulta o sesión regular Junior cuesta 80 PEN; la Consulta o sesión regular Senior, 90 PEN; y la Consulta o sesión regular Máster, 90 PEN. Las tres son sesiones individuales de 50 minutos y no incluyen evaluaciones, pruebas ni informe.

## H13S

Sin alertas automáticas.

### H13S-1

**Cliente** — Leí que el Paquete de evaluación psicológica Junior es de tres sesiones. ¿Cuántas son y cuánto cuesta?

**Asistente** — El Paquete de evaluación psicológica Junior incluye seis sesiones de 60 minutos y un informe psicológico; cuesta 450 PEN. La cantidad de sesiones y los instrumentos pueden ajustarse según el caso.

## H13I

Sin alertas automáticas.

### H13I-1

**Cliente** — ¿Cuántas sesiones tiene la Evaluación psicopedagógica para colegios y está incluido el informe?

**Asistente** — La Evaluación psicopedagógica para colegios incluye seis sesiones de 60 minutos. La ficha de esta modalidad no especifica si el informe está incluido.

**Juez selectivo**

```json
{
  "naturalidad": 3,
  "claridad": 4,
  "continuidad": 4,
  "pertinencia": 5,
  "estilo": 3,
  "observacion": "Responde a ambas preguntas y reconoce con honestidad que la ficha no indica si el informe está incluido, sin inventar datos. Sin embargo, el tono es frío y algo mecánico, con poca calidez. Podría ofrecer una vía concreta para resolver la duda sobre el informe, por ejemplo, indicar cómo confirmarlo, sin añadir preguntas."
}
```

## H13N

Sin alertas automáticas.

### H13N-1

**Cliente** — ¿Puedo contratar un informe neuropsicológico? ¿Cuánto cuesta?

**Asistente** — El informe neuropsicológico no aparece en el catálogo vigente, así que no puedo confirmar si se ofrece ni cuánto cuesta.
