# BL-A09 · Decisiones comerciales y validación de respuestas

2026-12-21 · Acuerdos del responsable tras el [dictamen §6](../validation/BL-A09_DICTAMEN_INDEPENDIENTE.md). Actualizan los pendientes de la [propuesta inicial](BL-A09_FASE_1_PROPUESTA.md). Describen comportamiento objetivo. La implementación, el esquema, los despliegues y los lotes pagados requieren autorización aparte.

## D-P2-1 y D-P2-2 · Precio y selección

Senses presenta el precio predeterminado. Si el cliente confirma el servicio cotizado y las variantes solo difieren en una categoría interna, con iguales condiciones y precio, la política de Senses prefiere la predeterminada (Senior en el ejemplo). La categoría queda fuera de la conversación. Cotizar por sí solo nunca registra una elección.

Ejemplo sintético. Senior y Master cuestan S/ 90 por 50 minutos. Ante «quiero esa consulta de S/ 90», registrar la predeterminada elegible. Propuesta mínima para BF-09 y RF-CAT-05: vincular la oferta comunicada a la referencia interna predeterminada y revalidarla al confirmar. Verificar cómo se representa esa preferencia en el catálogo antes de proponer cambios de esquema. Evitar seleccionar por el texto «Senior» o el orden de la consulta.

GradIA solicita aclaración ante diferencias públicas pendientes. Con camisetas roja y azul al mismo precio, preguntar por el color. Ocultar un atributo tampoco implica que las variantes sean intercambiables. Si falta la predeterminada o cambia la oferta, se propone conservar la selección anterior y resolver la ambigüedad sin revelar categorías.

## D-P2-3 · Qué puede conocer el cliente

El punto de partida son los datos comerciales aptos para publicación. Cada negocio puede restringirlos. Los secretos, identificadores técnicos y datos administrativos quedan protegidos siempre. Conservar las restricciones existentes, sin convertir descripciones internas en públicas automáticamente.

| Capa | Responsabilidad | Ejemplo de Senses |
|---|---|---|
| Configuración | El negocio determina qué atributos puede comunicar. | La categoría profesional es interna. |
| Contexto del modelo | El servidor proyecta solo datos públicos y comunica la regla en el perfil del turno bajo la base protegida común. | «Presenta el nombre comercial, duración y precio autorizado. Omite la clasificación profesional interna». |
| Salida | La guarda comprueba el texto con la política del tenant, incluso si el cliente escribió el término. | Bloquear una categoría privada en Senses y permitir la misma denominación pública en una tienda. |

Así se evita depender de que el modelo recuerde una prohibición. Verificar también descripciones, conocimiento, historial y colisiones de nombres públicos y privados. La [Fase 1 local §4](../validation/BL-A09_FASE_1_LOCAL.md) documenta límites de la cobertura actual.

## D-P3-1 y D-P3-2 · Mínimo y política configurable

Aprobada la alternativa B de D-P3-2. El negocio configura la conducta y las instrucciones orientan la redacción. Para Senses, ante solicitud explícita de rebaja, el servidor debe determinar el mínimo entre todas las variantes vigentes y elegibles del mismo servicio o paquete, moneda y condiciones solicitadas. Respetar permisos y evitar deducir el mínimo de una búsqueda parcial. Si ya se informó el mínimo, confirmarlo sin prometer ahorro. Si no se puede verificar, evitar afirmar que es el mínimo. Cotizar una alternativa del catálogo no concede una rebaja ni modifica la selección.

Ejemplo sintético tras cotizar S/ 90: «Tenemos una opción de S/ 80. Es el precio más bajo que podemos ofrecerte para esta consulta». Mantener el comportamiento conservador en negocios sin política habilitada. [Contrato y evidencia de Fase 2B](../validation/BL-A09_FASE_2B_LOCAL.md).

## D-P4-1 · Cómo verificar antes de enviar

En la ruta comercial local predomina A. El modelo redacta el candidato y [engine.ts](../../apps/backend/src/modules/conversation-engine/engine.ts) ejecuta [guardCandidateResponse](../../apps/backend/src/modules/conversation-engine/output-guard.ts) antes de guardar la respuesta. También existen textos fijos. La interpretación estructurada previa identifica intenciones. La guarda final recibe precios autorizados, términos y señales de acciones, entre otros datos. Carece de la pregunta completa y de una duración autorizada para contrastar.

Prueba directa con Node v24.22.1, sin proveedor. Usar la reproducción de Fase 1 §4 con oferta única Consulta de 90 PEN. Para «¿Cuánto cuesta y cuánto dura?» se supone una duración de referencia de 50 minutos, ajena al contexto actual de la guarda.

| Candidato sintético | Resultado actual | Resultado deseado |
|---|---|---|
| La consulta cuesta 90 PEN. | Permite | Falta responder la duración. |
| La consulta cuesta 90 PEN y dura 75 minutos. | Permite | Bloquear el dato incorrecto. |
| La consulta cuesta 120 PEN. | Bloquea | Mantener el bloqueo. |
| La consulta cuesta 90 PEN y dura 50 minutos. | Permite | Mantener la respuesta. |

**Decisión del responsable · Opción A reforzada.** Conservar la redacción libre y verificar antes de entregar. Investigar primero hasta dónde llegan las señales actuales sin añadir llamadas al modelo. La comparación con composición mínima deja de ser requisito. La decisión está tomada y la implementación sigue pendiente.

### Qué se puede reutilizar

- El [contrato semántico](../../apps/backend/src/modules/conversation-engine/semantic-schema.ts) distingue precio, descuento, disponibilidad y selección. Usar las intenciones aceptadas, referencias resueltas y ambigüedades para saber qué comprobar. Son indicios de la solicitud. La autoridad sobre los datos sigue en el servidor.
- En `engine.ts`, `makeGuardContext` ya reúne permisos, términos privados, precios de las ofertas del turno y acciones aplicadas. Probar si una pregunta de precio con oferta inequívoca recibe el importe y moneda correctos. Ante ambigüedad, reconocer una aclaración pertinente. Una lista parcial de ofertas nunca demuestra el mínimo.
- `information` agrupa preguntas distintas, como duración y modalidad. El motor recupera contenido y revisión de documentos pero la guarda solo recibe sus identificadores como valores privados. Detectar una intención o recuperar un documento no demuestra que se hayan contestado ambas preguntas. Contrastar atributos solo con evidencia pública inequívoca del mismo servicio y tenant. Si falta respaldo, indicar qué queda por confirmar. Medir qué casos siguen sin poder verificarse antes de ampliar la interpretación existente.

Comparar A actual y reforzada con los cuatro controles anteriores, las seis regresiones WP3 y preguntas múltiples con fuentes incompletas en ambos perfiles. Medir omisiones, datos incorrectos aceptados y respuestas válidas bloqueadas. Verificar que no aumenten las llamadas por turno ni se repitan acciones comerciales.

### Mejora futura condicionada · Fuera de la implementación actual

Solo si persisten errores relevantes medidos y resulta sencillo distinguir consultas críticas con señales existentes, evaluar un segundo LLM selectivo. Ejemplo candidato: una corrección de compra con varias referencias y una duda semántica que persiste tras los controles. Comprobar primero con casos etiquetados cuántos errores detectaría el criterio de selección y cuántas revisiones innecesarias activaría. Evitar otra llamada para clasificar el riesgo.

El revisor evaluaría cobertura y coherencia con evidencia pública autorizada del turno. No podría levantar bloqueos, aprobar precios, ejecutar acciones ni retrasar rutas urgentes. Exigir evaluación de beneficio, costo, latencia y autorización separada antes de implementarlo.

## D-P5-1 · Contraste aprobado

Ejecutar cuando se autorice la matriz T01–T17 con perfiles sintéticos A (servicios, español, PEN, categorías privadas, mínimo y preferencia configurada) y B (bicicletas, inglés, EUR, categorías públicas, rechazo y aclaración). Incluir moneda compartida y MXN como controles, con el mismo código y separación de datos, memoria y acciones. Golden 08 queda pendiente de autorización independiente.
