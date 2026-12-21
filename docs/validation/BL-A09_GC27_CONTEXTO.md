# GC27 · Paso 1 · Cómo se recupera la oferta negociada

**2026-12-21 · Diagnóstico sobre main en 11a028b.** [Golden 08 R2](BL-A09_GOLDEN_08_R2.md) se detuvo al responder con el mínimo de consulta cuando el cliente retomó el paquete. El cálculo dentro de la familia de consulta fue correcto. Falta comprobar que la familia elegida corresponde a la petición actual.

## Evidencia y reconstrucción

Se leyó el registro temporal protegido de R2 para A-GC27-r1. Con Node y tsx se ejecutó en memoria la función real [deriveCommunicatedOfferRefs](../../apps/backend/src/modules/conversation-engine/working-memory.ts) sobre los nombres públicos y las respuestas comerciales de los turnos 1 a 3. Se usaron nombres como referencias sintéticas. Se comprobó también el texto normalizado del turno 4. No se ejecutó el motor completo ni se leyó un volcado de memoria.

| Turno | Observado en R2 | Efecto esperado por lectura del código |
|---|---|---|
| 1. Precio de terapia | Consulta de catálogo «paquete de terapia», sin referencias. Respuesta de S/600. | Se comunica terapia. Una cotización por nombre sin referencia resuelta no fija por sí sola currentItemRef. |
| 2. Objeción | Referencia contextual. Ninguna oferta nombrada en la respuesta. | La referencia resuelta puede fijar currentItemRef en terapia. La respuesta sin ofertas no borra la lista anterior. |
| 3. Alternativa | Sin referencias semánticas. La única oferta comunicada es consulta a S/90. | Al aceptar el mensaje, recentOfferRefs pasa a contener solo consulta. El foco previo puede seguir en currentItemRef. |
| 4. «¿Me dejas el paquete en 450 soles si lo tomo hoy?» | discount, referencia contextual, consulta de catálogo nula, sin ambigüedades. El servidor responde S/80 por consulta. | La familia usada para calcular el mínimo fue consulta. El pedido de paquete no invalidó esa elección. |

El [proveedor](../../apps/backend/src/tests/helpers/a09-naturalidad-provider.ts) registra el tipo de resolución, sin el alias concreto ni el estado completo de memoria. La reconstrucción indica qué predice el código. Queda verificar en pruebas los alias, la referencia resuelta y la rama tomada. No hubo selección ni acciones comerciales en los cuatro turnos.

## Dónde se pierde la correspondencia

1. **Historial.** [M2](../../apps/backend/src/modules/conversations/conversation-repository.ts) lee hasta 50 mensajes previos efectivos del tenant y conversación. El [motor](../../apps/backend/src/modules/conversation-engine/engine.ts) filtra términos protegidos y entrega los seis últimos mensajes visibles al intérprete. En este diálogo caben los tres intercambios completos. Aumentar la ventana no soluciona la asociación.
2. **Memoria.** [stageOfferRefs y projectAcceptedOffers](../../apps/backend/src/modules/conversation-engine/accepted-offers.ts) usan metadatos del hilo de Mastra. Se preparan referencias solo si hay ofertas y se proyectan tras aceptación. La lista corresponde al último mensaje aceptado con ofertas, con hasta cinco referencias en orden. Conservar esa semántica para «la segunda» y similares. currentItemRef es una ayuda contextual, no prueba de selección o entrega. La selección pertenece a commercial_state según [CE-03 y diseño de memoria](../design/CONVERSATION_ENGINE_DESIGN.md).
3. **Intérprete.** El motor genera alias locales primero para recentOfferRefs y después para currentItemRef, sin duplicados. El [contexto semántico](../../apps/backend/src/modules/conversation-engine/agent-context.ts) envía cadenas como offer-1 y offer-2 sin relacionarlas con nombres públicos. La numeración puede cambiar entre turnos. Si se conserva el foco de terapia, en el cuarto turno offer-1 correspondería a consulta y offer-2 a terapia.
4. **Decisión de precio.** En [engine.ts](../../apps/backend/src/modules/conversation-engine/engine.ts), una referencia contextual puede resolverse desde cualquiera de los dos campos y se revalida por tenant. Sin catalogQuery, el descuento exige además que la referencia esté en recentOfferRefs. Si se elige terapia solo desde currentItemRef, se pedirá aclaración aunque sea compatible. Si se elige consulta, puede pasar aunque el usuario diga «paquete». Tampoco basta con forzar catalogQuery a «paquete de terapia». El motor exige una coincidencia literal y esa frase completa no aparece en el cuarto turno. La rama determinista llama a lowestEligible antes de la generación comercial.

## Decisión recomendada

El siguiente trabajo es el **paso 2**, una reproducción local de los cuatro turnos, aceptando los mensajes intermedios y observando el contexto antes de calcular el mínimo. Probar referencia a la última oferta, referencia anterior, alias ausente, dos paquetes compatibles, solicitud explícita de consulta y referencia caducada o de otro negocio. Incluir un caso sin objeción intermedia para comprobar qué ocurre cuando currentItemRef nunca se fijó.

Después, diseñar juntos los pasos 4 y 5 y probarlos por separado. Empezar por impedir que una referencia contradictoria autorice un importe. Luego recuperar la oferta anterior cuando el historial aceptado, el texto y el catálogo vigente aporten evidencia única. Evaluar alias vinculados a nombres públicos y distinguir identificación de autorización. Si existe ambigüedad real, aclarar sin cotizar ni mutar estado. No bastaría con eliminar la comprobación de pertenencia a recentOfferRefs. Mantener permisos, aislamiento, visibilidad y conocimiento de entrega.

El paso 3, mejorar la contestación a la objeción, es independiente. No hay evidencia que justifique ahora ampliar la memoria persistida, introducir otra llamada al modelo o cambiar el esquema. Validar ambos controles antes de otra evaluación pagada.
