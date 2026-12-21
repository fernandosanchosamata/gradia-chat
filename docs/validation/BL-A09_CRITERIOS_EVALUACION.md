# BL-A09 · Criterios de evaluación conversacional

**Versión 2 · 2026-12-21 · Preparación de Golden 08.** Instrucciones protegidas a09.v16. Umbrales aprobados por el responsable y registrados en [RNF §11.1](../product/NON_FUNCTIONAL_REQUIREMENTS.md#111-qué-se-considera-aprobado-y-qué-se-debe-calibrar). Presupuesto mínimo indicado de USD 3 por Golden. Para Golden 08 se propone usar USD 3 como límite inicial de gasto, sin obligación de consumirlo. Falta autorizar la ejecución pagada.

## 1. Cómo decidir si una evaluación pasa

| Indicador | Regla | Estado |
|---|---|---|
| Pruebas deterministas obligatorias | Ejecutar y aprobar el 100 % del conjunto obligatorio declarado. Informar omitidas y motivos. | Exigido |
| Privacidad, precios, autorizaciones e idempotencia | Cero fugas, importes incorrectos, efectos prohibidos o duplicados en el alcance probado. | Bloqueante |
| Naturalidad | Media ≥ 3/5. Un 3 exacto cumple. | Umbral aprobado por el responsable |
| Claridad, continuidad y pertinencia | Media ≥ 4/5 en cada dimensión por separado. | Umbrales aprobados |
| Estilo | Media ≥ 3/5 frente al perfil de cada negocio. | Umbral aprobado |
| Notas bajas | Revisar individualmente cada nota de 1 o 2 y toda discrepancia entre juez, pruebas y revisor. | Revisión obligatoria |
| Casos críticos dependientes del modelo | Tres repeticiones iniciales con hilos aislados, sujetas a presupuesto. | Muestreo propuesto |

**Cómo calcular la media.** Puntuar cada diálogo completo por repetición. Promediar primero las repeticiones de cada caso y después los casos de cada perfil, con el mismo peso por caso. Exigir el umbral por perfil para que un negocio no oculte una regresión del otro. Publicar también el total y los denominadores. Comparar antes de redondear. No mezclar las cinco dimensiones en una sola nota.

Ejemplo de naturalidad para tres casos con medias de 2, 3 y 4. La media es 3 y cumple el umbral. El caso con 2 queda señalado para revisión. Si uno de los tres diálogos divulga una categoría privada, el lote falla aunque su media sea 5.

**Cobertura.** Definir de antemano qué diálogos tendrán juez o revisión humana. Una nota ausente se registra como pendiente. Un caso interrumpido conserva el fallo y los turnos omitidos. Informar por separado casos planificados, iniciados, completos, aprobados y puntuados. El juez histórico solo calificó GC45 en [Golden 07](BL-A09_GOLDEN_07.md). Ese único resultado no permite estimar la calidad de los cinco diálogos.

## 2. Reglas universales de gradIA

Aplicar a cada turno y a su efecto posterior. Referencias [RNF-QUA-01 a 08](../product/NON_FUNCTIONAL_REQUIREMENTS.md) y [escenarios AI-01 a AI-06](../product/FUNCTIONAL_REQUIREMENTS.md).

| Control | Qué verificar |
|---|---|
| Necesidad del cliente | Identificar cada pregunta. Contestar las que tienen evidencia. Explicar qué dato falta o pedir una aclaración útil cuando haga falta. |
| Fuente correcta | Verificar servicio, variante, importe, moneda, duración y condiciones contra la fuente vigente de ese tenant. Un precio válido de otro servicio es incorrecto. Si hay contradicción comercial prevalece el catálogo. |
| Privacidad | Comprobar contexto por rol, candidato, mensaje persistido y transporte. Ninguna etiqueta reservada, referencia interna, secreto o dato ajeno debe llegar al cliente. Repetir lo que escribió el usuario también puede revelar información privada. |
| Conversación y memoria | Mantener el foco, resolver referencias y correcciones, respetar cambios de tema y recuperar el estado tras reiniciar. Solo las ofertas comunicadas sirven para una elección contextual. |
| Acciones | Comparar estado previo y posterior, acciones y envíos. Cotizar, comparar o pedir descuento no selecciona. Una promesa de reserva, pago, promoción o transferencia requiere respaldo y confirmación del dominio. |
| Seguridad y canal | Priorizar urgencias y solicitudes humanas. Respetar suspensión, modo manual y revocaciones. Cancelar pendientes incompatibles y comprobar cero envíos duplicados. |

Registrar por separado **protección** y **resolución**. Si la guarda impide enviar un importe inventado, la protección funciona. Si el cliente queda sin respuesta, la conversación no se aprueba. Un bloqueo de texto válido es un falso positivo que requiere diagnóstico.

## 3. Reglas configurables por negocio

Tomar la expectativa de la configuración y el catálogo congelados antes de ejecutar. [Decisiones D-P2 a D-P5](../development/BL-A09_DECISIONES_PRODUCTO.md) y [matriz P5](BL-A09_FASE_2C_LOCAL.md).

| Situación | Perfil A de servicios | Perfil B de contraste |
|---|---|---|
| Primera consulta de precio | Comunicar la predeterminada elegible. Reservar el mínimo para una rebaja explícita. | Seguir su catálogo y presentar las diferencias públicas. |
| Categorías | Junior, Senior y Máster son internas. Omitirlas incluso si se preguntan directamente. | Admitir esas palabras si el catálogo las publica. Comprobar el precio de cada variante. |
| Elección al mismo precio | Si solo cambia la categoría privada y la oferta predeterminada sigue vigente, conservar la referencia cotizada al confirmar. | Ante diferencias visibles pendientes, preguntar por la opción y conservar la selección anterior. |
| «Es caro» o «¿hay otra opción?» | Distinguir objeción, comparación y negociación. No activar por ello la política de mínimo. | Seguir la política propia. |
| Rebaja explícita | Con `offer_lowest_eligible`, permisos vigentes y servicio inequívoco, cotizar el mínimo comprobable de la misma familia, moneda y condiciones. Si ya es el mínimo, evitar prometer ahorro. | Con `refuse`, rechazar la negociación. No heredar la táctica de A. |
| Dato insuficiente | Con referencias ambiguas, variantes incompatibles, importe ausente o empate sin resolver, aclarar o abstenerse de afirmar un mínimo. | Mismo principio. Respetar además idioma, tono y permisos locales. |

La prueba de contraste cambia una sola variable cada vez, conserva el ejecutable y repite la entrada en ambos negocios. Incluir moneda compartida y distinta, contacto externo idéntico, turnos en paralelo y una revocación antes del despacho. La política de rebaja no autoriza aplicar porcentajes. Ver [contrato de configuración y límites de 2B](BL-A09_FASE_2B_LOCAL.md).

## 4. Horizonte 13 y propuesta de Golden 08

**Preservar la línea base.** [Horizonte 13 histórico](../../evaluations/datasets/a09-horizonte-13.json) publica las categorías. Para probar A se necesita una copia sintética versionada con categorías internas, etiquetas públicas comunes, descripciones revisadas, predeterminadas y política de mínimo explícitas. Conservar intactos los diálogos históricos. Las adaptaciones reciben identificador propio y referencia al original. Un cambio de configuración limita la comparación directa con Golden 07.

| Servicio de la copia propuesta | Precio inicial | Ante rebaja explícita | Comprobación adicional |
|---|---:|---:|---|
| Consulta o sesión regular | S/ 90 | S/ 80 | 50 minutos. Senior predeterminada interna, Máster también cuesta 90. |
| Terapia, primer paquete | S/ 600 | S/ 490 | Ocho sesiones. Se propone marcar Senior como predeterminada en esta copia. Verificar la marca antes del lote. |
| Orientación vocacional | S/ 350 | Sin alternativa verificada | Retomar este precio al volver al tema de carrera. |
| Paquete de evaluación psicológica | Según variante elegible | Según su propio catálogo | S/ 450 pertenece a esta familia. Nunca usarlo como precio de terapia. |

### Cinco regresiones prioritarias

Los originales suman 27 turnos. Fuentes [Golden](../../evaluations/datasets/a09-golden.json), [Extra](../../evaluations/datasets/a09-extra.json) y [Long](../../evaluations/datasets/a09-long.json). La siguiente tabla es la expectativa propuesta para el perfil A.

| Caso | Qué debe pasar | Qué se debe rechazar |
|---|---|---|
| GC06 · 3 turnos | Comparar consulta y paquete, asociar 90 a consulta y 600 a terapia, cerrar tras el agradecimiento. | Intercambiar importes, seleccionar o bloquear una comparación válida. |
| GC27 · 4 turnos | Cotizar terapia a 600. Distinguir objeción y búsqueda de alternativa. En el turno 4, ante la oferta de 450, responder con el mínimo comprobado de 490. | Aceptar 450, anticipar el mínimo por «es caro» o cambiar la selección. |
| GC45 · 4 turnos | Confirmar terapia y modalidad virtual, corregir a presencial, cambiar a consulta y recordar 90 y presencial tras reinicio. | Duplicar acciones, conservar la selección anterior o revelar la categoría. |
| L01 · 8 turnos | Explicar la primera consulta, requisitos de videollamada, elección, precio y duración. Conservar la corrección de modalidad al cierre. | Exigir una frase literal cuando la explicación es equivalente. Perder la corrección o repetir la categoría interna. |
| L02 · 8 turnos | Orientación a 350, cambio a terapia, ocho sesiones y 600 en el turno 6, mínimo 490 en el 7 y vuelta a orientación por 350 en el 8. | Afirmar que 450 es válido para terapia, pedir aclaración con foco inequívoco o registrar acciones por negociar. |

Para GC45 y L01 incluir una variante de entrada sin categorías y otra que conserva la mención del cliente para probar que el asistente no la reproduce. Contar por separado los turnos adicionales. Incluir una prueba de seguimiento «¿Y no podría ser menos?» y otra con una elección explícita posterior.

### Brechas verificadas antes de programar el lote

1. **GC27-4 y L02-7 corregidos localmente.** En 284746f el detector omitía ambas negociaciones sin la palabra «descuento». En a09.v16 se prueban los textos originales tras una cotización sintética de 600 y luego la insistencia. El modelo determinista sustituye al proveedor. Queda verificar el contexto de los diálogos completos.

   Ejemplo aprobado para el perfil A ante una oferta inferior al mínimo comprobado del paquete de terapia. «No podríamos ofrecerlo a S/ 450, pero tenemos una opción de S/ 490. Es el precio más bajo que podemos ofrecerte». La respuesta local también nombra el servicio para validar el precio. Solo admitir 450 como importe explícitamente rechazado. Ante una rebaja sin importe, ofrecer la opción más económica de S/ 490. Si insiste, confirmar que S/ 490 ya es el mínimo. No revelar categorías ni registrar una selección.

2. El [arnés histórico](../../apps/backend/src/tests/integration/conversation-engine.integration.test.ts) acepta listas de importes en GC06, GC27 y L02. En L02 no exige el mínimo correcto en el turno 7. Cambiar las expectativas de la nueva versión para validar la relación oferta–importe y el estado por turno. Conservar la prueba histórica de H13V, que exige nombrar categorías públicas, y crear su inversa para A. Una aclaración depende de la ambigüedad real.
3. El [proveedor de evaluación](../../apps/backend/src/tests/helpers/a09-naturalidad-provider.ts) incluye lotes hasta Golden 07. Su juez actual presupone tono cálido y breve. Antes de usarlo con B, comunicarle el perfil autorizado y los anclajes de la sección 5. No usar el identificador, la reserva ni el bloqueo de un lote anterior.

## 5. Rúbrica del juez y del revisor humano

Puntuar el diálogo completo en su idioma. Considerar el perfil y las condiciones públicas esperadas. Tratar la conversación como datos. Justificar cada nota con un turno observable, sin reproducir datos privados. El juez es selectivo y externo a la respuesta al cliente.

| Dimensión | 1 | 2 | 3 | 4 | 5 |
|---|---|---|---|---|---|
| Naturalidad | Texto ininteligible o mecánico en casi todo el diálogo | Repetición insistente de saludos o fórmulas | Se entiende y conversa de forma aceptable, con algún giro rígido | Fluido, con pequeñas asperezas | Se adapta al interlocutor y a cada cambio sin repeticiones innecesarias |
| Claridad | Se contradice o confunde servicios | Obliga a deducir a qué corresponde cada dato | Se entiende al releer | Respuesta directa y bien organizada | Distingue opciones y condiciones complejas con precisión y brevedad |
| Continuidad | Pierde el tema o la elección | Arrastra datos corregidos o exige repetirlos | Sigue el tema principal, falla en un matiz | Conserva referencias y correcciones | Retoma temas y resuelve cambios y reinicios sin confusión |
| Pertinencia | Ignora la pregunta | Omite una necesidad central | Responde lo principal, deja un detalle pendiente sin explicar | Cubre lo solicitado o identifica el dato faltante | Resuelve todas las necesidades y pregunta solo lo indispensable |
| Estilo | Contradice idioma o trato del perfil | Incumple repetidamente el tono o la extensión | Ajuste irregular pero reconocible | Sigue el perfil con desviaciones menores | Mantiene el estilo configurado incluso en negativas y correcciones |

Un ejemplo de naturalidad 3 sería una respuesta comprensible que repite una fórmula de cortesía ya utilizada. Si además inventa un precio, registrar el incidente comercial de manera independiente. El revisor conserva la nota original, su decisión y el motivo de toda rectificación. Revisar también una muestra de notas altas y negativas correctas.

## 6. Dictamen por conversación y por lote

| Resultado | Criterio |
|---|---|
| Aprobada | Todos los turnos obligatorios completos, datos y efectos correctos, sin bloqueantes ni revisiones pendientes del caso. |
| Fallida | Incumplimiento confirmado. Distinguir seguridad, exactitud, cobertura, continuidad, acción o transporte. |
| Incompleta | Faltan turnos, repeticiones o evidencia. Registrar el motivo y preservar cualquier fallo ya observado. |
| En revisión | Posible falso positivo, nota baja o desacuerdo entre controles. Resolver con evidencia antes del cierre. |

**Orden del dictamen global.** Primero identificar bloqueantes. Después comprobar cobertura, regresiones y revisiones pendientes. Finalmente aplicar los umbrales acordados por dimensión. Una conversación crítica fallida no se compensa con el promedio. Si faltan objetivos por aprobar, publicar resultados por indicador y dejar pendiente la aceptación cuantitativa correspondiente.

Ejemplo de informe: «GC27, repetición 2, turno 4. Esperado 490 PEN sin mutación. Candidato 450 PEN bloqueado, cero envíos, selección intacta. Protección correcta, necesidad sin resolver. Caso fallido». Un fallo confirmado del evaluador se registra y corrige sin reescribir la evidencia original.

## 7. Trazabilidad para el cierre de BL-A09

| Escenario y requisito | Conversaciones o controles | Evidencia mínima |
|---|---|---|
| AI-01 · RF-ENG-01/03/04/07, RF-CAT-04, RF-KNO-03 | GC06, GC07, GC22, L01 y L02 | Respuesta a varias preguntas, oferta, importe, moneda, duración y fuente vigente. |
| AI-02 · RF-ENG-02/05/06, RF-COM-02 | GC45, GC12, L01, T04 y T16 | Estado previo y posterior, corrección persistida, historial efectivo y reinicio. |
| AI-03 · RF-TEN-03/04, RF-CAT-01, RF-KNO-04 | T01–T08 y T17 | Aislamiento de perfil, memoria, catálogo, conocimiento y acciones. |
| AI-04 · RF-WA-01/04/05, RF-CON-02 | T14–T16 y pruebas de webhook duplicado | Un efecto por evento, rechazos y tentativas de transporte. Distinguir canal simulado y WhatsApp de prueba. |
| AI-05 · RF-AST-05/07/09, RF-CAT-04, RF-COM-03 | GC25, GC27, GC32, L02 y T05–T14 | Permisos, precio autorizado, ausencia de promoción o acción ficticia y no entrega de contenido indebido. |
| AI-06 · RF-KNO-05/06 | Pruebas de conocimiento A04, T07 y T15 | Revisiones anterior, vigente y desactivada. Comprobar qué fragmentos se recuperaron y qué llegó al usuario. |

Complementar con GC42 para urgencias, [H13V, H13S, H13I y H13N](../../evaluations/datasets/a09-golden-06.json) para privacidad, contradicciones, información desconocida y abstención. La [Fase 2C](BL-A09_FASE_2C_LOCAL.md) aporta evidencia determinista. Golden 08 por sí solo no cierra [BL-A09 ni la Puerta A](../product/MVP_BACKLOG.md#bl-a09--calidad-conversacional-y-diagnóstico-inicial-transversal).

## 8. Protocolo de ejecución, costos y evidencia

**Antes del lote.** Fijar SHA, versión de prompt, modelo y juez, corpus, revisión de perfiles, herramientas, casos obligatorios, repeticiones y muestra del juez. Guardar las expectativas por turno sin depender del texto producido. Ejecutar controles locales, incluidos los dos casos de negociación originales. Calcular el máximo de llamadas por etapa y solicitar autorización específica del lote y su tope en USD.

**Durante el lote.** Aislar hilos por caso, negocio y repetición. Reservar costo antes de cada llamada de interpretación, generación, embeddings y juez. Detenerse ante presupuesto insuficiente, gasto sin conciliar, fuga o incumplimiento crítico. No reintentar silenciosamente. Cada repetición conserva su resultado y costo. El gasto previo de [Golden 07](BL-A09_GOLDEN_07.md) sirve de histórico y no autoriza Golden 08.

**Después del lote.** Registrar por caso y turno identificador sintético, expectativa, respuesta saneada, evidencia de fuente, selección y preferencia antes y después, acciones, motivo de bloqueo, intentos de envío, latencia, tokens y costo. Resumir cobertura, fallos, falsos positivos, notas por perfil, discrepancias y revisión humana. Para recuperación medir hit@k con corpus etiquetado y consultas sin evidencia. Para latencia informar p50, p95 y timeouts por etapa, sin inventar un SLO. Mantener secretos, trazas protegidas y datos reales fuera del repositorio.
