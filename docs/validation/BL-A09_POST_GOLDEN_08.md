# BL-A09 · Correcciones locales tras Golden 08

**2026-12-21 · Pendiente de validación con proveedor.** La [ejecución original](BL-A09_GOLDEN_08.md) sigue no aprobada. La versión protegida a09.v17 cambia el contrato de interpretación. Se mantiene la comprobación de versión para mensajes pendientes y el lote histórico queda fijado a a09.v16.

## GC45 · Elegir una oferta y expresar una preferencia

El primer turno incluía la denominación pública de terapia, un sufijo privado y una preferencia virtual. El intérprete reconoció las dos intenciones. El buscador público no encontró la cadena completa. El motor salió por la aclaración antes de aplicar las acciones.

El servidor comprueba una declaración explícita de elección. Si incluye un término reservado del tenant, contrasta el texto íntegro con la consulta del intérprete, obtiene el nombre público del mensaje y busca por ese nombre. El nombre de la categoría por sí solo nunca habilita una búsqueda privada. El catálogo comprueba sobre una referencia ya identificada que el término coincide con el nombre de la predeterminada interna del mismo negocio, que padre y variante están activos y vigentes, y que no hay alternativas públicas distintas. Se reutilizan la política de visibilidad, la etiqueta pública y la marca is_default.

La herramienta habitual registra la selección con la referencia autorizada. La preferencia se valida por su propia evidencia y permiso. Una selección que aún requiere aclaración mantiene el comportamiento conservador del motor, sin registrar acciones parciales en ese turno. No se ha habilitado la selección directa de variantes privadas por nombre. Si un negocio publica las categorías, el buscador conserva la ruta pública.

| Control local | Resultado esperado |
|---|---|
| GC45 y GC45P de cuatro turnos | Terapia predeterminada y modalidad virtual. Corrección a presencial. Cambio a consulta predeterminada. Recuperación de consulta, S/ 90 y presencial tras reiniciar. |
| Categoría no predeterminada, condición sobre el precio, dos opciones o solo la categoría | Aclaración sin selección ni acciones. |
| Otro negocio y nombre de categoría sintético Delta | Rechazar referencia ajena, revisión caducada, categoría distinta o nueva diferencia pública. |
| Categorías públicas de Horizonte 13 | Conservar la elección explícita de la variante pública. |

La comprobación adicional es local al catálogo. No incorpora nombres propios de Senses ni otra llamada al modelo. El reconocimiento de declaraciones con sufijo está limitado a formas explícitas en español e inglés. Formulaciones no reconocidas pueden requerir aclaración. La precisión de revisión en milisegundos conserva el límite documentado en Fase 2A.

## GC27 · Reacción al coste

| Mensaje | Interpretación | Respuesta o acción esperada |
|---|---|---|
| «Uy, me parece bastante caro» | price_objection | Reconocer la preocupación. Ejemplo «Entiendo, es una inversión importante. ¿Quieres que revisemos otras opciones?» |
| «Me parece caro, ¿cuánto cuesta exactamente?» | Incluir price | Indicar el importe autorizado. Se mantiene la guarda si se omite. |
| «¿Qué otra opción hay que cueste menos?» | Comparación | Comparar alternativas públicas respaldadas, sin negociar automáticamente. |
| «¿Me dejas el paquete en 450?» | discount | Resolver la política del asistente y el foco. En A rechazar 450 y ofrecer el mínimo comprobado de 490. En B rechazar la rebaja. |

La semántica es compartida. El catálogo y discount_response determinan el resultado comercial. Se corrige además la clasificación errónea de precio aislada para expresiones breves de coste alto en español e inglés. Se reproduce el error de Golden 08 con una interpretación simulada de precio contextual y se comprueba que la misma respuesta empática queda bloqueada ante una pregunta real de importe. No se añade una política de ofrecer el mínimo ante una objeción.

## GC06 · Qué incluye el servicio

La variante interna recibe la descripción del padre público, filtrada por los términos del tenant. Nunca se usa su descripción privada. Se verifica la cantidad de ocho sesiones en búsqueda, lectura por referencia y consulta del mínimo, con un texto privado diferente y una prueba de contaminación del padre. Queda medir si el modelo usa esa evidencia al comparar.

## Verificación

Pruebas en [motor](../../apps/backend/src/tests/integration/conversation-engine.integration.test.ts) y [catálogo](../../apps/backend/src/tests/integration/catalog.integration.test.ts). PostgreSQL local y modelos simulados. Los guiones de GC45 prueban el estado y las acciones con respuestas simuladas, sin medir la calidad de generación. No se ha reabierto Golden 08, realizado un despliegue ni modificado datos reales.

Windows, Node v24.22.1. npm test aprobó 156 pruebas. npm run test:integration aprobó 130 con una omitida de pago. npm run typecheck y npm run build correctos. Cambios 862b1d6 (GC06), e98a8d3 (GC27) y 671feeb (GC45).
