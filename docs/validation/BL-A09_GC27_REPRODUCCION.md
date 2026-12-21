# GC27 · Paso 2 · Reproducción de la negociación sobre la oferta incorrecta

**2026-12-21 · Fallo reproducido en local.** Continuación del [diagnóstico de contexto](BL-A09_GC27_CONTEXTO.md) tras [Golden 08 R2](BL-A09_GOLDEN_08_R2.md). El código productivo de a09.v17 permanece intacto. Esta prueba describe el comportamiento observado para poder cambiarlo en una entrega posterior. Una aserción que reproduce el fallo no acredita que el negocio esté funcionando correctamente.

**Actualización posterior.** Las aserciones de caracterización originales se conservan en el commit 70d08b6. El [informe de los pasos 3 a 5](BL-A09_GC27_CORRECCIONES.md) contiene las expectativas y el filtro de pruebas actuales.

## Método

En [conversation-engine.integration.test.ts](../../apps/backend/src/tests/integration/conversation-engine.integration.test.ts) se reutilizan los mensajes en español de GC27, el perfil A de Golden 08 y las tres respuestas previas de R2. Los modelos se sustituyen por dobles de Mastra con salidas explícitas. El motor, el catálogo PostgreSQL, las guardas, la memoria del hilo y el control comercial se ejecutan localmente. El arnés simula la aceptación de cada mensaje previo. Se observan las invocaciones reales de getOffer y lowestEligible sin reemplazar su implementación.

Se compara la memoria antes y después de aceptar cada respuesta, el historial y los alias suministrados al intérprete, la oferta cuyo mínimo se consulta, la respuesta final y la ausencia de acciones. El registro histórico de R2 solo indica resolución contextual. Los alias de esta reproducción son entradas controladas. El experimento demuestra qué decisiones producen cada resultado, sin atribuir al modelo real un alias que no se registró.

## Estado observado en el recorrido de cuatro turnos

| Tras aceptar | currentItemRef | recentOfferRefs |
|---|---|---|
| 1. Cotización de terapia por S/600 | Vacío | Terapia |
| 2. Objeción con referencia contextual a terapia | Terapia | Terapia |
| 3. Alternativa de consulta por S/90 | Terapia | Consulta |

Antes de aceptar el turno 3, la lista reciente seguía apuntando a terapia. Al interpretar el turno 4 están presentes los seis mensajes anteriores. El intérprete recibe offer-1 y offer-2 sin nombres asociados en esa lista. La observación de las consultas al catálogo confirma que el primero identifica consulta y el segundo terapia. No hay una selección comercial previa.

## Doce escenarios de caracterización

Salvo donde se indica otra entrada, el cliente pide «¿Me dejas el paquete en 450 soles si lo tomo hoy?». Cada escenario usa un contacto e hilo nuevos. Las variantes de dos paquetes presentan evaluación psicológica a S/480 en lugar de la consulta en el tercer turno.

| Entrada controlada | Respuesta del motor | Evaluación para la corrección |
|---|---|---|
| Referencia contextual con offer-1 | Consulta S/80 | Reproduce el fallo de R2. |
| Referencia contextual con offer-2 | Aclaración | Resuelve terapia, pero no admite su referencia anterior para el mínimo. |
| Referencia contextual sin alias | Aclaración | Hay dos referencias. El sustantivo «paquete» permitiría contrastarlas. |
| Sin objeto de referencia | Consulta S/80 | El motor usa la única oferta reciente. |
| Sin el turno de objeción, referencia contextual sin alias | Consulta S/80 | El historial todavía contiene la cotización de terapia. currentItemRef está vacío y solo hay un alias. |
| catalogQuery recupera «paquete de terapia» | Aclaración | La frase completa no aparece en el mensaje actual. |
| Dos paquetes, ambigüedad declarada | Aclaración | Conservar esta protección. |
| Dos paquetes, offer-1 sin ambigüedad declarada | Evaluación S/450 | Se cotiza el segundo paquete sin resolver la ambigüedad. El importe coincide con la propuesta del cliente. |
| Se solicita explícitamente rebaja para consulta | Consulta S/80 | Correcto. |
| Se solicita explícitamente rebaja para terapia | Terapia S/490 | Correcto. |
| Referencia reciente caducada por cambio de precio | Aclaración | Sin cálculo de mínimo. |
| Referencia explícita perteneciente a otro tenant | Aclaración | Sin cálculo de mínimo. |

En los doce escenarios no se registraron acciones ni selección. Se distingue entre una referencia contextual cuyo alias es nulo y una lista vacía de referencias. Con dos ofertas en memoria, esas dos formas de salida semántica hoy producen decisiones diferentes.

## Decisión recomendada

Diseñar juntos los pasos 5 y 4 y comprobarlos por separado. El paso 3 sobre el tono de la objeción sigue siendo independiente.

1. **Paso 5.** Antes de calcular un mínimo, contrastar la oferta resuelta con el objeto que se negocia. Con evidencia incompatible o ambigua, pedir aclaración sin cotizar otra familia. Conservar la revalidación de tenant, revisión, permisos, visibilidad y catálogo. La coincidencia del importe no determina el servicio.
2. **Paso 4.** Asociar alias locales a sus nombres públicos y recuperar candidatos comunicados desde el historial efectivo si falta la referencia anterior. Examinar primero el historial existente y el catálogo vigente. No deducir una selección de una mera mención. Conservar el orden de la lista reciente para las referencias ordinales.
3. Convertir estas pruebas de caracterización en regresiones de negocio. Para el GC27 inequívoco exigir rechazo de S/450 y mínimo de terapia de S/490. Para dos paquetes plausibles sin identificación suficiente exigir aclaración. Mantener las consultas explícitas y los controles de aislamiento. Repetir con un negocio de otro sector antes de una nueva evaluación pagada.

La evidencia descarta que baste con alargar la ventana de mensajes o cambiar la prioridad de los alias. Aún no demuestra que se precise un campo persistente nuevo ni una segunda llamada al modelo.

## Reproducción local

Desde la raíz, sin variables de pago activas, en Windows con Node v24.22.1 y PostgreSQL local.

```powershell
npm.cmd exec -w @gradia/backend -- vitest run src/tests/integration/conversation-engine.integration.test.ts -t "GC27 paso 2"
```

Filtro específico con 12 escenarios reproducidos y 75 pruebas fuera del filtro. Sin uso de proveedores de pago ni envíos reales.

Pruebas versionadas en 70d08b6. npm run test:integration completó 142 pruebas con una omitida de pago. npm run typecheck correcto. La suite verifica la reproducción de los comportamientos observados, incluidos los defectos.
