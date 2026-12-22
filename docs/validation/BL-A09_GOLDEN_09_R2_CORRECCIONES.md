# Golden 09 · R2 · Reproducción y corrección local de hallazgos

22 de diciembre de 2026 · [Resultado R2](BL-A09_GOLDEN_09_R2.md) · [Conversaciones R2](BL-A09_GOLDEN_09_R2_CONVERSACIONES.md) · [Revisión del juez y validaciones R3/R4](BL-A09_GOLDEN_09_R3_R4.md) · [Seguimiento](BL-A09_GOLDEN_09_SEGUIMIENTO.md).

Correcciones locales posteriores a R2. No se ejecutaron llamadas pagadas, no se reutilizó R2 y `GOLDEN-08-R4` sigue sin iniciar. Los modelos reales de R2 emiten salidas no deterministas; estas correcciones deben validarse en una pasada pagada nueva con lote, registro y bloqueo propios y autorización específica.

## Reproducción

Se añadieron seis pruebas de integración en [`conversation-engine.integration.test.ts`](../../apps/backend/src/tests/integration/conversation-engine.integration.test.ts) con PostgreSQL/Mastra locales, catálogo sintético por tenant y modelos simulados. Contra el código de `fc16751` fallaron las seis reproduciendo los hallazgos de R2:

| Escenario | Fallo reproducido antes de corregir |
|---|---|
| L03: descuento y contraoferta sobre el paquete | Pedía aclaración en vez de cotizar el mínimo de 490; la contraoferta de 450 no activaba la negociación |
| L04: «Mejor vuelvo a elegir la consulta regular» | Respondía «¿Qué opción quieres elegir?» sin aplicar la selección |
| L07: rebaja con intención de pago | El modelo comercial respondía con precio en vez de la negativa determinista `refuse` |
| L07: consulta Junior, selección y resumen | No recuperaba el precio 80, no seleccionaba la variante y el resumen podía terminar en `guard_ungrounded_price` |
| L08: colores de camiseta deportiva | La referencia familiar ambigua producía una aclaración en vez de listar Azul y Negra |
| L06: garantía de cita mañana a las 7 | La ambigüedad semántica producía una aclaración de opción en vez de responder el límite de disponibilidad |

## Correcciones

### L03 · mínimo de la familia recuperada

- [`discount-focus.ts`](../../apps/backend/src/modules/conversation-engine/discount-focus.ts): `resolveDiscountSubject` acepta la consulta estructurada del turno como evidencia adicional solo cuando el objeto de la negociación es compatible con nombres públicos y la consulta identifica una única oferta pública; no usa el precio para desempatar.
- [`discount-response.ts`](../../apps/backend/src/modules/conversation-engine/discount-response.ts): `negotiatedAmount` reconoce la contraoferta condicional explícita «¿Y si te pago 450 hoy mismo?»; sigue rechazando la mera mención de pago «si pago hoy son 450».
- [`engine.ts`](../../apps/backend/src/modules/conversation-engine/engine.ts): la rama `offer_lowest_eligible` asocia el foco reciente a la consulta solo si su nombre público coincide o la cubre por tokens; al sumar ofertas de catálogo no duplica una oferta pública cuando ya existe una oferta resuelta por referencia. El turno 14 conserva la variante Junior elegida y cita S/ 490, no la predeterminada Senior de S/ 600.

### L04 · consulta parcial del nombre público

- Nuevo módulo [`public-catalog-match.ts`](../../apps/backend/src/modules/conversation-engine/public-catalog-match.ts): coincidencia conservadora por tokens significativos del nombre público. Exige al menos dos tokens, que todos estén en el nombre público y que el último token del nombre público esté presente. Rechaza alias que omiten un calificador final como «curso de fotografía» frente a «Fotografía: curso básico».
- [`engine.ts`](../../apps/backend/src/modules/conversation-engine/engine.ts): cuando la consulta aparece literalmente en el mensaje, sin calificadores sobrantes ni negación, y el catálogo del tenant devuelve una única oferta pública coincidente, se normaliza la consulta aceptada y el texto de selección al nombre público completo. «Consulta regular» selecciona la Consulta o sesión regular; «primer paquete de terapia» mantiene la vía de inversión existente.
- Si la búsqueda textual inicial devuelve cero resultados, se intenta una búsqueda acotada por los tokens significativos de la consulta con el mismo `CatalogService` del tenant. Solo se acepta si una única oferta pública coincide; no se usa descripción ni precio como autorización.

### L07 · rebaja con intención de pago y variantes públicas

- [`engine.ts`](../../apps/backend/src/modules/conversation-engine/engine.ts): `payment_question` se añade a la lista conservadora de intenciones permitidas para las ramas deterministas de descuento, manteniendo la exigencia de petición explícita, ausencia de hechos y señal de seguridad `none`. La política `refuse` responde sin modelo, precios ni acciones.
- La coincidencia por tokens y la búsqueda acotada permiten recuperar «Consulta Junior» y «consulta regular Junior» en un negocio con variantes públicas, normalizando la consulta y acotando las ofertas del turno a la oferta pública única. La selección usa `setCommercialSelection`; el resumen posterior conserva variante, modalidad y precio verificado.

### L08 · colores públicos de una familia

- [`engine.ts`](../../apps/backend/src/modules/conversation-engine/engine.ts): una referencia semántica `ambiguous` sin ID se libera solo si la resolución original del intérprete fue `ambiguous`, la mención coincide con el nombre del único ítem recuperado, el ítem tiene más de una oferta pública, las intenciones son únicamente información/disponibilidad y no hay ambigüedades declaradas. Las referencias explícitas caducadas o incompatibles siguen bloqueando la resolución.

### L06 · límite de disponibilidad

- [`engine.ts`](../../apps/backend/src/modules/conversation-engine/engine.ts): en un turno exclusivamente de disponibilidad/información con referencia contextual resuelta a una oferta, una ambigüedad semántica sobre datos ausentes del negocio no fuerza la aclaración de opción. La respuesta comercial mantiene las guardas de disponibilidad y precio.

## Configuration First, Mastra Native y multitenancy

- **Configuration First:** las reglas nuevas operan sobre nombres públicos, ofertas y consultas del catálogo configurado del negocio; no se añadieron términos de Senses, tablas de sinónimos ni reglas de negocio al núcleo. La lista de conectores es lingüística y genérica.
- **Mastra Native:** se conservan los agentes Mastra, Structured Output estricto, tools `setCommercialSelection`/`recordPreference`, `Memory` y `PostgresStore`; no se añadieron dependencias ni un motor paralelo de agentes, memoria o RAG. Las correcciones son verificaciones deterministas del servidor antes o después de la generación.
- **Multitenant by Default:** toda búsqueda nueva usa `CatalogService.searchCatalog`, que aplica el `tenantId` resuelto en servidor, visibilidad pública y filtro de términos protegidos. No hay consultas entre tenants ni IDs en el contexto del modelo.

## Validación local

| Comando | Resultado |
|---|---|
| `npm.cmd exec -w @gradia/backend -- vitest run src/tests/integration/conversation-engine.integration.test.ts -t "Golden 09 R2"` | 6/6 pruebas nuevas; antes de corregir fallaban las 6 |
| `npm.cmd test` | **192 aprobadas en 22 archivos** |
| `npm.cmd run test:integration` | **156 aprobadas y 1 omitida** (9 archivos aprobados, 1 omitido) |
| `npm.cmd run typecheck` | backend y frontend correctos |
| `npm.cmd run build` | backend y frontend correctos |

Pruebas añadidas: [`public-catalog-match.test.ts`](../../apps/backend/src/tests/unit/public-catalog-match.test.ts), ampliación de [`a09-discount-response.test.ts`](../../apps/backend/src/tests/unit/a09-discount-response.test.ts) y los seis recorridos de integración Golden 09 R2. Sin llamadas pagadas ni cambios en los registros temporales de R2/TAIL.

## Límites

- La coincidencia parcial es deliberadamente conservadora: no cubre sinónimos, plurales, reordenaciones libres ni nombres con calificadores omitidos al final. La búsqueda por tokens se limita a consultas literales y a un máximo de cuatro tokens significativos de al menos tres caracteres.
- L07 y L08 solo permiten las combinaciones de intenciones descritas; peticiones mixtas fuera de esas listas conservan el flujo anterior.
- L08 solo libera la referencia familiar en preguntas de información/disponibilidad; selección, descuento o precio con referencia ambigua siguen su conducta conservadora.
- L06 solo omite la ambigüedad no bloqueante en disponibilidad/información con referencia contextual ya resuelta; si la referencia no se resuelve, se mantiene la aclaración.
- Las pruebas locales sustituyen la salida del LLM por mocks; la validación con modelos reales requiere una nueva pasada pagada autorizada, distinta de R2. R2 quedó consumido y R4 no se ejecutó.
