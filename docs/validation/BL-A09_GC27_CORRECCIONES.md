# GC27 · Pasos 3, 4 y 5 · Validación local

**2026-12-21 · BL-A09 en curso · a09.v18.** [Golden 08 R2](BL-A09_GOLDEN_08_R2.md) se detuvo al ofrecer el precio de consulta individual cuando el cliente volvió a negociar el paquete. Se conserva la [caracterización anterior](BL-A09_GC27_REPRODUCCION.md). El resultado de la ejecución pagada sigue vigente hasta validar de nuevo con proveedor.

## Cambios

**3. Objeción de precio.** El [prompt protegido](../../apps/backend/src/modules/assistant-config/assistant-instructions.ts) distingue una reacción al coste de una solicitud de rebaja. En una objeción aislada en español, si el candidato adelanta una negativa como la de R2 o menciona descuentos, promociones o el precio mínimo, el servidor puede sustituirlo por una respuesta empática. Solo sugiere revisar opciones cuando el asistente puede consultar catálogo y recomendar. La respuesta pasa por las guardas habituales. Se conserva una respuesta empática válida y una consulta real de precio mantiene el requisito de informar el importe.

**4. Referencias recuperables.** El [catálogo](../../apps/backend/src/modules/catalog/catalog-service.ts) resuelve las etiquetas públicas permitidas por tenant dentro de la misma transacción que carga los términos privados. Se realiza una lectura de elegibilidad por referencia distinta, hasta cinco recientes y un foco anterior. El [intérprete](../../apps/backend/src/modules/conversation-engine/semantic-schema.ts) recibe alias locales, nombre público y el indicador recent. Una referencia vencida conserva su posición con nombre nulo. El turno vuelve a validar las referencias al utilizarlas. La lista de ofertas recientes y su orden conservan su significado. Las etiquetas no añaden precios, identificadores persistentes ni categorías privadas.

**5. Identificación previa al mínimo.** Para las formas de negociación reconocidas en español, el [motor](../../apps/backend/src/modules/conversation-engine/engine.ts) contrasta el objeto mencionado con el [nombre comercial](../../apps/backend/src/modules/conversation-engine/discount-focus.ts). Si la mención es parcial, se requiere una oferta compatible y única en las respuestas aceptadas del asistente. Su última mención debe superar la guarda de precios con el catálogo vigente. El texto de usuario, las respuestas pendientes y los mensajes del operador no son evidencia de una cotización del asistente. Una propuesta monetaria no decide entre familias. Ante evidencia ambigua se pide aclaración antes de llamar a lowestEligible. Se mantienen los controles de permisos, vigencia, moneda y política del negocio.

No se modifica el esquema de datos, la memoria persistida ni el número de llamadas al modelo. El costo adicional es local. Además de la lectura de etiquetas, cuando se identifica un objeto de negociación se realiza una búsqueda de catálogo acotada a 20 ítems. Si se alcanza el límite, se pide aclaración para evitar decidir con resultados posiblemente incompletos.

## Pruebas

El [archivo de integración](../../apps/backend/src/tests/integration/conversation-engine.integration.test.ts) usa PostgreSQL y memoria Mastra locales. Las interpretaciones, los textos candidatos y la aceptación del canal se simulan. Los doce recorridos del paso 2 ahora comprueban el comportamiento comercial esperado.

| Recorridos | Resultado requerido |
|---|---|
| Alias de consulta, alias de terapia, contextual sin alias, sin referencia, sin objeción intermedia o consulta inferida del historial | En los seis, calcular el mínimo de terapia, rechazar S/450 y comunicar S/490. |
| Dos paquetes con ambigüedad declarada o con alias reciente | Pedir aclaración en ambos. No llamar al cálculo del mínimo. |
| Consulta o terapia explícitas | Cotizar S/80 o S/490 respectivamente. |
| Referencia caducada o de otro tenant | Pedir aclaración sin calcular el mínimo. |

Se comprueban también el contenido del historial, la memoria antes y después de la aceptación de cada turno previo, el alias asociado a cada nombre y la ausencia de acciones comerciales. En el escenario de dos tiendas en español con el mismo contacto, tras cotizar bicicleta y casco, la oferta por la bicicleta sigue la política de cada tienda. Una ofrece el mínimo y otra rechaza la rebaja. Las [pruebas unitarias](../../apps/backend/src/tests/unit/a09-discount-response.test.ts) incluyen precio histórico incompatible, menciones sin precio, nombres duplicados y coincidencias parciales.

Desde la raíz y con las variables de pago desactivadas se pueden repetir las pruebas focalizadas.

```powershell
npm.cmd exec -w @gradia/backend -- vitest run src/tests/integration/conversation-engine.integration.test.ts -t "GC27|Golden 08 local|Fase 2B"
npm.cmd exec -w @gradia/backend -- vitest run src/tests/unit/a09-discount-response.test.ts
```

**Evidencia local de c7f51a6.** Windows y Node v24.22.1. npm test aprobó 159 pruebas. npm run test:integration aprobó 143 con una omitida de pago. npm run typecheck y npm run build correctos. Sin gasto, despliegues ni migraciones.

## Límites y siguiente validación

La identificación del objeto utiliza expresiones acotadas y coincidencias de palabras. No cubre todas las paráfrasis. Si no se extrae un objeto, sigue operando la resolución contextual existente. Una mención abreviada o una respuesta histórica con varios importes puede requerir aclaración. No se ha medido latencia con proveedor ni la naturalidad de a09.v18.

Preparar una corrida independiente en español con un identificador nuevo, verificar el gasto acumulado y solicitar autorización específica antes de consumir. Conservar R2 y sus controles de versión. El lote nuevo debe comprobar las tres repeticiones completas de GC27, L02 y el resto de la muestra. No cerrar la Puerta A con evidencia simulada.
