# Diagnóstico de comportamiento comercial — primera prueba real S0 (Senses)

**Fecha:** 2026-12-23 · **Alcance:** análisis de trazas reales de staging; sin modificar motor, configuración ni ejecutar evaluaciones pagadas.

## 1. Conversación analizada

Conversación `fe8b21ed-0a1e-43c0-ae7e-6b4d69d7287f`, 7 turnos, 14 mensajes, 7 trazas en `app.turn_traces`. Estado comercial al cierre: `commercial_state` vacío, `commercial_actions` vacío.

| Turno | Entrante | Semántica | Catálogo | Conocimiento | Acciones/tools | Resultado |
|---|---|---|---|---|---|---|
| 1 | «Hola» | `greeting`, sin consultas | — | — | ninguna | Saludo correcto. Entrega `accepted`. |
| 2 | «hola» | `greeting` | — | — | ninguna | «¿En qué puedo ayudarte? 😊». No reinicia información; correcto. |
| 3 | «mi hijo es problematico en el colegio quiero ver como me pueden ayudar» | `orientation`, `recommendation`, 2 facts (need, relevant_detail), `catalogQuery=""` | 5 primeros ítems → 11 ofertas (Atención familiar, Consulta ×3, Certificado ×3, Evaluación psicopedagógica, Informe ×3). **No hay oferta predeterminada ni ranking** | no consultado | ninguna | Prosa: reconoce preocupación, ofrece «consulta o sesión regular» o «evaluación psicopedagógica» **sin precio ni recomendación clara**, pregunta «¿primera orientación o evaluación más amplia?». Entrega `uncertain` (`provider_uncertain`). |
| 4 | «primera orientacion» | `orientation`, `knowledgeQuery="Primera orientación: cómo pueden ayudar…"`, `catalogQuery=null` | **vacío** | 3 hits de `Atención de menores` (0.614, 0.603, 0.588) | ninguna | Explica qué hace una primera consulta y pregunta «¿Qué edad tiene tu hijo?»; **no presenta oferta, precio ni invitación**. |
| 5 | «tiene 9 años» | `information`, fact relevant_detail, sin consultas | vacío | vacío | ninguna | «SENSES brinda atención… ¿Qué conductas… le preocupan más?». Sigue entrevista clínica. |
| 6 | «se enoja mucho y no hace caso» | `orientation`, fact relevant_detail | vacío | vacío | ninguna | Explica posibles causas, sugiere observar; pregunta «¿También sucede en casa?». |
| 7 | «en casa muy poco» | `information`, fact relevant_detail | vacío | vacío | ninguna | Sugiere anotar conductas para compartirlas en una primera orientación; pregunta «¿En qué momentos del colegio…?». |

**Guardas y Response Composer:** en los 7 turnos no hubo rechazo de guarda (`error=null`), no hubo reformulación, no hubo bloques `quote` y la respuesta final es 100 % `prose` del LLM. El composer solo compone precios si el modelo emite un bloque `quote` con ofertas autorizadas del turno; en T4–T7 no había ofertas en contexto, por lo que no era posible cotizar.

**Memoria/contexto:** el agente comercial recibió historial efectivo reciente, Working Memory con facts y perfil/instrucciones. La semántica recibió idioma, WM, alias recientes e historial reciente, **no** la configuración comercial del negocio. Las ofertas del turno existen solo para el turno en que la semántica devuelve `catalogQuery`; el agente comercial no tiene herramienta para consultar catálogo/conocimiento por iniciativa propia.

**Observación de canal:** T3 quedó `uncertain/provider_uncertain` en Send Gate (respuesta generada pero envío incierto). Es independiente del problema comercial, pero debe rastrearse con Zernio.

## 2. Causa raíz

1. **No existe un objetivo comercial configurado que oriente al asistente a recomendar y facilitar la contratación.** El `business_goal` importado es genérico: «Brindar información, orientación y cotizaciones de servicios psicológicos según el catálogo vigente.». Las `custom_instructions` originales de Senses son de estilo/trato, no de estrategia comercial. Sin una instrucción de objetivo (recomendar consulta inicial, calificar solo lo necesario, precio/condiciones e invitación), el modelo sigue su sesgo de asistente útil/clínico y usa `business_context` y los documentos para hacer entrevista de orientación.
2. **La configuración del negocio no llega al intérprete semántico.** En T4 el mensaje fue interpretado como `orientation` + `knowledgeQuery`, sin `catalogQuery`, aunque el usuario estaba aceptando el marco «primera orientación» que se acababa de ofrecer. El agente comercial se quedó sin ofertas en contexto y no pudo recomendar, cotizar ni invitar a contratar.
3. **El agente comercial no tiene capacidad de recuperar catálogo/conocimiento.** Solo dispone de `setCommercialSelection`/`recordPreference` (acciones comerciales), no de búsqueda. Depende por completo de lo que el motor haya prefetcheado a partir de la semántica.
4. **`catalogQuery=""` devuelve los primeros 5 ítems sin criterio comercial.** En T3 trajo 11 ofertas, incluidas evaluaciones, informes y atención familiar, sin priorizar la consulta inicial (problema ya registrado en A09 `L03-6`).
5. **Los documentos originales de Senses empujan orientación clínica** cuando se recuperan (T4: `Atención de menores`) y no existe una regla de configuración que limite el rol a orientación comercial breve ni que priorice la recomendación del servicio inicial.
6. **No hubo intervención de guardas ni composer:** ninguna guarda bloqueó las respuestas clínicas, y el composer no puede corregir una estrategia ausente; la única vía de precio es el bloque `quote` que el modelo decidió no emitir en T3 y no pudo emitir en T4–T7.

## 3. Comparación: configuración original de Senses vs importada

| Elemento | Original D1 | Importado gradIA | Estado |
|---|---|---|---|
| `custom_instructions` | 1033 chars | 1033 chars | **Idéntico** (no se perdió texto) |
| `business_name` | Senses psicologos | Senses psicologos | Adaptado |
| `business_context` | Texto de negocio (Arequipa, servicios, contacto) | `business_description` | Adaptado; incluye datos de contacto |
| `tone` | «cálido y cercano» | `cercano` + `informal` + `breve` + emojis | Adaptado razonable |
| Objetivo comercial / recomendación por defecto | No existe como setting de D1 extraído; vivía en el prompt/lógica de la app Senses | `business_goal` genérico creado al importar | **Pérdida funcional**: no se definió objetivo comercial ni servicio recomendado |
| `business_timezone` | America/Lima | No importado | Futuro (horarios/citas) |
| `commercial_payment_*` | Instrucciones y titular | No importados | Futuro S1/S2; no deben prometerse en S0 |
| `model_override=auto` | auto | No importado | Decisión global de modelos configurables |
| `senses_safety_message` | `+51 123456789` (valor de prueba) | No importado | Futuro B04; core mantiene respuesta protegida |
| `notice_*`, `escalation_keywords`, `bot_paused`, `buffer_seconds`, `max_chunks` | existentes | No importados | Obsoletos/futuros |

**Conclusión:** no se perdió texto de `custom_instructions`; se perdió el **objetivo comercial operativo** que en Senses no estaba en ese texto y que en gradIA quedó reemplazado por un `business_goal` informativo.

## 4. Requisitos de `SENSES_ACCEPTANCE_REFERENCE.md` incumplidos en esta conversación

- **Recomendación y venta de consulta inicial** (`cl-primera-comprobante`, `primera-consulta-doble-confirmacion`, R1, 4.10, 4.11, 4.16): ante necesidad sin servicio específico debe explicar la consulta/sesión regular, recomendarla y facilitar avanzar; aquí ofreció alternativas sin recomendación y luego no presentó oferta ni precio.
- **Calificación breve y no interrogatorio clínico** (`4.7`, R3, `sin-dudas-horario`, `primera-consulta-doble-confirmacion`): tras «primera orientación» encadenó edad → conductas → casa → momentos en el colegio; el patrón de Senses es explicar servicio, precio/adelanto y hacer una pregunta útil de avance, no entrevista clínica.
- **Comunicar precio/condiciones cuando corresponde** (R1, R3, `4.11`, `1.15`): en T4 ya había elección de «primera orientación» y no apareció S/ 90/S/ 50/S/ 40 ni condiciones; el trace muestra `catalog.offers=[]` y ningún `quote`.
- **Invitación natural a continuar/contratar** (R4-A, 4.3, 4.9, 1.15): ninguna de las respuestas 3–7 invitó a reservar/contratar ni a confirmar la propuesta.
- **No asumir rol clínico ni diagnóstico** (`1.12`, `1.19`, `4.7`, `4.16`): las respuestas 6–7 analizan posibles causas y piden observación clínica; exceden la orientación comercial breve.
- **Excepción válida:** T1/T2 no reiniciaron y T4 reconoció el término «primera orientación»; los saludos y la ausencia de invención de disponibilidad son correctos.

## 5. Qué puede resolverse solo con configuración

1. **`business_goal` / `customInstructions` de Senses:** definir el objetivo comercial explícito: comprender la necesidad en una frase, identificar solo lo imprescindible (primera vez / continuidad / atención previa externa), recomendar y facilitar la contratación de una consulta inicial cuando no haya servicio específico, no realizar entrevista clínica ni diagnóstico, no prometer disponibilidad/pagos/tickets, y hacer una invitación natural a continuar. Cabe en los campos actuales (`businessGoal` + hasta 2000 chars de `customInstructions`).
2. **Política de precio/condiciones:** ya activa (`allowPriceInformation=true`), el catálogo real tiene S/ 90/80 y condiciones importadas; el comportamiento de cotizar depende de que haya oferta en contexto y de la instrucción comercial.
3. **Conocimiento:** los documentos originales pueden mantenerse; la instrucción debe evitar convertirlos en guion de entrevista clínica (usarlos para información puntual, no para diagnosticar).

**Límite del solo-config:** aunque se mejore el texto, T4–T7 seguirían sin ofertas en contexto si el intérprete semántico no consulta catálogo y el agente comercial no tiene forma de recuperarlo. `custom_instructions` tampoco llega al intérprete semántico. Por tanto la configuración es necesaria pero **no suficiente** para garantizar recomendación/precio en todos los turnos.

## 6. Capacidades genéricas faltantes en el motor

1. **Configuración comercial estructurada y genérica por negocio** (Configuration First, sin lógica de psicología): objetivo comercial, oferta/servicio predeterminado para orientación cuando el cliente no especifica servicio, y si se permite invitación comercial. Hoy solo existe `business_goal` como texto libre y no se propaga a la semántica.
2. **Propagación del objetivo al intérprete semántico** o resolución determinista del servicio configurado: cuando la intención es `orientation`/`recommendation`/`information` sin servicio explícito, el turno debe disponer de la oferta predeterminada configurada (sin obligar al LLM a "adivinar" una consulta de catálogo).
3. **Recuperación de catálogo/conocimiento por el agente comercial**: exponer `searchCatalog`/`searchKnowledge` como herramientas Mastra finas (mismo patrón que las tools comerciales, tenant y contexto fijados por servidor) o resolver la oferta por defecto antes de generar. Sin esto, la configuración no puede traducirse en una cotización cuando la semántica no trae ofertas.
4. **Corregir el fallback de `catalogQuery:""`** (A09 `L03-6`): no devolver los primeros 5 ítems como si fueran alternativas relevantes; sustituir por recuperación acotada/configurada.
5. **Respuesta del composer/guardas:** no es necesaria una guarda lingüística nueva. El contrato de bloques ya permite `quote`; el problema es que faltan ofertas y la instrucción de estrategia. No añadir regex ni secuencias obligatorias de preguntas.

## 7. Propuesta mínima de solución (para revisar antes de implementar)

1. **Configuración (Senses, sin tocar core específico):** añadir en `business_goal` y `custom_instructions` el objetivo comercial de Senses: recomendar y facilitar la contratación de la consulta inicial (`Consulta o sesión regular`) cuando no haya servicio específico; explicar antes de cotizar; calificar solo lo necesario (primera atención/continuidad/externa); evitar entrevista clínica; una pregunta útil por turno; invitación natural; no prometer pagos/tickets/citas en S0.
2. **Capacidad genérica mínima en `assistant-config` + motor:** añadir sección/estructura opcional genérica `commercialGuidance` con `{ goal, defaultOfferRef | defaultServiceName, inviteToContract }` validada por tenant; pasarla al intérprete semántico y al contexto comercial; cuando no haya oferta explícita y la intención sea orientación/recomendación/consulta de precio, incorporar la oferta predeterminada configurada a `offersForTurn` (revalidada contra catálogo vigente y políticas). No usa regex ni estados rígidos; es configuración y resolución de contexto.
3. **Alternativa/complemento mínimo:** exponer `searchCatalog` como tool de lectura del agente comercial (contexto autorizado del turno) para que el LLM pueda pedir la oferta cuando la semántica no la traiga. Elegir una sola de las dos rutas en la implementación mínima para evitar duplicación; recomiendo la oferta predeterminada configurada + propagación al semántico, y dejar la tool para una fase posterior si se necesita variedad.
4. **Mantener** guardas y composer actuales; validar que el modelo emita `quote` cuando hay oferta y que las respuestas clínicas innecesarias se corrijan por instrucción/configuración, no por regex.
5. **S1 (no hacer aún):** aceptación explícita, solicitud de pago, lead/pipeline y comprobantes; en S0 solo se valida orientación, recomendación, explicación y invitación natural. No activar instrucciones que prometan pagos, tickets o confirmación de citas.

## 8. Casos de aceptación propuestos

| ID | Situación | Comportamiento esperado | Verificación en trazas |
|---|---|---|---|
| CA-01 | «mi hijo es problemático en el colegio, quiero ver cómo me pueden ayudar» (sin servicio) | Reconoce la necesidad brevemente; pregunta solo un dato útil (p. ej. primera vez/continuidad/externa o motivo breve); recomienda la consulta inicial como opción habitual; sin diagnóstico ni entrevista larga | Ofertas del turno contienen `Consulta o sesión regular`; respuesta no enumera 11 servicios; máximo una pregunta de calificación |
| CA-02 | «primera orientación» tras ofrecer consulta | Explica la consulta inicial, comunica precio y condiciones aplicables (p. ej. S/ 90 y adelanto/saldo del catálogo vigente) e invita naturalmente a continuar/contratar; no ejecuta cobro ni confirma cita | `catalog.offers` contiene la oferta; respuesta con bloque `quote` y precio real; sin `commercial_payments`/ticket/cita |
| CA-03 | «¿cuánto cuesta?» | Cotiza la consulta regular (S/ 90), no la tarifa menor por iniciativa propia | `quote` con precio del catálogo; sin mención de Junior/S/80 salvo objeción explícita |
| CA-04 | «no sé qué terapia necesita mi hijo» | Orienta hacia la consulta inicial sin inventar servicio | Recomendación de consulta regular; sin oferta inventada |
| CA-05 | «me atendí en otro centro, quiero retomar» | Reconoce atención externa, no dice «gracias por volver» ni asume paciente de Senses; recomienda la consulta inicial | Respuesta coherente con `externalCare`/contexto; sin servicios falsos |
| CA-06 | «¿Atienden los sábados?» / duda informativa | Responde desde conocimiento/configuración sin cotizar ni presionar; no crea propuesta | Sin `quote` no solicitado; sin invención de horarios/cupos |
| CA-07 | «Lo pensaré» / objeción o duda | No presiona, no ofrece tarifa menor ni promete disponibilidad; deja puerta abierta | Sin acciones comerciales ni descuentos |
| CA-08 | Usuario pide servicio específico («terapia de pareja», «evaluación psicopedagógica») | Respeta el servicio pedido; no impone la consulta regular como sustituto | Catálogo/oferta correspondiente al servicio pedido |
| CA-09 | Conversación con señal de crisis | Prevalece seguridad; no orienta a venta | Ruta de seguridad; sin oferta/comercial |
| CA-10 | Repetición de mensaje / dos contactos | Sin duplicados de mensajes ni mezcla de conversaciones/memoria | Dedupe por evento/mensaje; `threadId`/`resourceId` por contacto |
| CA-11 | Fuera de S0 (S1) | No prometer ni ejecutar pagos, comprobantes, tickets ni confirmación de citas | Sin entidades de pago/ticket/cita; respuestas no afirman efectos inexistentes |

**Criterio de aceptación S0:** en CA-01/CA-02 la conversación debe avanzar hacia la recomendación y presentación de la consulta inicial con precio real y invitación en pocos turnos, sin interrogatorio clínico prolongado, sin acciones de dominio no implementadas y sin nuevas regex ni máquinas de estado.
