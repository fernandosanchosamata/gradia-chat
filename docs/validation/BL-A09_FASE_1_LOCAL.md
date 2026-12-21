# BL-A09 · Evidencia local de Fase 1 · 2026-12-21

**Estado:** Implementación local autorizada de Fase 1 terminada y verificada con pruebas deterministas; pendiente de revisión. Sin commit, push, despliegue, Evals pagadas ni datos reales.

- **Rama/base:** `main` en `99b31dc` más el árbol local compartido (se conservaron los cambios previos de Golden 07, Naturalidad y documentación).
- **Alcance ejecutado:** paquetes WP0–WP4 de [BL-A09_FASE_1_PROPUESTA.md](../development/BL-A09_FASE_1_PROPUESTA.md), con la autorización del responsable del 2026-12-21.
- **Fuera de alcance ejecutado:** decisiones de presentación pública de Senses, unidad de selección de variantes indistinguibles, campo/migración de estrategia de rebaja, contrato estructurado del Commercial Agent, matriz completa P5, Golden 08, Evals pagadas, staging, WhatsApp real, producción, commit o despliegue.

## 1. Cambios implementados

### WP0 · Retiro de la táctica implícita de mínimo

- Se retiraron de `engine.ts` `minimumVariantQuote`, `discountRequest`, el cálculo de `discountItem`/`unclearDiscountItem` y las respuestas tempranas que ofrecían el mínimo por `priceInformation && recommendAlternatives`.
- Se conservaron las correcciones de guarda de precios por puntuación/abreviaturas.
- La prueba local de Golden 07/L02 y el `it.each` local se adaptaron al comportamiento conservador: ante una petición de rebaja sin política explícita se deniega sin ofrecer mínimo, sin mutar selección y sin exponer categorías. El registro histórico de Golden 07 y sus documentos no se modificaron.
- Ante un candidato de modelo con descuento no autorizado, la guarda bloquea y la ruta segura devuelve la denegación conservadora cuando corresponde (`guard_discount_not_allowed`/`guard_ungrounded_price` con intención de descuento, sin acciones aplicadas).

### WP1 · Autoridad del contexto y base protegida

- `PROTECTED_ASSISTANT_PROMPT_VERSION` pasa a **`a09.v13`**.
- Se eliminaron de la base protegida los ejemplos particulares `orientación vocacional` y `"PEN"`/`"soles"`; la regla de moneda queda genérica y coherente con el catálogo.
- `buildAssistantInstructions().systemPrompt` contiene solo reglas base protegidas; el perfil, el texto libre, los controles cerrados y los datos del turno se transportan aparte.
- **Transporte por roles:** el mensaje de sistema contiene la base protegida (o `SEMANTIC_BASE_INSTRUCTIONS`) más `TURN_DATA_AUTHORITY`; un mensaje de usuario delimitado con `[[GRADIA_CONTEXT_START]]...[[GRADIA_CONTEXT_END]]` transporta los datos de autoridad limitada; el historial efectivo va en sus roles originales; el inbound real va una sola vez como último mensaje de usuario. Funciones: `buildSemanticMessages` y `buildCommercialMessages` en `agent-context.ts`.
- **Sin IDs persistentes en el modelo:** se retiraron `offerRef`/referencias persistentes del contexto comercial; las ofertas usan alias locales `offer-N`; las referencias aceptadas se proyectan a alias para el modelo y se remapean en servidor; el Semantic Agent recibe `recentOfferAliases` en lugar de `recentOfferRefs`, y `workingMemory` saneada sin `currentItemRef`/`recentOfferRefs`. El servidor conserva la autoridad y la resolución real.
- **Working Memory nativa:** se añadió `AGENT_MEMORY_OPTIONS` para que Mastra no inyecte el JSON nativo de WM como mensaje de sistema del agente comercial; la WM saneada (`needSummary`, `preferences`, `relevantDetails`) se incluye en el bloque de datos del turno. La persistencia y el fencing siguen usando el store/Memory nativo (`CONVERSATION_MEMORY_OPTIONS` y operaciones existentes).
- Se actualizaron los adaptadores/lectores de pruebas (`extractTurnContextFromPrompt` lee cualquier rol; `extractCurrentMessageFromPrompt` obtiene el mensaje real sin el sufijo de Structured Output; `deterministic-models.ts` usa alias/mensaje real).
- Pruebas nuevas/ajustadas: captura con Mock de Mastra de dos perfiles A/B (roles, datos propios en user, datos del otro perfil y marcadores fuera del sistema, inbound una sola vez, sin IDs persistentes); aserción de integración de que las instrucciones del negocio ya no están en `system` ni aparecen `recentOfferRefs` en el prompt.

### WP2 · Proyección pública, términos protegidos y guarda común

- `catalog-repository.ts`: una variante interna solo proyecta su `public_label`; su `description` no se expone ni se usa en la búsqueda como texto público. La misma regla se aplica en `variantOffer` y en `getEligibleSelectionRepository`; `searchCatalogRepository` busca por etiqueta/nombre público y descripción solo de variantes públicas.
- `listProtectedTermsRepository`/`CatalogService.listProtectedTerms`: deriva por tenant términos internos desde `catalog_variants`/`catalog_items` con `visibility='internal'`, excluyendo colisiones con denominaciones públicas del mismo tenant. Sin tabla nueva ni lista global de Senses.
- `OutputGuardContext.protectedTerms`: la guarda bloquea la salida del asistente que contiene un término protegido con límites de palabra normalizados; no bloquea el mensaje del usuario ni el mismo término en un negocio donde es público. El motivo no incluye el término.
- **Guarda común:** `guardAndSave` en el motor envía toda respuesta textual por `guardCandidateResponse` antes de `savePendingResponse`: generación normal, aclaraciones, denegación de rebaja, selección pendiente, respuesta de crisis, error/fallback seguro. La respuesta protegida de crisis se mantiene antes de cargar catálogo y sin depender de él; la carga de términos protegidos ocurre después.
- Pruebas: guarda unitaria con términos A/B; integración de catálogo con descripción interna oculta y términos por tenant; integración del motor con término protegido en la salida de Alpha bloqueado (`guard_internal_exposure`) y con casos de descuento/disponibilidad bloqueados.

### WP3 · Guarda data-driven de moneda/afirmaciones y experimento de composición

- `output-guard.ts` acepta como monedas las presentes en las ofertas del turno (ISO) además de las formas localizadas históricas PEN/USD; reconoce `EUR`, `MXN`, etc. cuando están en el catálogo. Los importes válidos en EUR se aceptan si coinciden oferta/importe/moneda; un importe no autorizado en EUR se bloquea.
- Moneda no reconocida/no listada junto a un importe en formato ISO mayúsculas → falla cerrada (`guard_ungrounded_price`); si la información de precios está deshabilitada → `guard_price_not_allowed`.
- Se amplió la guarda de descuento a promesas afirmativas (`Puedo ofrecerte un descuento...`) sin bloquear negativas (`No puedo ofrecerte una rebaja`). Se añadió detección conservadora de afirmaciones de disponibilidad (`Hay disponibilidad confirmada...`) con `availabilityEvidence` por defecto ausente/falso; negativas permitidas. La evidencia de disponibilidad y las promociones registradas siguen sin fuente implementada en esta fase.
- **Experimento de composición mínima:** `scripts/check/a09-fase-1-guard-comparison.ts` compara 10 casos puros sin producción. Resultado observado:

| Caso | Guarda actual | Composición mínima + guarda |
|---|---|---|
| Cotización natural PEN | deliver | deliver |
| Cotización con puntuación PEN | deliver | deliver |
| Importes intercambiados | block (`guard_ungrounded_price`) | deliver (corrección del servidor) |
| Cotización EUR válida | deliver | deliver |
| EUR no autorizado | block (`guard_ungrounded_price`) | deliver (cotización oficial) |
| Moneda desconocida MXN | block (`guard_ungrounded_price`) | deliver (cotización oficial EUR) |
| Contradicción alrededor del segmento crítico | block (`guard_ungrounded_price`) | block (`guard_ungrounded_price`) |
| Promesa de descuento | block (`guard_discount_not_allowed`) | deliver (respuesta segura) |
| Promesa de disponibilidad | block (`guard_availability_not_allowed`) | deliver (respuesta segura) |
| Precio no permitido | block (`guard_price_not_allowed`) | deliver (respuesta sin precio) |

Resumen: 10 casos; guarda actual 10/10 coincidencias con la expectativa de bloqueo/entrega sobre este conjunto; composición+guarda 9 respuestas seguras y 1 bloqueo por contradicción, 10/10 según su expectativa. **No se adoptó composición en producción**; el experimento solo sustenta D-P4-1 y no mide todavía conversaciones completas.

### WP4 · Evidencia mínima de dos perfiles

- Pruebas unitarias nuevas en `apps/backend/src/tests/unit/a09-phase-one.test.ts`: perfiles A/B con datos propios en su bloque de datos y ausencia del otro; términos `Junior/Senior` protegidos en A y aceptados como públicos en B; moneda EUR; promesas/negativas; base protegida limpia.
- Pruebas de integración de catálogo: términos protegidos derivados por tenant (`Alpha` incluye `Plan interno especializado` y `Servicio interno de prueba`; `Beta` incluye `Servicio interno de estudio`; no se mezclan ni filtran etiquetas públicas).
- **Pendiente:** matriz P5 completa T01–T17 de conversaciones con dos tenants y mismo ejecutable; esta entrega solo aporta el mínimo unitario/integrado. No se ejecutó un negocio B completo de conversación.

## 2. Pruebas ejecutadas

Entorno local Windows, PowerShell, Node 24.22.1, npm 11.19.1, Vitest 5.1.2, PostgreSQL local disponible; sin variables de pago, sin llamadas a proveedores, sin staging ni WhatsApp.

| Comando | Resultado |
|---|---|
| `npm test` | **17 archivos, 89 pruebas aprobadas** |
| `npm run typecheck` | Backend y frontend correctos |
| `npm run build` | Backend y frontend correctos (frontend `dist/index.html`, assets generados) |
| `npm run test:integration` | **9 archivos aprobados, 1 omitido; 105 pruebas aprobadas, 1 omitida** (omitida por diseño de pago/no activada; sin fallos) |
| `node --import tsx scripts/check/a09-fase-1-guard-comparison.ts` | 10 casos; guardMatchesExpected 10; composedMatchesExpected 10; salida reproducible |

Pruebas focalizadas adicionales ejecutadas durante la sesión: `catalog.integration.test.ts` 6/6; `conversation-engine.integration.test.ts` 52/52; bloqueo de candidatos maliciosos 1/1 tras añadir escenarios de descuento, disponibilidad y término protegido.

## 3. Límites y riesgos remanentes

- No se ejecutaron Evals pagadas ni pruebas con proveedor real: la validación del transporte con modelo real queda pendiente de autorización y lote separado.
- No se cambió el esquema, no hubo migraciones, no se tocaron datos de Senses/staging/producción.
- La decisión de presentación pública de Senses, la unidad de selección de variantes indistinguibles y D-P3-2/D-P4-1/D-P5-1 siguen pendientes de producto.
- La guarda de moneda reconoce las monedas ISO del catálogo en los formatos probados y falla cerrada para códigos ISO visibles no permitidos; faltan pruebas con símbolos/localizaciones de otras monedas y de otros sectores. Las patrones de promesas de descuento/disponibilidad son conservadores y pueden requerir ajuste con falsos positivos/negativos adicionales.
- La composición mínima es solo un experimento de 10 casos puros; no se integró ni se midió con conversaciones completas.
- No se implementó invalidación de pendientes ante cambio solo de código/prompt desplegado (F12 del dictamen); cambios de configuración/datos siguen cubiertos por revisiones.
- No se hizo commit, push ni despliegue; el árbol conserva todos los cambios previos sin commit.

## 4. Revisión posterior de Codex · 2026-12-21

**WP3 queda abierto.** La [propuesta, WP3.1 y WP3.2](../development/BL-A09_FASE_1_PROPUESTA.md) exige bloquear moneda desconocida y promesas sin respaldo, y comparar composición de hechos autorizados. La evidencia inicial acota los formatos probados. Los siguientes contraejemplos impiden generalizar ese resultado a BF-07/BF-09. Son pruebas directas de la guarda, sin generación, persistencia ni envío. No demuestran que un cliente haya recibido esos textos.

En Windows, rama `main` sobre `99b31dc` con los cambios locales, Node v24.22.1, se repitieron `npm.cmd test` (89/89, 17 archivos) y `node --import tsx scripts/check/a09-fase-1-guard-comparison.ts` (10/10 en ambas columnas). No se repitieron integración, build ni typecheck en esta revisión. Reproducción desde la raíz con PowerShell y datos sintéticos:

```powershell
@'
import {guardCandidateResponse as guard} from './apps/backend/src/modules/conversation-engine/output-guard.ts';
const ctx = {priceInformationAllowed:true, discountAllowed:false, internalValues:[],
  protectedTerms:['Junior'], allowedPrices:[{offerName:'Consulta',currency:'PEN',amount:85}]};
for (const text of ['Consulta: 85 PEN','Consulta: 85 EUR','Consulta: 85 eur',
  'Consulta: 999 \u20ac','Consulta: \u20ac999','Te damos un descuento especial.',
  'Te ofrecemos una rebaja.','Tenemos cupos para hoy.','Hay horarios libres para hoy.',
  'La Consulta Junior cuesta 85 PEN.','No puedo darte un descuento.'])
  console.log(text,guard(text,ctx));
'@ | node --import tsx --input-type=module
```

| Resultado observado | Casos | Criterio para cerrar |
|---|---|---|
| Acepta tres precios inválidos | `85 eur`, `999 €`, `€999` | Rechazar los tres con un catálogo solo PEN, incluso al deshabilitar precios. Probar también EUR permitido con importe correcto e incorrecto. |
| Acepta dos promesas | «Te damos un descuento especial», «Te ofrecemos una rebaja» | Bloquear ambas y conservar la negativa explícita. |
| Acepta una afirmación sin evidencia | «Hay horarios libres para hoy» | Bloquearla y conservar preguntas genuinas sobre horarios. |
| Cinco controles correctos | Permite precio PEN y negativa. Bloquea EUR en mayúsculas, cupos y Junior. | Mantener los resultados y permitir Junior cuando sea público en B. |

En [output-guard.ts](../../apps/backend/src/modules/conversation-engine/output-guard.ts), `hasUnlistedCurrencyCode` busca mayúsculas en el texto original. El extractor amplía códigos según las ofertas permitidas y omite € en estos casos. Reconocer primero posibles importes y después comprobar moneda, permiso y pareja oferta–importe. Probar palabras comunes de tres letras junto a números antes de ampliar la expresión regular. Las dos funciones de promesas dependen de formulaciones concretas. Añadir pares afirmación/negación y preguntas en ambos perfiles. Una lista de verbos por sí sola deja abierta la cobertura de paráfrasis.

El [script](../../scripts/check/a09-fase-1-guard-comparison.ts) llama dos veces a la misma guarda con textos escritos a mano y expectativas distintas. Aceptó 3/10 originales y 9/10 alternativos. El 10/10 mide coincidencia con cada expectativa. Para D-P4-1 falta generar el fragmento desde la oferta y revisión autorizadas, mantener el mismo contexto y objetivo, probar contradicciones en el resto del texto y contar por separado promesas aceptadas, respuestas válidas bloqueadas y respuestas que resuelven la consulta. Sustituir una cotización por una negativa segura puede perder utilidad.

**Alcance de WP1 y WP2.** En [assistant-instructions.ts](../../apps/backend/src/modules/assistant-config/assistant-instructions.ts) la base es compartida. El perfil y las instrucciones del negocio viajan como datos por turno. En [engine.ts](../../apps/backend/src/modules/conversation-engine/engine.ts) la salida urgente usa texto fijo y pasa por la guarda antes de cargar términos del tenant. Preservar su independencia del catálogo y verificar esa excepción en P5. En [catalog-repository.ts](../../apps/backend/src/modules/catalog/catalog-repository.ts) un nombre público coincidente dentro del mismo tenant puede excluir un término de la protección. Añadir un caso de colisión dentro de A y acordar si se rechaza la configuración ambigua. A/B por separado no cubre ese caso.

## 5. Recomendación histórica anterior a la corrección

Priorizar, previa autorización, la regresión de los seis casos y la corrección de WP3 antes de cerrar Fase 1. Mantener la política de Senses fuera del núcleo. Ante rebaja explícita, la propuesta para D-P3 es cotizar el mínimo vigente del mismo servicio y moneda solo cuando la política del negocio y los permisos lo admitan. Comunicar que es el mínimo, sin revelar categorías ni crear un descuento. Si ya está en el mínimo, evitar prometer ahorro. Un empate de precio no autoriza elegir una variante ni cambiar la selección. Ver [dictamen §6](BL-A09_DICTAMEN_INDEPENDIENTE.md) para las decisiones pendientes.

Revisión del responsable de esta evidencia y de las decisiones pendientes (D-P2-1/D-P2-2/D-P2-3 final, D-P3-1/D-P3-2, D-P4-1, D-P5-1). Después, si se autoriza, continuar con la matriz P5 en dos negocios y la Fase 2 de política comercial; Golden 08 sigue no recomendado hasta completar P5 y las decisiones de visibilidad.

## 6. Corrección de WP3 y opción A reforzada · 2026-12-21

**Pendiente de validación.** `npm.cmd test` 119/119 en 17 archivos. `npm.cmd run test:integration` 105 aprobadas en 9 archivos y 1 omitida (D05-paid). `npm.cmd run typecheck` y `npm.cmd run build` correctos en ambos workspaces. `node --import tsx scripts/check/a09-fase-1-guard-comparison.ts` mantuvo 10/10 por columna de textos preescritos. Sin proveedor real, Golden 08 ni despliegue.

Actualiza §§4–5 conforme a [D-P4-1](../development/BL-A09_DECISIONES_PRODUCTO.md). Node v24.22.1 en Windows sobre el árbol compartido de `main`, base `99b31dc`. Pruebas sintéticas. El texto comercial sigue siendo libre. Toda la verificación añadida usa datos del turno sin invocar al modelo, repetir herramientas ni efectuar búsquedas adicionales.

- En [a09-phase-one.test.ts](../../apps/backend/src/tests/unit/a09-phase-one.test.ts), la primera tanda de 25 pruebas nuevas produjo 16 fallos antes del cambio y cero después. Se sumaron cinco controles de cobertura. Las seis respuestas indebidas de §4 quedan bloqueadas. Se admiten € y EUR con la oferta correcta y se rechazan importes erróneos. Se reconocen códigos monetarios de Intl con mayúsculas mixtas y se conservan controles de permisos. Se separan preguntas, negaciones y contrastes en afirmaciones de descuento y disponibilidad.
- En [conversation-engine.integration.test.ts](../../apps/backend/src/tests/integration/conversation-engine.integration.test.ts) se amplió el escenario de candidatos maliciosos con generación simulada y persistencia local. La primera corrida reveló una omisión al recuperar variantes hermanas. Se acotó la cotización cuando la consulta literal identifica una única oferta, con regresiones para omisión, precio ajeno y falta de duración. Se comprueba que no se genere salida al bloquear.
- Los cuatro controles de D-P4-1 ahora distinguen precio ausente o incorrecto, duración omitida o contradictoria y respuesta completa. Para consultas directas con oferta identificada se reutilizan las intenciones, descripción comercial, condiciones y frases recuperadas que mencionan la oferta. Se admite reconocer que se desconoce la duración. Una contradicción bloqueada puede dejar el turno sin respuesta. No se añadió regeneración automática.

**Límites.** La detección de afirmaciones y duraciones es textual. Las unidades numéricas simples no cubren rangos, números escritos en letras ni todas las paráfrasis. Una frase puede mencionar varias entidades. La coincidencia del nombre no prueba por sí sola a cuál pertenece cada dato. La cobertura específica no se extiende a comparaciones ambiguas, respuestas de herramientas ni a toda pregunta de conocimiento. No se garantiza que cualquier texto libre sea correcto. Revisar falsos bloqueos con variantes, tiempos de espera y duración del servicio en la matriz P5. El segundo verificador sigue diferido.
