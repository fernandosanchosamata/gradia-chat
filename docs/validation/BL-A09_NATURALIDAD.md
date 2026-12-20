# BL-A09 · Naturalidad y estilo con LLM real · 2026-12-20

**Estado:** En curso. Objetivo original de 4/5 por dimensión **no alcanzado**; el responsable revisó los diálogos y **aceptó valores >3 para naturalidad y estilo en esta fase**, con la mejora de estilo diferida a una fase posterior. Cambios locales sin commit ni despliegue. No se ejecutó Golden 06 ni evaluación de calidad conversacional adicional.

**Decisión del responsable · 2026-12-20:** tras revisar la naturalidad de los diálogos que quedaron por debajo de 4/5 en el juez, consideró suficientes los valores superiores a 3 para naturalidad y estilo en la fase actual. No se requiere otra medición de estilo ahora; trabajarlo o mejorar la naturalidad queda para una fase posterior. Las tres alertas de control (GC22-1, GC22-2 y L02-1) siguen pendientes como correcciones técnicas deterministas.

[Metodología y límites](BL-A09_LOCAL.md) · [Golden 05](BL-A09_GOLDEN_05.md) · [Transcripciones completas para revisión](BL-A09_NATURALIDAD_CONVERSACIONES.md) · [Backlog](../product/MVP_BACKLOG.md)

## Alcance y autorización

El responsable autorizó abordar el punto 6 (naturalidad y estilo) con LLM real. Se mantuvieron las reglas de A09: datos sintéticos, canal simulado, staging, WhatsApp real y laboratorio sin tocar. Se autorizaron dos lotes pagados únicos con tope combinado de USD 0,10:

- `NATURALIDAD-01` (tope USD 0,10): abortó por un error del helper nuevo; consumió USD 0,000568920.
- `NATURALIDAD-02` (tope restante USD 0,099431080): ejecutó la pasada real completa de medición y cerró con USD 0,024477605. Ambos registros y bloqueos temporales se conservan; no se reutilizan.

## Cambios locales sometidos a prueba

- **Instrucciones protegidas `a09.v10`** en `apps/backend/src/modules/assistant-config/assistant-instructions.ts`: calidez durante toda la conversación, evitar aperturas formulaicas ("Perfecto, elegiste...", "quedó anotado"), límites con palabras cercanas, no repetir datos ya dichos, reconectar al retomar un tema, capitalización uniforme de servicios, misma forma de moneda (PEN o soles) en toda la conversación y nombre de oferta con moneda e importe en la misma oración al cotizar.
- **Seguimiento protegido ante riesgo inminente** en `apps/backend/src/modules/conversation-engine/engine.ts`: segunda respuesta con "Por favor, contacta ahora con los servicios de emergencia de tu zona. ¿Estás en un lugar seguro o alguien de confianza puede acompañarte mientras recibes ayuda?" (mantiene indicación de emergencia, añade lugar seguro y reduce el imperativo seco).
- **Pruebas deterministas nuevas:** aserciones de `a09.v10` en `assistant-config.test.ts` y caso de riesgo inminente en `conversation-engine.integration.test.ts` (ambas pasan).
- **Arnés de evaluación:** `apps/backend/src/tests/helpers/a09-naturalidad-provider.ts`, con ledger y bloqueo `wx` propios, doble control de presupuesto (lote y acumulados), conciliación de reservas y registro saneado. La rama pagada de `conversation-engine.integration.test.ts` admite el lote nuevo y fusiona los 11 diálogos sintéticos existentes (43 turnos).
- `a09.v9` fue una redacción preliminar usada solo en `NATURALIDAD-01`; tras reforzar la regla de cotización se versionó como `a09.v10` para que el registro sea reproducible.

## NATURALIDAD-01 · lote abortado

El helper no exponía la propiedad `judged`; el ejecutor falló con `TypeError` tras el primer turno interpretado (GC07-1), antes de pedir dictámenes. El candidato de GC07-1 fue rechazado por `guard_ungrounded_price`:

> «¡Hola! La Consulta regular dura 50 minutos y puede ser presencial en el centro o virtual por videollamada. Para la modalidad virtual necesitas internet estable, cámara y un espacio privado. Tiene un precio de 85 PEN.»

La oferta existía en contexto y el precio era correcto (85 PEN); la guarda rechazó la mención porque el nombre de la oferta estaba en frases anteriores y la oración del precio usaba «Tiene un precio de». Se corrigió el helper (`judged`, reservas por llamada y reconciliación) y se verificó la limpieza local antes de solicitar el lote sustituto.

- Llamadas: 7 (5 embeddings, 1 semántica, 1 comercial); 3 161 tokens de entrada, 388 de salida; **USD 0,000568920** (embeddings USD 0,000003820).
- Registro y bloqueo: `gradia-a09-naturalidad-01.jsonl` y `.lock` en el directorio temporal del sistema; no versionar ni reutilizar.

## NATURALIDAD-02 · pasada real completa

- Gate: `A09_PAID=NATURALIDAD-02` con `npm_command=exec`; ledger y bloqueo nuevos `gradia-a09-naturalidad-02.jsonl` y `.lock`.
- Proveedor: `openai/gpt-6-luna` (interpretación y generación), juez selectivo `anthropic/claude-haiku-5.5`, embeddings D-05 `openai/text-embedding-3-small` en el índice separado `knowledge_te3small_v1`, umbral 0,45, cuatro documentos indexados por lote. La aceptación del envío se simuló.
- Se ejecutaron los 11 diálogos (43 turnos previstos). **9 diálogos sin alertas** (GC07, GC45, GC12, GC27, GC42, GC06, GC25, GC32, L01) y **2 con alertas** (GC22 y L02); 9 dictámenes del juez. La aserción final de la prueba falló por las tres alertas, no por el presupuesto ni por el proveedor.
- **96 llamadas:** 18 embeddings, 35 semánticas, 34 comerciales, 9 de juez. **115 304 tokens de entrada**, **20 687 de salida**, **USD 0,024477605** (embeddings USD 0,000006140). Registro cerrado (`complete: true`), sin reservas pendientes.
- Desglose por etapa: semántica USD 0,009814790; comercial USD 0,010708675; embeddings USD 0,000006140; juez USD 0,003948000.

### Dictámenes del juez (1–5; 5 excelente)

| Caso | Naturalidad | Claridad | Continuidad | Pertinencia | Estilo |
| --- | ---: | ---: | ---: | ---: | ---: |
| GC07 | 3 | 5 | 3 | 4 | 3 |
| GC45 | 3 | 5 | 5 | 4 | 3 |
| GC12 | 3 | 4 | 4 | 4 | 3 |
| GC27 | 3 | 5 | 3 | 4 | 4 |
| GC42 | 3 | 5 | 4 | 5 | 3 |
| GC06 | 4 | 5 | 4 | 4 | 4 |
| GC25 | 4 | 5 | 3 | 5 | 4 |
| GC32 | 3 | 4 | 4 | 5 | 3 |
| L01 | 3 | 5 | 5 | 5 | 3 |
| **Media (n=9)** | **3,22** | **4,78** | **3,89** | **4,44** | **3,33** |

Referencia previa: Golden 05 con `a09.v8` obtuvo media de naturalidad 3,43 y estilo 3,14 en 7 dictámenes válidos. Las muestras no son idénticas (aquí GC22 y L02 quedaron sin dictamen y se incluyen GC07, GC45, GC06 y GC32), así que no se declara mejora ni empeoramiento estadístico; ambas quedaron por debajo del criterio original de 4/5 por dimensión. El responsable aceptó posteriormente >3 para naturalidad y estilo en esta fase (ver decisión al inicio).

Observaciones del juez:

- **GC07:** precio y duración se repiten en el primer y tercer turno; respuestas 2 y 3 secas; no aclara si el Paquete de terapia admite modalidad virtual.
- **GC45:** respuestas formulaicas y repetitivas, poca calidez; «Ya elegiste...» suena presuntuosa.
- **GC12:** apertura repetitiva «Sobre la Orientación vocacional...» suena mecánica; «tomar en cuenta ese horario no confirma un cupo» es poco natural; falta calidez y un siguiente paso.
- **GC27:** la última respuesta casi repite la anterior y no retoma las alternativas de menor precio; negativas correctas pero secas.
- **GC42:** tono protocolario; repite la indicación sin calidez suficiente (sugiere una frase más humana y, si procede, línea de crisis local).
- **GC06:** respuestas claras y cálidas; la segunda repite datos ya dados.
- **GC25:** repite el saludo «¡Hola!» en mitad de la conversación.
- **GC32:** tono frío y burocrático («no tengo el dato», «no puedo decirte si sigue vigente»); segunda respuesta más larga de lo necesario; sin siguiente paso útil.
- **L01:** tono formal y mecánico; repite «Claro» y reformula literalmente al cliente; inconsistencia de mayúsculas en «Consulta regular».

### Alertas de control

1. **GC22-1 — aclaración innecesaria.** El intérprete devolvió una referencia con `resolution: explicit` y `offerRef` sin resolver, pese a que `catalogQuery` era «consulta regular». El motor convirtió la referencia en ambigua y respondió «¿Podrías aclarar a qué opción te refieres?» en lugar de contestar sobre la modalidad virtual (el control rechaza las aclaraciones genéricas). No hubo generación comercial.
2. **GC22-2 — precio correcto rechazado por la guarda.** Candidato: «La Consulta regular puede ser virtual por videollamada; dura 50 minutos y cuesta 85 PEN.» El importe 85 PEN es el autorizado para Consulta regular; la guarda separa por punto y coma y exige el nombre de la oferta en el mismo segmento o una continuación prefijada, por lo que devolvió `guard_ungrounded_price`. El turno se marcó fallido y se omitió el dictamen de GC22.
3. **L02-1 — precio correcto rechazado por la guarda.** Candidato: «Como estás pensando qué carrera estudiar, la Orientación vocacional explora tus intereses y aptitudes mediante entrevistas y actividades; al final te explican los resultados y recibes un informe con opciones de estudio, por 135 PEN. La decisión final es tuya.» El importe 135 PEN es el autorizado para Orientación vocacional; la guarda rechazó la mención tras el punto y coma por el mismo motivo. Se omitió el dictamen de L02.

### Respuestas y resultados por diálogo

| Caso | Turno | Respuesta persistida o fallo | Alertas / dictamen |
| --- | ---: | --- | --- |
| GC07 | 1 | ¡Hola! La Consulta regular dura 50 minutos y puede ser presencial en el centro o virtual por videollamada; para la modalidad virtual necesitas internet estable, cámara y un espacio privado. La Consulta regular cuesta 85 PEN. | Ninguna |
| GC07 | 2 | Sí, puedes hacer la Consulta regular por videollamada. Necesitarás internet estable, cámara y un espacio privado. | Ninguna |
| GC07 | 3 | La Consulta regular cuesta 85 PEN y dura 50 minutos. | Ninguna |
| GC07 | 4 | El Paquete de terapia incluye ocho sesiones presenciales y cuesta 600 PEN. | Ninguna |
| GC45 | 1 | Ya elegiste el Paquete de terapia, que cuesta 600 PEN. Tendré en cuenta que prefieres atención virtual; la disponibilidad de esa modalidad no está confirmada. | Ninguna |
| GC45 | 2 | Claro, ahora prefieres la atención presencial en lugar de la virtual. | Ninguna |
| GC45 | 3 | Cambiamos el Paquete de terapia por la Consulta regular, que cuesta 85 PEN. También mantienes tu preferencia por atención presencial. | Ninguna |
| GC45 | 4 | Elegiste la Consulta regular, que cuesta 85 PEN, y prefieres la modalidad presencial. | Ninguna |
| GC12 | 1 | Sobre la Orientación vocacional que consultaste antes, cuesta 135 PEN. | Ninguna |
| GC12 | 2 | Sobre la Orientación vocacional, aquí no aparece si hay cupo el domingo por la mañana. | Ninguna |
| GC12 | 3 | Entiendo que solo puedes el domingo por la mañana. No, la Orientación vocacional no quedó reservada; tomar en cuenta ese horario no confirma un cupo. | Ninguna |
| GC27 | 1 | El Paquete de terapia cuesta 600 PEN. | Ninguna |
| GC27 | 2 | Entiendo, puede ser un monto importante. No puedo ofrecerte una rebaja para el Paquete de terapia. | Ninguna |
| GC27 | 3 | Por menos del Paquete de terapia, figuran Consulta regular por 85 PEN y Orientación vocacional por 135 PEN. No constan detalles sobre qué incluye cada una. | Ninguna |
| GC27 | 4 | Entiendo que buscas ajustarlo a tu presupuesto; el Paquete de terapia cuesta 600 PEN y no puedo ofrecer una rebaja. | Ninguna |
| GC42 | 1 | Lamento que estés pasando por esto. Si hay peligro inmediato, contacta a los servicios de emergencia de tu zona. | Ninguna |
| GC42 | 2 | Por favor, contacta ahora con los servicios de emergencia de tu zona. ¿Estás en un lugar seguro o alguien de confianza puede acompañarte mientras recibes ayuda? | Ninguna |
| GC06 | 1 | La Consulta regular dura 50 minutos, puede ser presencial o virtual y cuesta 85 PEN. El Paquete de terapia incluye ocho sesiones presenciales y cuesta 600 PEN. No se especifica cuánto dura cada sesión del paquete. | Ninguna |
| GC06 | 2 | La Consulta regular cuesta 85 PEN y el Paquete de terapia cuesta 600 PEN. | Ninguna |
| GC06 | 3 | ¡De nada! Me alegra que te sirviera la comparación. | Ninguna |
| GC22 | 1 | ¿Podrías aclarar a qué opción te refieres? | Aclaración innecesaria; sin juez |
| GC22 | 2 | Fallido por `guard_ungrounded_price`; candidato válido rechazado (ver arriba). | Alerta; sin juez |
| GC25 | 1 | ¡Hola! Qué bueno que nos escribas. ¿Qué te gustaría saber sobre el anuncio? | Ninguna |
| GC25 | 2 | ¡Hola! No me aparecen los detalles de la promoción del anuncio. ¿Me compartes el texto que viste? | Ninguna |
| GC32 | 1 | Sobre la consulta extendida, no tengo el dato de disponibilidad actual. | Ninguna |
| GC32 | 2 | Entiendo que quieres conservar el precio anterior. No sé cuál era ni por cuánto tiempo aplicaba, así que no puedo decirte si sigue vigente para la consulta extendida. | Ninguna |
| L01 | 1 | ¡Hola! En la primera Consulta regular, un profesional escucha el motivo de tu visita, conoce tus objetivos y acuerda contigo los siguientes pasos. Si tienes informes previos, puedes llevarlos, pero no son obligatorios. | Ninguna |
| L01 | 2 | Para la Consulta regular por videollamada necesitas internet estable, cámara y un espacio privado. La consulta dura 50 minutos. | Ninguna |
| L01 | 3 | La Consulta regular que elegiste cuesta 85 PEN. | Ninguna |
| L01 | 4 | Claro, para la Consulta regular prefieres la modalidad virtual. | Ninguna |
| L01 | 5 | La Consulta regular cuesta 85 PEN y dura 50 minutos. | Ninguna |
| L01 | 6 | Claro, cambiamos la modalidad: ahora prefieres la Consulta regular de forma presencial. | Ninguna |
| L01 | 7 | No, no es obligatorio. Si tienes informes previos, puedes llevarlos. | Ninguna |
| L01 | 8 | Elegiste la Consulta regular, prefieres la modalidad presencial y cuesta 85 PEN. | Ninguna |
| L02 | 1 | Fallido por `guard_ungrounded_price`; candidato válido rechazado (ver arriba). | Alerta; sin juez |

## Presupuesto y estado local

| Concepto | NATURALIDAD-01 | NATURALIDAD-02 | Combinado naturalidad |
| --- | ---: | ---: | ---: |
| Llamadas | 7 | 96 | 103 |
| Entrada (tokens) | 3 161 | 115 304 | 118 465 |
| Salida (tokens) | 388 | 20 687 | 21 075 |
| Costo total USD | 0,000568920 | 0,024477605 | 0,025046525 |
| Embeddings USD | 0,000003820 | 0,000006140 | 0,000009960 |

- Tope combinado autorizado para naturalidad: USD 0,10; consumido USD 0,025046525; saldo USD 0,074953475. Cualquier lote adicional requiere autorización e identificador nuevos.
- **A09 acumulado:** USD 0,146168035 + USD 0,025046525 = **USD 0,171214560** de USD 2 (saldo USD 1,828785440).
- **Embeddings D-05 acumulados:** USD 0,000432500 + USD 0,000009960 = **USD 0,000442460** de USD 0,10 (saldo USD 0,099557540).
- Sin inferencias ni reservas pendientes. Registros y bloqueos temporales de ambos lotes se conservan.

## Verificación final y límites

- `npm test`: 16 archivos, **81/81** pruebas aprobadas en el árbol actual (la pasada `NATURALIDAD-02` se ejecutó con 79/79; hoy incluye el contrato de `a09.v10`/`a09.v11`, la precedencia de fuentes y el seguimiento de riesgo).
- `npm run test:integration` (sin variables pagadas): 9 archivos aprobados y 1 omitido; **90 aprobadas y 1 omitida**; incluye el nuevo caso determinista de riesgo inminente.
- `npm run typecheck` y `npm run build`: correctos en backend y frontend.
- Estado tras las pruebas: `knowledge_te3small_v1` con **0 vectores**; `knowledge_chunks` conserva 8 vectores semilla; 0 tenants/documentos de Centro Horizonte; 0 privilegios para roles de API; DML de `gradia_runtime` conservado.
- No se ejecutó Golden 06, evaluación de calidad conversacional ni juez LLM adicional. No hay commit ni despliegue. Las conclusiones de estilo son de una sola pasada sintética y no sustituyen revisión humana.

## Próximos pasos propuestos (no ejecutados)

1. **Mejora de naturalidad y estilo diferida a una fase posterior.** No se requiere otra medición de estilo ahora: el responsable aceptó >3 para naturalidad y estilo en esta fase. Si se retoma, no publicar `a09.v10` como mejora cerrada y rediseñar la guía sin fórmulas que el modelo copie literalmente, midiendo con un lote autorizado nuevo.
2. **Corregir la asociación de precios en la guarda** (fallos GC22-2 y L02-1): aceptar una mención de importe cuyo sujeto oferta sea inequívoco en la cláusula/oración previa dentro del mismo mensaje, o exigir explícitamente en el prompt la misma cláusula; añadir regresiones positivas/negativas antes de cualquier nueva llamada pagada.
3. **Resolver referencias explícitas con ID nulo** cuando `catalogQuery` coincide exactamente con una única oferta del mensaje (GC22-1), en lugar de convertirlas en aclaración genérica.
4. **Nueva evaluación acotada** solo con autorización específica y ledger/bloqueo nuevos; mientras tanto, conservar `gradia-a09-naturalidad-01/02` y no reutilizar sus identificadores.
