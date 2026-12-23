# Diseño técnico y plan de implementación incremental

**Estado:** propuesta para revisión. No se ha modificado código.  
**Base:** `main` en `a7f39d0`.  
**Decisión marco aceptada conceptualmente:** alternativas C + D + F — Structured Output comercial, validación determinista de afirmaciones, composición controlada de hechos críticos y recuperación acotada.

---

## 1. Decisiones de diseño asumidas

1. El LLM interpreta, decide estrategia conversacional y redacta naturalidad.
2. El dominio es la única autoridad sobre precios, moneda, disponibilidad, descuentos, permisos, referencias, acciones y efectos.
3. Las guardas deterministas verifican **invariantes y consistencia estructural**, no reconstruyen significado desde texto libre.
4. No se introduce DSL, framework de plantillas, workflow por intención ni llamada adicional a LLM en el camino normal.
5. La migración es incremental; las protecciones actuales se mantienen hasta que las nuevas cubran al menos la misma matriz de casos.
6. Las pasadas pagadas con modelos reales requieren autorización previa.

---

## 2. Contrato comercial basado en bloques ordenados

### 2.1 Por qué bloques y no `reply` + `claims`

`reply` libre más una colección independiente de `claims` mantiene dos representaciones de la misma respuesta: el modelo puede contradecirse entre ambas y obliga a verificar su correspondencia semántica. El contrato de bloques elimina esa duplicación:

- cada hecho crítico existe **una sola vez**, como bloque tipado;
- el orden de los bloques es el orden narrativo;
- el servidor valida cada bloque contra fuentes autorizadas y el Control Plane;
- el Response Composer convierte los bloques en texto final;
- la guarda no necesita atribuir precios a ofertas dentro de una frase libre.

### 2.2 Contrato conceptual propuesto

```ts
type CommercialResponse = {
  blocks: CommercialBlock[]; // orden narrativo; mínimo 1, máximo acotado
};

type CommercialBlock =
  | { type: 'prose'; text: string }
  | { type: 'quote'; offers: string[]; includeConditions?: boolean }
  | { type: 'offer_choice'; offers: string[] }
  | { type: 'availability'; offerAlias?: string; status: 'not_confirmed' | 'confirmed' }
  | { type: 'discount'; offerAlias?: string; proposedAmount?: ProposedAmount }
  | { type: 'confirmation'; action: 'selection' | 'preference'; offerAlias?: string }
  | { type: 'limit'; topic?: 'availability' | 'price' | 'discount' };
```

Consideraciones:

- `prose.text` es texto natural para explicación, orientación, comparación y acompañamiento.
- Los alias (`offer-1`, `offer-2`) son los alias locales del turno ya usados por el contexto comercial (`agent-context.ts:132-143`). El servidor los remapea a ofertas reales del tenant; nunca se aceptan IDs persistidos del modelo.
- `quote.offers` puede contener una oferta, varias o una familia/variantes públicas. El compositor obtiene nombres, importes, moneda y condiciones del catálogo.
- `availability.status` no debe ser autoridad del modelo: el servidor solo admite `confirmed` si existe evidencia y política habilitada (`allowKnownAvailability`); en el MVP lo normal es `not_confirmed`.
- `discount` no declara el resultado. El dominio evalúa política (`refuse` / `offer_lowest_eligible`), permisos, mínimo y moneda; el compositor redacta rechazo, mínimo o aclaración.
- `confirmation` solo es válido si el Control Plane registra la acción aplicada para ese turno y oferta/preferencia.
- `offer_choice` permite sustituir la plantilla actual de `selectionQuestion` por una composición localizada de las opciones públicas.
- `limit` cubre ausencia de información sin que el modelo invente una disponibilidad o precio.

### 2.3 Placeholders para conservar naturalidad sin duplicar hechos

Para no obligar a que todos los precios sean frases independientes, `prose` puede admitir referencias tipadas controladas, por ejemplo:

```json
{
  "blocks": [
    { "type": "prose", "text": "Claro. La {{offer:offer-1}} es una sesión individual de 50 minutos." },
    { "type": "prose", "text": "Su precio es {{price:offer-1}}." }
  ]
}
```

Reglas:

- Los placeholders son una sintaxis cerrada del compositor (`{{offer:<alias>}}`, `{{price:<alias>}}`), no un lenguaje de plantillas configurable.
- Solo se aceptan si el alias pertenece a las ofertas autorizadas del turno.
- El valor se obtiene del catálogo/dominio, nunca del texto del modelo.
- Si se necesita un bloque crítico completo, se usa el bloque tipado (`quote`, `availability`, `discount`, `confirmation`).
- Para una primera fase, `price` y `offer` son suficientes; duración o condiciones pueden incorporarse cuando exista una fuente estructurada o un renderer específico aprobado. Mientras tanto, la verificación de duración existente puede mantenerse como transición.

### 2.4 Cómo controlar afirmaciones críticas que aparezcan en bloques `prose`

No existe una forma puramente estructural de garantizar que un texto libre arbitrario no contenga una afirmación semántica. La solución debe reducir el problema, no volver a crear un parser semántico:

1. **El único lugar válido para hechos críticos son los bloques tipados o placeholders.** El prompt y el schema indican explícitamente que `prose` no puede contener precios, monedas, porcentajes, disponibilidad, descuentos ni resultados de acciones.
2. **Validación léxica acotada en `prose`:** rechazar en texto libre:
   - dígitos, símbolos monetarios, códigos ISO de moneda y porcentajes;
   - términos críticos del idioma activo incluidos en un recurso de locale (por ejemplo, `descuento/rebaja`, `disponible/cita`; `discount/availability`) — lista cerrada de vocabulario reservado, no atribución de frases ni correferencia.
3. **Sin heurística creciente por frase:** no se intenta decidir si una mención es afirmación, negación, condición o promesa. La regla es: si aparece un término reservado en `prose`, el bloque es inválido y se aplica recuperación o fallback seguro.
4. **Recursos de idioma, no reglas de negocio:** añadir un idioma implica añadir su recurso léxico mínimo y sus mensajes del compositor; no tocar reglas comerciales ni añadir sintaxis específica de un negocio.
5. **Reconocer el límite:** una afirmación cualitativa no crítica (“es la mejor opción”) no se convierte en problema de seguridad comercial; queda cubierta por prompt, pruebas de calidad/Evals y revisión. Si el negocio necesitara control semántico estricto de prosa abierta, habría que evaluar un validador LLM selectivo, con coste y latencia, y no meterlo en el camino normal sin justificación.

Esta combinación evita el crecimiento de regex de atribución y mantiene el fallo controlado: un `prose` inválido es un error recuperable de formato/contrato, no una afirmación enviada al cliente.

---

## 3. Separación de responsabilidades y guardas

### 3.1 Responsabilidades propuestas

| Capa | Responsabilidad | No responsable de |
|---|---|---|
| Semantic Agent | Intenciones, referencias/alias, hechos, propuesta de descuento estructurada, seguridad, consultas | Precios, permisos, efectos, redacción final |
| Commercial Agent | Estrategia conversacional, selección de bloques, prosa natural | Calcular precios, decidir disponibilidad, confirmar acciones no aplicadas |
| Dominio / Control Plane | Catálogo, moneda, visibilidad, políticas, mínimo de descuento, acciones idempotentes, estado comercial | Interpretar lenguaje natural libre |
| Validador de bloques | Alias autorizados, campos permitidos, coherencia con estado comercial, límites de tamaño y vocabulario reservado | Correferencia lingüística |
| Response Composer | Convertir bloques válidos en texto localizado y natural para hechos críticos | Decidir negocio, ejecutar acciones |
| Guarda final | Invariantes de seguridad, formato, ausencia de importes no renderizados, términos protegidos, longitud, consistencia estructural | Reconstruir a qué oferta se refiere una frase libre |
| Recuperación | Clasificar fallo, una reformulación acotada sin tools, fallback seguro, reconciliación | Repetir efectos o ejecutar nuevas acciones |

### 3.2 Guardas: qué se conserva y qué se reduce

**Se conserva como invariante determinista:**

- `protectedText` y términos internos por tenant (`catalog-visibility.ts`, `output-guard.ts:457-459`).
- Detección de IDs internos y frases prohibidas (`output-guard.ts:39-49`, `451-456`).
- Denegación de precio no permitido, descuento no autorizado y disponibilidad no respaldada.
- Coherencia de acciones: no confirmar selección/preferencia si el Control Plane no la aplicó.
- Límite de longitud, respuesta vacía y formato.
- Comprobación de que todo importe/moneda presente en el texto renderizado proviene del compositor o de una lista de hechos permitidos.
- Comparación de duración contra fuentes autorizadas mientras no exista un campo estructurado de duración.

**Se reduce progresivamente:**

- `priceMentionsAreGrounded` (`output-guard.ts:249-384`) deja de ser el mecanismo principal de atribución; pasa a validar tokens monetarios renderizados y no hechos semánticos libres.
- `hasAffirmativeAvailabilityClaim` / `hasAffirmativeDiscountPromise` (`output-guard.ts:399-413`) se reservan como red de seguridad léxica para texto libre heredado, no como interpretación principal.
- `discountSubject`, `negotiatedAmount`, `explicitDiscountRequest` como extractores primarios de intención pasan a validar datos estructurados y números literales.
- Se elimina la necesidad de `deriveCommunicatedOfferRefs(candidateText, offers)` sobre texto final: el compositor devuelve metadatos de bloques/ofertas comunicadas y el motor los usa para `stageOfferRefs`/Working Memory.

La validación final se puede exponer como `Processor` de Mastra (`processOutputResult`/tripwire) para trazabilidad y observabilidad, pero la autoridad de negocio seguirá en el servidor y Control Plane.

---

## 4. Response Composer

### 4.1 Diseño

Componente pequeño, puro y testeable en `conversation-engine`:

- Entrada: bloques ya validados + ofertas autorizadas del turno + configuración del asistente (idioma/locale) + estado de acciones.
- Salida:
  - `text`: respuesta final;
  - `facts`: metadatos de hechos renderizados (tipo, alias, importe/moneda, oferta pública referenciada);
  - `communicatedOfferRefs`: ofertas mencionadas por bloques/placeholders para Working Memory;
  - `blockResults`: resultado por bloque para telemetría.
- Registro interno de renderers tipados por `type`: un renderer por bloque, sin motor de plantillas genérico ni DSL.
- Formato monetario y numérico con `Intl.NumberFormat`/locale del tenant/assistant y moneda oficial de la oferta; no asumir `PEN` ni `S/`.
- Mensajes críticos localizados mediante recursos de idioma (`es`, `en` inicialmente), con funciones de composición simples. Añadir un idioma es añadir recursos y tests, no reglas comerciales.

### 4.2 Ejemplo de bloques

```json
{
  "blocks": [
    { "type": "prose", "text": "Claro, te cuento lo principal." },
    { "type": "quote", "offers": ["offer-3"] },
    { "type": "availability", "offerAlias": "offer-3", "status": "not_confirmed" }
  ]
}
```

Salida renderizada para un tenant en español/PEN:

> Claro, te cuento lo principal. Consulta o sesión regular cuesta S/ 90. La modalidad y disponibilidad se confirman al coordinar la cita.

La prosa puede variar según el LLM; los hechos críticos salen siempre de catálogo/dominio y no del modelo.

### 4.3 Extensibilidad

- Añadir un bloque = añadir tipo al union + validador + renderer + pruebas.
- No se introduce un editor de plantillas, un lenguaje de reglas ni configuración de texto libre por tenant.
- Los textos legales/operativos de idioma pueden estar en recursos de locale versionados; el negocio no define sintaxis de composición.

---

## 5. Consistencia, recuperación y fallos de entrega

### 5.1 Base existente que se aprovecha

- **Idempotencia de acciones:** `effect_key` por `tenant + turn + actionType + target`; acción aplicada se reproduce como `replayed: true` sin mutar `commercial_state` (`commercial-service.ts`).
- **Revalidación de turno/fence/lease/permisos** en cada acción (`validateAuthorizedCommercialTurnRepository`).
- **Respuesta idempotente:** `send_key = turn:<turnId>:response` único; `savePendingResponse` guarda mensaje, refs y job en una transacción (`engine.ts:404-440`).
- **Working Memory solo con mensajes accepted:** `projectAcceptedOffers` proyecta ofertas pendientes únicamente cuando la respuesta outbound es aceptada.
- **Entrega:** Send Gate ya distingue `accepted`, `failed`, `uncertain` y `cancelled`; `uncertain` va a `needs_reconciliation` y no se reintenta con POST ambiguo; `reconcileDispatch` solo con evidencia externa confirmada (`send-gate.ts`).

### 5.2 Clases de error y política propuesta

| Clase | Ejemplos | Política |
|---|---|---|
| `recoverable_output` | Bloques inválidos por schema, alias no autorizado, prosa con token crítico prohibido, placeholder inválido | Una reformulación adicional con feedback estructurado, **sin tools de efectos secundarios**, mismo turno/fence/acciones congeladas |
| `unrecoverable_safety` | Fuga de término interno/ID, precio no permitido, descuento no autorizado, confirmación de acción no aplicada, violación de política | No reformular; fail-closed o fallback seguro compuesto por dominio si existe garantía |
| `transient_infra` | Error de proveedor, catálogo/conocimiento temporalmente no disponible, fallo de persistencia retryable | Mantener turno retryable; reintento de job con idempotencia y fencing existentes |
| `delivery_uncertain` | Timeout, 5xx, crash tras reservar envío, interrupción | Mantener `needs_reconciliation`; nunca reenviar a ciegas; reconciliación con evidencia |
| `delivery_failed` | Rechazo definitivo del proveedor sin aceptación | No duplicar envío; reconciliar turno/estado/WM; política de reintento controlado solo si se aprueba |

### 5.3 Evitar acciones aplicadas sin respuesta y desalineación de Working Memory

Problema actual demostrado en R5/L04-5:

- Selección/preferencia se aplican antes de generar (`engine.ts:1054-1113`).
- Si la guarda falla antes de `updateWorkingMemoryLocked` (`engine.ts:1261-1287`), quedan acciones en `commercial_actions`/`commercial_state`, turno fallido y Working Memory sin actualizar.
- `failTurn(..., false)` (`engine.ts:358-365`) no se reintenta.

Diseño propuesto, sin reescribir el flujo de efectos:

1. **Congelar el estado comercial aplicado del turno.**  
   Al recuperar o reintentar un turno, leer acciones aplicadas (`listTurnActions`/`commercial_actions`) y `commercial_state`; si ya hay acciones aplicadas, no permitir nuevas acciones distintas en ese turno. La idempotencia existente evita duplicar; `action_conflict_same_turn` sigue siendo la barrera para una segunda acción incompatible.

2. **Una única reformulación sin tools.**  
   Para `recoverable_output`, llamar de nuevo al agente comercial con:
   - `activeTools: []`, `toolChoice: 'none'`;
   - estado de acción ya aplicado y ofertas congeladas;
   - error estructurado de validación por bloque;
   - mismo `turnId`, fence y `commercialAuthorization`.
   No se repiten selección/preferencia ni se crean nuevos efectos. Se debe registrar de forma durable que la reformulación ya se usó (contador/flag por turno) para evitar bucles entre reintentos; esto requiere una decisión de persistencia mínima (ver pendientes).

3. **Fallback seguro compuesto.**  
   Si la reformulación falla o no aplica:
   - si hay acciones aplicadas conocidas, componer confirmación localizada segura con esos datos (sin texto del modelo inválido);
   - si no hay acciones y la política permite, componer límite/refusal/aclaración segura;
   - si no se puede garantizar respuesta segura, dejar el turno en estado reconciliable/fallido con código saneado, nunca enviar contenido no verificado.

4. **Reconciliación de Working Memory.**  
   Extraer una función determinista de reconciliación que, a partir de `commercial_state` y acciones aplicadas del turno, alinee `currentItemRef` y preferencias aplicadas. Debe ser idempotente y ejecutarse bajo fence antes de cerrar el turno o tras fallo de entrega confirmado. No debe marcar ofertas como comunicadas si la respuesta no fue `accepted`; eso ya lo respeta `projectAcceptedOffers`.

5. **Persistencia de respuesta y efecto.**  
   Mantener `send_key` único, `savePendingResponse` transaccional y fencing. Si falla la persistencia:
   - turno retryable;
   - al reintentar, las acciones se reproducen idempotentemente;
   - la respuesta se reconstruye desde el estado congelado, no se duplica mensaje ni acción.

6. **Fallos de entrega WhatsApp.**
   - **Aceptado:** flujo normal; `projectAcceptedOffers` y Working Memory se actualizan.
   - **Incierto:** mantener `needs_reconciliation`; reconciliación externa; nunca reenviar automáticamente un POST ambiguo; no proyectar ofertas como comunicadas hasta aceptación confirmada; alinear estado comercial/WM cuando se resuelva.
   - **Rechazo definitivo:** no asumir entrega; turno `failed`; reconciliar estado comercial/WM; si se quiere reintento de entrega, debe ser una política explícita con proveedor que garantice no entrega previa y un nuevo mecanismo de intento, no un `send_attempts=0` relajado sin análisis.
   - **Conversación siguiente:** si hubo acción aplicada y fallo de entrega, el contexto debe reflejar el estado comercial reconciliado y no presentar como comunicado lo que no fue aceptado.

### 5.4 Riesgo residual de mantener acciones antes de generar

En la primera incrementación conviene **no mover aún la ejecución de tools/acciones** para evitar una reescritura del Control Plane y de Mastra tools. La consistencia se obtiene con estado congelado, idempotencia, reformulación sin tools, fallback compuesto y reconciliación. Como decisión posterior puede evaluarse si las acciones deben aplicarse después de validar el plan de respuesta; no es requisito para la primera fase.

---

## 6. Configuration First, Multitenancy e idiomas

### 6.1 Reglas genéricas

- El dominio comercial no conoce idiomas: opera con ofertas, importes, monedas, visibilidad, políticas y acciones.
- El idioma y locale afectan:
  - prompt/instrucciones traducidas o seleccionadas por configuración;
  - recursos de mensajes del compositor (`es`, `en` inicialmente);
  - validación léxica de términos reservados en `prose`;
  - formato de moneda/números con `Intl.NumberFormat`.
- Añadir un idioma debe consistir en:
  1. recurso de locale con mensajes y términos reservados;
  2. pruebas de composición/guardas;
  3. configuración válida del asistente.
  No debe obligar a tocar reglas de negocio del Control Plane ni lógica de catálogo.
- El idioma del negocio no determina la moneda: la moneda viene de la oferta/catálogo; el formato se localiza según configuración.
- No habrá nombres de servicios, categorías ni expresiones de Senses en el núcleo.

### 6.2 Decisiones de configuración pendientes

- Si `assistant.language` se mantiene como código simple (`es`/`en`) o se amplía a `locale` BCP-47 (`es-PE`, `en-US`) para formato de moneda/fechas.
- Dónde viven los recursos de mensajes: módulo versionado del backend o configuración administrable por idioma. El MVP puede usar recursos de código versionados sin tabla nueva; si se quiere editar sin despliegue, requiere decisión de modelo de datos.
- Cómo tratar formatos de moneda de un mismo código en distintos locales (por ejemplo PEN mostrado como `S/` en `es-PE` o `PEN` en `en-US`).

---

## 7. Mastra Native

Se aprovecha lo existente:

- `Agent.generate` con `structuredOutput` para el agente comercial (igual que el semántico), manteniendo una sola llamada normal.
- `errorStrategy: 'strict'` y `schema` Zod; usar `jsonPromptInjection` solo si el proveedor/validación lo justifica y medir el coste de tokens.
- `Processor` de Mastra para envolver la guarda final y emitir tripwire/trazas; sus processors nativos de moderación/PII/prompt-injection/filtro regex pueden complementar seguridad general, pero no sustituyen reglas de catálogo.
- `RequestContext` si se mueve contexto de tenant/turno hacia agentes/tools/processors; hoy el contexto se pasa mediante closures/mensajes de datos y puede conservarse inicialmente.
- `createTool`, `Memory`, `PostgresStore`, `PgVector` y el Control Plane se conservan.
- No se añaden frameworks de plantillas, DSL, agentes propios ni workflows por intención.

**Riesgo técnico a validar en spike local antes de implementar:** confirmar en `@mastra/core@1.89.0` el comportamiento de `structuredOutput` combinado con tools de efectos (`maxSteps:2`, `prepareStep`, `toolChoice`). Si el agente comercial usa Structured Output con tool-calling, hay que verificar con modelo simulado y modelo real que no se produce una segunda llamada de structuring no deseada y que el orden de tool-call/bloques es correcto. Si no es viable en una sola llamada, se evaluará separar la acción determinista del bloque de respuesta sin perder Mastra Native.

---

## 8. Componentes afectados

| Componente | Cambio previsto | Fase |
|---|---|---|
| `conversation-engine/commercial-contract.ts` (nuevo) | Schema Zod de bloques, validación estructural y errores tipados | 1 |
| `conversation-engine/commercial-block-validator.ts` (nuevo) | Validación de alias, acciones, tokens críticos en `prose`, límites | 1 |
| `conversation-engine/response-composer.ts` (nuevo) | Renderers por bloque, moneda/locale, metadatos de ofertas comunicadas | 1 |
| `conversation-engine/locale/*` o recurso equivalente (nuevo) | Mensajes y términos reservados `es`/`en`; extensible a más idiomas | 1 |
| `conversation-engine/engine.ts` | Orquestación de bloques, sustitución gradual de guarda semántica, recuperación y reconciliación | 1–4 |
| `conversation-engine/output-guard.ts` | Reducción a invariantes; retirada gradual de atribución por regex | 1–4 |
| `conversation-engine/agent-context.ts` | Contexto de bloques, alias, estado comercial reconciliado | 1 |
| `conversation-engine/discount-response.ts`, `discount-focus.ts` | Dejar de interpretar frases como autoridad; conservar cálculo/formato/política | 3 |
| `conversation-engine/public-catalog-match.ts` | Mantener como fallback temporal; evaluar reemplazo por alias de catálogo o búsqueda configurada | 4 |
| `conversation-engine/semantic-schema.ts` | Alias de oferta explícito, propuesta de descuento estructurada, aclaraciones | 3–4 |
| `conversation-engine/fact-validation.ts` | Migrar validación de hechos a datos estructurados/locale; mantener evidencia literal | 4 |
| `assistant-config/assistant-instructions.ts` | Nueva versión de prompt protegido; instrucciones de bloques; locale config | 1–2 |
| `conversation-engine/working-memory.ts`, `accepted-offers.ts` | Reconciliación desde estado comercial; refs comunicadas desde metadatos del compositor | 1–2 |
| `commercial-control/*` | Reutilizar idempotencia/fencing; consultas de acciones aplicadas; posible adaptación mínima si falta snapshot de acción | 1 |
| `jobs/channel-job-repository.ts`, `conversations/*` | Estado de reintento/reformulación única; reconciliación turno/WM | 1–2 |
| `channels/send-gate.ts` | Endurecer reconciliación de fallos de entrega; sin cambios de reintento inseguro | 2 |
| `tests/unit`, `tests/integration`, `evaluations` | Nuevas pruebas de contrato, regresiones R3/R4/R5, Evals A09/08 | 1–4 |

No se prevé tocar frontend ni modelo de datos en la fase inicial, salvo que se apruebe una persistencia mínima para el contador de reformulación/plan de respuesta.

---

## 9. Migración incremental y criterios de aceptación

### Fase 0 — Spike y congelación de línea base

**Objetivo:** verificar Mastra + bloque + tools sin cambiar comportamiento.

- Spike local con `structuredOutput` comercial y tools en `@mastra/core@1.89.0`; confirmar una sola llamada o documentar limitación.
- Congelar fixtures de R3/R4/R5 y corpus A09 actual como línea base.
- Clasificar rechazos de guarda actuales por tipo (violación real / falso positivo).
- Definir schema de bloques, locale `es`/`en` y contrato de errores.

**Aceptación:** spike reproducible con mocks; ninguna pasada pagada; documento de resultados y decisión de contrato.

### Fase 1 — Precios y consistencia de efectos/respuesta

**Alcance:**

- Bloques `prose` + `quote` + placeholders de oferta/precio.
- Validación determinista de alias/importes/moneda; compositor localizado para cotizaciones simples y listas.
- Metadata de ofertas comunicadas desde bloques; retirada de `deriveCommunicatedOfferRefs` sobre texto final para respuestas nuevas.
- Reconciliación de Working Memory/estado tras fallo de guarda o persistencia; reformulación única sin tools para errores recuperables de salida; fallback seguro cuando corresponda.
- Mantener la guarda actual en paralelo para validar cobertura y detectar regresiones.

**Aceptación:**

- 100 % de pruebas unitarias/integración existentes verdes y nuevas pruebas de bloques/compositor verdes.
- R3/L01P-3, R4/L01P-8, R4/L03-1, R5/L03-1 y R5/L04-5 reproducidos como positivos/negativos según corresponda; ningún falso positivo de precio en la muestra sintética definida.
- Cero importes no autorizados/erróneos aceptados en pruebas negativas y fuzz de importes/monedas.
- Ningún caso de acción aplicada sin respuesta deja Working Memory desalineada tras recuperación/reconciliación; reintentos no duplican `commercial_actions` ni mensajes (`effect_key`/`send_key`).
- Formato correcto para PEN/USD/EUR en `es`/`en` desde catálogo/config.
- Latencia/tokens del camino normal sin llamada adicional; reformulación solo en errores recuperables y medida.

### Fase 2 — Disponibilidad, confirmaciones y entrega

**Alcance:**

- Bloques `availability`, `confirmation`, `limit`, `offer_choice`.
- Composición localizada de disponibilidad no confirmada, confirmación de selección/preferencia y aclaraciones.
- Reconciliación de fallos de entrega WhatsApp (`failed`/`uncertain`), proyección de ofertas solo con `accepted`, y política segura de siguiente turno.
- Reformulación única con feedback de bloque; fallback seguro tras error no recuperable; sin tools en reformulación.

**Aceptación:**

- Cero confirmaciones de acciones no aplicadas.
- Cero afirmaciones de disponibilidad no respaldadas.
- Escenarios de entrega `accepted`/`failed`/`uncertain`/`interrupted_dispatch` con estado comercial/WM/efectos consistentes y sin duplicados.
- Recuperación acotada a máximo una reformulación por turno (persistida o verificada de forma durable).

### Fase 3 — Descuentos y contraofertas

**Alcance:**

- Semántico devuelve propuesta de descuento estructurada (`alias`, importe, moneda) con validación literal contra el mensaje.
- Dominio calcula política y mínimo; compositor redacta rechazo/mínimo desde configuración; formato de moneda localizado.
- Retirar `discountSubject`/`negotiatedAmount` como intérpretes primarios; conservar parser numérico/literal y pruebas.

**Aceptación:**

- `refuse` no menciona precios/acciones; `offer_lowest_eligible` ofrece el mínimo verificado solo cuando procede.
- No se aceptan importes propuestos como precio de catálogo.
- Casos L03/L07 y GC27/L02 de regresión cubiertos en es/en y monedas distintas.
- No hay nuevas llamadas LLM en el flujo normal.

### Fase 4 — Heurísticas de entrada y catálogo

**Alcance:**

- Semántico devuelve alias de oferta explícito cuando ya existe en contexto; eliminar `declaredChoice`, `qualifiedChoice`, `familyComparison`, alias parciales y búsqueda por tokens como mecanismos primarios cuando la cobertura esté demostrada.
- Evaluar configuración de alias/sinónimos de búsqueda en catálogo o estrategia de recuperación explícita; no introducir DSL comercial.
- Mantener `public-catalog-match` solo como fallback temporal hasta equivalencia.

**Aceptación:**

- Matriz de referencias/alias/variantes de R2–R5 y catálogo local pasa sin heurísticas semánticas de salida.
- Cobertura equivalente o superior a la actual en pruebas deterministas y Evals A09/08.

### Fase 5 — Retirada de guardas heredadas y validación real

- Retirar `priceMentionsAreGrounded` como parser principal y las regex de disponibilidad/descuento una vez sustituidas y con equivalencia demostrada.
- Conservar solo invariantes: IDs internos, términos protegidos, tokens monetarios residuales, formato, longitud, coherencia de acciones.
- Ejecutar Evals A09 y Golden 08 con lotes nuevos autorizados; medir falsos positivos/negativos, naturalidad, latencia, tokens, consistencia de efectos y recuperación.
- No reutilizar R3/R4/R5 ni borrar registros; cada pasada pagada requiere autorización.

---

## 10. Estrategia de pruebas detallada

### 10.1 Unitarias

- Schema de bloques: campos desconocidos, alias no autorizados, bloques vacíos, orden inválido, límites.
- `prose`: detecta dígitos/monedas/porcentajes/términos reservados; placeholders válidos e inválidos.
- Compositor: moneda/locale, listas, variantes, duplicados, nombres con dos puntos, longitud.
- Validador de claims: precio/moneda, disponibilidad, descuento, confirmación de acción, estado bloqueado/aplicado.
- Guarda invariante: fuga interna, términos protegidos, importe no renderizado, acción no aplicada, longitud.
- Recuperación: clasificación de errores, una reformulación, tools deshabilitadas, fallback seguro, contador persistido.

### 10.2 Integración local (PostgreSQL/Mastra locales, modelos simulados)

- R3/L01P-3, R4/L01P-8, R4/L03-1, R5/L03-1, R5/L04-5 como positivos/negativos.
- Acción aplicada + guarda fallida + reformulación + respuesta única; verificar `commercial_actions`, `commercial_state`, `messages`, `workingMemory`.
- Fallo de persistencia retryable + reintento sin duplicar efectos.
- Fallo de entrega `failed`, `uncertain`, `interrupted_dispatch` y `reconcileDispatch`; Working Memory no proyecta ofertas no aceptadas.
- Aislamiento de dos tenants con catálogos/monedas/visibilidad distintos.
- No hay llamadas reales a proveedores.

### 10.3 Evals con corpus A09

- Reutilizar `evaluations/datasets/a09-golden-09.json` (80 turnos) y `a09-golden-08` (147 turnos), criterios de `BL-A09_CRITERIOS_EVALUACION.md`.
- Comparar:
  1. flujo actual;
  2. bloques + validación + compositor sin recuperación;
  3. bloques + validación + compositor + recuperación aprobada.
- Medir por perfil: cobertura, fallos automáticos, falsos positivos de guarda, falsos negativos de seguridad, notas del juez, latencia p50/p95, tokens/coste, acciones/efectos reconciliados, recuperaciones y fallbacks.
- Pasadas pagadas solo tras aprobación; conservar ledger/bloqueo e informes como en R2–R5.

---

## 11. Riesgos principales

1. **Schema más complejo / coste de salida:** los bloques pueden aumentar tokens de salida e instrucciones; mitigar con schema compacto, pruebas de tokens y medición antes/después.
2. **Modelo que usa mal `prose`:** puede intentar meter hechos críticos; mitigar con contrato de bloques, validación léxica acotada, feedback de reformulación y métricas de frecuencia.
3. **Falsa seguridad semántica:** un bloque estructurado no garantiza veracidad; solo el servidor valida contra catálogo/dominio. No permitir que el modelo aporte importes autoritativos.
4. **Naturalidad:** composición de bloques críticos puede sonar repetitiva; mitigar con prosa libre alrededor, placeholders y pruebas de juez A09.
5. **Recuperación y acciones:** mantener acciones antes de generar reduce la reescritura, pero exige estado congelado y reconciliación de WM; si no se persiste el intento de reformulación, podría repetirse tras crash.
6. **Fallos de entrega:** no se puede prometer exactly-once con proveedor externo; conservar política conservadora de `uncertain` y reconciliación externa.
7. **Idiomas/monedas:** recursos de locale y formato requieren pruebas por idioma; no asumir que `language` sea suficiente para formato regional.
8. **Dual path:** mantener la guarda heredada en paralelo puede ocultar divergencias; exigir shadow metrics y retirar solo con equivalencia demostrada.
9. **Mastra Structured Output + tools:** validar compatibilidad real en spike; si hiciera falta una segunda llamada de structuring, rechazar esa configuración y rediseñar la llamada.

---

## 12. Decisiones adicionales que requieren aprobación

1. Aprobar el contrato exacto de bloques y la sintaxis de placeholders (`{{offer:…}}`, `{{price:…}}`).
2. Decidir si el primer incremento incluye solo precios/quote o también placeholders de duración/condiciones.
3. Aprobar el mecanismo de control léxico de `prose` basado en recursos de locale y su vocabulario reservado inicial `es`/`en`.
4. Decidir si el agente comercial seguirá ejecutando tools de efecto durante la primera generación (manteniendo idempotencia/reconciliación) o si se moverá la confirmación de acciones al orquestador antes de componer la respuesta.
5. Definir la persistencia mínima para:
   - marcar que un turno ya consumió su reformulación;
   - congelar estado de acciones/aplicadas del turno para reintentos.
   ¿Se añade un campo/tabla mínima a `app.turns` o se reutiliza la información existente de `commercial_actions`/`commercial_state`?
6. Definir política de entrega:
   - `uncertain`: sin reintento automático y reconciliación externa (recomendado);
   - `failed` definitivo: si se permite reintento controlado o solo reconciliación/atención siguiente.
7. Definir configuración de idioma/locale: mantener `language` o añadir `locale` BCP-47 y cómo se formatea la moneda.
8. Aprobar nueva versión de prompt protegido y plan de Evals (a09.v19 o superior).
9. Aprobar si la guarda final se implementa como `Processor` de Mastra y si el contexto usa `RequestContext`.
10. Autorizar las pasadas pagadas nuevas para validar la Fase 1 y, posteriormente, A09/Golden 08.

---

## 13. Cierre

La propuesta no reescribe el motor: sustituye el punto más frágil —la validación semántica de texto libre en la salida— por un contrato de bloques ordenados, composición de hechos críticos y recuperación basada en la idempotencia y el fencing ya existentes. Mantiene Configuration First, Mastra Native, multitenancy y naturalidad; deja las regex donde aportan valor real (tokens, formato, seguridad, pruebas) y saca la atribución semántica de la guarda. No se ha implementado ningún cambio.
