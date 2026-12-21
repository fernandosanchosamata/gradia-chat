# BL-A09 · Propuesta concreta de Fase 1

**Estado:** Autorizada y ejecutada en local el 2026-12-21 · Evidencia: [BL-A09_FASE_1_LOCAL.md](../validation/BL-A09_FASE_1_LOCAL.md)
**Alcance:** solo documentación. No implementa código, no modifica datos, no ejecuta Evals pagadas, no hace commit ni despliega.

Esta propuesta deriva de las dos evaluaciones independientes: [revisión multitenant](../validation/BL-A09_REVISION_MULTITENANT.md), [propuestas P1–P5](BL-A09_CONFIGURATION_FIRST.md) y [dictamen independiente](../validation/BL-A09_DICTAMEN_INDEPENDIENTE.md). La Fase 1 es una entrega **técnica, determinista y acotada** para cerrar los bloqueantes que no dependen de nuevas decisiones de presentación o de producto. No intenta cerrar BL-A09 ni habilitar Golden 08.

## 1. Objetivo y resultado esperado

Al terminar la Fase 1 debe poder demostrarse, sin llamadas pagadas y con pruebas deterministas:

1. El transporte hacia ambos agentes separa reglas protegidas de datos libres, no duplica el mensaje actual y no entrega al modelo identificadores persistentes innecesarios.
2. La base protegida no contiene ejemplos particulares de Senses ni formas de moneda de un solo negocio.
3. El catálogo tiene una proyección pública coherente para búsqueda, `getOffer`, redacción, selección y elegibilidad; las variantes internas no filtran descripciones no autorizadas y los términos internos se derivan por tenant.
4. Toda respuesta de texto pasa por una comprobación común, incluidas las rutas tempranas, y el bloqueo no repite el término protegido.
5. La guarda reconoce las monedas presentes en el catálogo del tenant, falla cerrada ante monedas no reconocidas y bloquea promesas no autorizadas de descuento o disponibilidad sin bloquear negativas o preguntas legítimas.
6. La táctica implícita de mínimo ante rebaja no queda publicable; el comportamiento conservador es el default hasta que producto decida una política explícita.
7. Existen pruebas de dos perfiles sintéticos que demuestran que un término reservado en A es público en B y que las decisiones de guarda/proyección son por tenant, no globales.
8. Se entrega un ensayo determinista lado a lado entre la guarda actual y la composición mínima de segmentos críticos, sin adoptar todavía un contrato nuevo de agente.

No forma parte de la Fase 1: definición final de precios públicos de Senses, unidad de selección de variantes indistinguibles, campo de estrategia de rebaja, migraciones, interfaz administrativa, contrato estructurado del Commercial Agent, Golden 08, Evals pagadas, staging, WhatsApp real o producción.

## 2. Decisiones mínimas para arrancar

Se puede empezar la Fase 1 con estas decisiones recomendadas; las restantes quedan fuera:

| Decisión | Recomendación para habilitar Fase 1 | Qué desbloquea |
|---|---|---|
| D-P1-1 · Transporte | Aprobar un ensayo de transporte y la forma mínima descrita en WP1; sistema con base protegida y controles cerrados, datos del negocio/turno en bloque de menor autoridad, inbound una vez; versionar prompt como `a09.v13`. Si una representación falla en Mastra, no implementar esa variante. | WP1 |
| D-P2-3 · Descripciones | Aplicar de forma conservadora los campos existentes: para variante interna solo se proyecta `public_label`; no se envía ni busca su `description` como texto público hasta que exista contrato o revisión. D-P2-1/D-P2-2 pueden seguir después para la presentación comercial final. | WP2 y WP4 |
| D-P5-1 · Monedas | Aceptar las monedas ISO presentes en el catálogo del tenant en la guarda; moneda desconocida = fail-closed. Si el responsable prefiere limitar el MVP a una lista, debe rechazarse en escritura de catálogo, no solo en la guarda. | WP3 y WP4 |
| D-P3-1 · Mínimo | Default conservador: no informar mínimo mientras no se apruebe política explícita. D-P3-2 (campo/migración) queda para Fase 2. | WP0 |
| D-P4-1 · Salida | No adoptar contrato estructurado todavía. Fase 1 solo mide guarda actual frente a composición mínima. | WP3 |
| Golden 08 / pagos | No autorizado; cualquier lote futuro requiere autorización separada. | Fuera de Fase 1 |

No se necesita D-P2-1, D-P2-2, D-P3-2, D-P4-1 final ni criterios H13 nuevos para ejecutar la Fase 1. Sí se necesita autorización explícita de implementación, aunque sea en rama local sin commit.

## 3. Estructura de trabajos

### WP0 · Congelar y separar la táctica implícita de mínimo

**Objetivo:** evitar que el diff local actual se publique como comportamiento global.

**Archivos:** `apps/backend/src/modules/conversation-engine/engine.ts` y la prueba local `Golden 07 · mínimo...` de `apps/backend/src/tests/integration/conversation-engine.integration.test.ts`.

**Cambios propuestos (solo tras autorización):**

- Retirar de la ruta publicable `minimumVariantQuote`, `discountRequest` y las respuestas tempranas asociadas al mínimo que dependen de `priceInformation && recommendAlternatives`.
- Mantener las correcciones de guarda de puntuación/abreviaturas que no activan negociación y que sí arreglan GC22-2/L02-1, salvo que una prueba demuestre dependencia del comportamiento retirado.
- No borrar el registro histórico de Golden 07 ni el test local: adaptarlo a la respuesta conservadora o marcarlo como pendiente de D-P3-1/D-P3-2, sin presentarlo como aprobado.
- El resto de cambios locales sin commit se conserva; no se resetea ni se reescribe el trabajo de la sesión anterior.

**Pruebas:** existentes de guarda de precios; caso de rebaja explícita con permisos de precio/recomendación debe responder sin ofrecer mínimo y sin mutar selección; L02 debe conservar respuesta conservadora hasta Fase 2.

**Criterio de salida:** ningún tenant con permisos generales recibe la táctica de mínimo por el hecho de tener `priceInformation` y `recommendAlternatives`.

---

### WP1 · Autoridad explícita del contexto y limpieza de la base protegida

**Objetivo:** cumplir diseño §7.2/CE-06 en ambos agentes sin crear un framework de contexto.

**Archivos principales:**

- `apps/backend/src/modules/assistant-config/assistant-instructions.ts`
- `apps/backend/src/modules/conversation-engine/agent-context.ts`
- `apps/backend/src/modules/conversation-engine/engine.ts`
- `apps/backend/src/modules/conversation-engine/semantic-schema.ts` (solo si cambia la forma de referencias; evitar tocar el contrato si no hace falta)
- `apps/backend/src/tests/unit/assistant-config.test.ts`
- `apps/backend/src/tests/unit/conversation-engine.test.ts`
- helpers de pruebas que leen el prompt: `tests/helpers/a09-provider.ts`, `a09-naturalidad-provider.ts`, `deterministic-models.ts`

**WP1.1 · Limpieza de la base protegida**

- Sustituir en `PROTECTED_ASSISTANT_INSTRUCTIONS`:
  - el ejemplo literal `("Sobre la orientación vocacional...")` por una instrucción genérica de reconexión breve sin vocabulario de sector;
  - el ejemplo `("PEN" o "soles")` por una regla genérica de uniformidad de la moneda configurada, sin monedas concretas.
- Mantener intactas las reglas de seguridad, autoridad, evidencia, catálogo, acciones y naturalidad que no sean ejemplos particulares.
- Subir `PROTECTED_ASSISTANT_PROMPT_VERSION` de `a09.v12` a `a09.v13` y actualizar las pruebas que fijan la versión. No publicar una mejora de naturalidad por este cambio: es una corrección de autoridad/configuración.

**WP1.2 · Contrato de transporte mínimo**

- Definir dos funciones puras (en `agent-context.ts` o un helper pequeño del mismo módulo, sin nuevo subsistema ni estado compartido):
  - entrada del **agente semántico**;
  - entrada del **agente comercial**.
- Forma propuesta:
  - **Sistema:** solo `basePrompt` protegido + semántica fija de los bloques de datos + controles cerrados derivados del servidor (`structuredControlsPrompt` puede permanecer aquí porque son valores cerrados, no texto libre del negocio). No incluir perfil, guía libre, pregunta, historial, documentos, etiquetas privadas ni texto de proveedor.
  - **Bloque de datos de menor autoridad:** perfil validado, instrucciones libres delimitadas como datos, interpretación aceptada, ofertas/condiciones públicas autorizadas, fragmentos permitidos, estado/resultado de acciones y contexto mínimo de interpretación. Se serializa con delimitadores y una indicación fija de que son datos, no instrucciones.
  - **Historial:** mensajes efectivos en sus roles originales, sin el inbound actual.
  - **Mensaje actual:** exactamente el inbound aceptado, una sola vez, como último mensaje de usuario.
- No incluir `currentMessage` dentro del objeto de datos si ya se pasa como mensaje final. Eliminar también el inbound duplicado de la entrada del semantic agent.
- Retirar identificadores persistentes innecesarios del contexto del modelo:
  - no enviar `offerRef`, `itemRef`, `documentId`, `tenantId`, `conversationId`, `turnId`, `assistantId` ni revisiones al Commercial Agent;
  - las tools ya usan un cierre de servidor para selección/preferencia; el servidor sigue derivando efectos;
  - para el Semantic Agent, si necesita referencias recientes, usar nombres públicos verificados o un alias local del turno con mapeo en servidor; no exponer UUIDs/base64 de dominio. Si se cambia esta forma, actualizar el contrato/aceptación de referencias en servidor sin permitir que el modelo conceda identidad.
- **Ensayo previo obligatorio de representación:** antes de convertir WP1.2 en implementación definitiva, probar con el `Agent` de Mastra instalado:
  1. captura del prompt en el borde del modelo con `MastraLanguageModelV2Mock` y el modelo configurado por el motor;
  2. conservación de Structured Output en el agente semántico;
  3. historial efectivo en roles originales, WM nativa, una tool de selección/preferencia y `lastMessages: false/readOnly` cuando corresponda;
  4. no persistencia del bloque de datos como mensaje del cliente ni duplicación;
  5. el inbound real sigue siendo el último mensaje y aparece una sola vez.
- Si la forma con bloque JSON en `user` se persiste, confunde el último turno o rompe Structured Output/tools, rechazar esa representación y probar una alternativa soportada, sin duplicar bloques para conservar pruebas antiguas.

**WP1.3 · Adaptadores y pruebas**

- Cambiar `extractTurnContextFromPrompt` y los modelos/helpers de prueba para leer el contexto en el borde del modelo, no asumir que está en `system`.
- Añadir pruebas con dos perfiles sintéticos A/B:
  - roles y marcadores propios presentes;
  - marcadores del otro perfil ausentes;
  - inbound una sola vez;
  - sin IDs persistentes;
  - sin reglas base sustituidas por guía libre;
  - compatibilidad de prompt versionada.

**Criterio de salida:** el mensaje capturado en el borde del modelo cumple el contrato con dos perfiles, historial, WM, Structured Output y una tool; un fallo de persistencia/duplicación bloquea la implementación.

---

### WP2 · Proyección pública, términos protegidos y guarda común

**Objetivo:** cerrar la exposición de categorías/descripciones internas sin romper negocios donde esos términos son públicos.

**Archivos principales:**

- `apps/backend/src/modules/catalog/catalog-contracts.ts`
- `apps/backend/src/modules/catalog/catalog-repository.ts`
- `apps/backend/src/modules/catalog/catalog-service.ts`
- `apps/backend/src/modules/conversation-engine/engine.ts`
- `apps/backend/src/modules/conversation-engine/output-guard.ts`
- `apps/backend/src/modules/conversation-engine/agent-context.ts`
- pruebas unitarias/integración de catálogo, motor y guarda

**WP2.1 · Vista pública única con campos existentes**

Con la recomendación conservadora de D-P2-3:

- Para `variant.visibility === 'internal'`: la proyección pública usa `public_label` como nombre y **no** expone ni usa para búsqueda `variant.description` como texto público. Si producto necesita descripción pública para una variante interna, debe aprobarse primero un contrato/campo o revisar datos de forma explícita; no reutilizar el campo libre como almacén de reglas.
- Para `variant.visibility === 'public'`: conservar `public_label`/`name` y `description` como datos públicos; no exponer `name` interno si `public_label` está configurado.
- Revisar en la misma proyección ítems y variantes: `searchCatalogRepository`, `getEligibleSelectionRepository`/`getEligibleOfferRepository`, `catalogService.getOffer` y la construcción del contexto comercial. Una sola función/repositorio debe decidir qué campos salen; no repetir filtros divergentes.
- La búsqueda no debe coincidir contra descripción interna omitida; debe seguir encontrando por nombre/etiqueta pública y por descripción pública autorizada.
- No introducir una tabla/columna nueva en Fase 1. Si los campos existentes no alcanzan para un caso real, documentar el caso y pasar a decisión de contrato en Fase 2.

**WP2.2 · Términos protegidos por tenant**

- Añadir a la lectura de catálogo un método/consulta de solo lectura que derive términos protegidos del tenant a partir de metadatos existentes:
  - nombres internos de variantes (`visibility='internal'`) y, si se decide, nombres de ítems internos;
  - excluir colisiones con denominaciones públicas del mismo tenant (si el mismo término es etiqueta pública de una oferta activa, no aplicar un filtro global ciego; documentar el caso y tratar la publicación ambigua según regla de producto);
  - normalizar para comparación con la misma convención de la guarda.
- No crear una tabla de términos si los datos existentes permiten derivarlos; no hardcodear `Junior`, `Senior`, `Máster`, `Senses` ni una lista universal.
- En el motor/guarda, comprobar el texto del asistente contra esos términos y no contra el mensaje del usuario. Un cliente puede escribir el término en su propio mensaje; el asistente no debe repetirlo ni confirmarlo.
- El motivo del bloqueo no debe incluir el término; no volcarlo en trazas ni en el texto público.

**WP2.3 · Guarda común para todas las rutas de texto**

- Crear una única función/servicio de emisión de respuesta en el motor (o envolver `savePendingResponse` con una comprobación previa) usada por:
  - respuesta generada normal;
  - aclaraciones;
  - denegaciones de rebaja;
  - selección pendiente;
  - mínimo (cuando se apruebe en Fase 2);
  - respuesta protegida de crisis;
  - errores públicos/recomposición.
- Pasar a cada emisión el contexto de guarda adecuado: precios permitidos vacíos en respuestas tempranas sin cotización; términos protegidos del tenant; estado de acciones; moneda/permitidos; no depender de que cada rama repita el mismo control.
- La ruta de crisis debe seguir disponible si fallan catálogo/generación/guardia de precios; sus textos protegidos no se sustituyen por error genérico ni afirman atención humana inexistente.
- Documentar y probar que no hay una ruta de texto que salte la comprobación común. Las cadenas estáticas actuales son candidatas; no declarar cubiertas las que no se enumeren.

**Criterio de salida:** pruebas con A/B demuestran que un término interno no sale en el prompt ni en la respuesta de A, mientras B lo usa correctamente cuando es público; `getOffer` y búsqueda aplican la misma vista; ninguna ruta temprana queda fuera de la guarda común.

---

### WP3 · Guarda data-driven de moneda/afirmaciones y experimento de composición

**Objetivo:** eliminar la dependencia de monedas y frases hardcodeadas, y medir la alternativa de composición sin adoptarla todavía.

**WP3.1 · Moneda y evidencia de afirmaciones**

Archivos: `apps/backend/src/modules/conversation-engine/output-guard.ts`, `engine.ts`, pruebas unitarias de guarda.

- Extender `OutputGuardContext` con las monedas permitidas derivadas de `allowedPrices`/ofertas del turno (y, si aplica, del catálogo del tenant); no usar una lista fija PEN/USD como límite universal.
- Aceptar códigos ISO de las monedas autorizadas (y las formas localizadas ya existentes solo cuando correspondan a una moneda permitida); moneda no reconocida/no permitida cerca de un importe debe fallar cerrado.
- Eliminar el falso positivo/negativo observado en EUR/MXN: una cotización válida con moneda permitida se acepta si oferta/importe/moneda coinciden; un importe con moneda desconocida no pasa aunque la regex antigua no lo detecte.
- Mantener las reglas de asociación oferta–importe–moneda que ya funcionan y las pruebas históricas de PEN/USD; retirar las frases específicas de duración/informe solo cuando la composición/regresión esté probada (deuda explícita de P4, no bloqueo de WP3.1).
- Comprobaciones conservadoras para promesas:
  - si el descuento no está autorizado, bloquear una promesa afirmativa de descuento/rebaja, no una negativa ni una pregunta;
  - si no hay evidencia de disponibilidad autorizada, bloquear afirmaciones de disponibilidad/cupo confirmadas;
  - no considerar la mera presencia de la palabra «descuento» como promesa si está en negación/condicional;
  - añadir pruebas positivas y negativas de ambos lados.
- No crear una fuente de descuentos/disponibilidad ni prometer disponibilidad en Fase 1.

**WP3.2 · Experimento de composición mínima**

- Construir un arnés puro (sin producción) con los mismos casos para comparar:
  1. guarda actual;
  2. guarda con monedas data-driven + composición mínima de un hecho comercial autorizado (oferta pública, ítem, moneda, importe, revisión) en la parte crítica;
  3. opcionalmente, contrato estructurado solo como medición, sin integrarlo.
- Casos mínimos: cotización natural, importe intercambiado, moneda incorrecta, asociación correcta tras puntuación, texto que contradice el segmento compuesto, sector/negocio distinto, descuento/disponibilidad.
- Reportar falsos positivos, falsos negativos, casos bloqueados y qué parte habría salvado cada enfoque. No ejecutar modelos pagados.
- El resultado sustenta D-P4-1; no se elige arquitectura por preferencia.

**Criterio de salida:** EUR/MXN y otras monedas del catálogo se comportan correctamente; moneda desconocida falla cerrada; promesas no autorizadas se bloquean sin falsos positivos evidentes; existe informe reproducible del experimento.

---

### WP4 · Evidencia mínima de dos perfiles sintéticos

**Objetivo:** anticipar P5 sin esperar la matriz integrada completa.

**Archivos:** fixtures/pruebas nuevas de dos perfiles, preferiblemente helpers de prueba; no modificar los resultados históricos ni H13 original.

**Contenido mínimo:**

- Perfil A: variantes internas con denominaciones protegidas (usar marcadores sintéticos; no copiar datos reales).
- Perfil B: tienda ficticia con variantes públicas que usan los mismos términos que A protege y un caso en inglés.
- Pruebas unitarias de: `buildAssistantInstructions` (prompt base limpio, perfiles aislados), proyección pública/protected terms, guarda de precios/monedas/claims, selección y no mutación indebida.
- Si la prueba requiere el motor/DB local, ejecutarla en integración autorizada con el mismo ejecutable; mientras no se ejecute, dejarla marcada como pendiente, no como aprobada.
- Separar el caso de moneda compatible (para aislar configuración) de un caso con moneda distinta (para probar WP3).

**Criterio de salida:** un término reservado en A no aparece en A y sí puede usarse en B; cambiar solo la visibilidad/configuración de un perfil explica la diferencia; no hay filtro global.

## 4. Archivos y orden de intervención previsto

| Orden | Work package | Archivos principales | Pruebas mínimas | Riesgo/rollback |
|---|---|---|---|---|
| 1 | WP0 · Retirar mínimo implícito | `conversation-engine/engine.ts`, prueba local Golden 07 | regresiones de rebaja, selección, precios existentes | Conservar diff local; revertir solo la rama de táctica |
| 2 | WP1 · Contexto y prompt | `assistant-instructions.ts`, `agent-context.ts`, `engine.ts`, helpers de prueba | unitarias de prompt/Mastra mock; dos perfiles; WM/tools/Structured Output | La representación puede fallar en Mastra; no implementar variante inválida; no cambiar versiones sin prueba |
| 3 | WP2 · Proyección y guarda común | `catalog-repository.ts`, `catalog-service.ts`, `catalog-contracts.ts`, `output-guard.ts`, `engine.ts` | catálogo/RLS/aislamiento, proyección interna/pública, términos protegidos, rutas tempranas | Sin migración; cambios de datos no incluidos; pruebas H13 históricas intactas |
| 4 | WP3.1 · Guarda de moneda/claims | `output-guard.ts`, `engine.ts`, unitarias | EUR/MXN/desconocida, negaciones/promesas, precios | Añadir fail-closed puede bloquear textos legítimos; cubrir con positivos/negativos |
| 5 | WP3.2 · Experimento composición | arnés de pruebas/documentación | comparación lado a lado | Sin producción; no adoptar contrato |
| 6 | WP4 · Dos perfiles | helpers/pruebas nuevas | A/B guarda y contexto | No modificar H13/Golden históricos |

## 5. Pruebas y evidencia exigibles al cierre de Fase 1

- Unitarias y contrato: prompt protegido `a09.v13`, dos perfiles, mensajes/roles, inbound único, sin IDs persistentes, guarda de monedas/claims, términos protegidos por tenant.
- Integración local (si se autoriza entorno local): catálogo con variante interna sin etiqueta, con etiqueta pública, descripción no pública, etiquetas coincidentes y `getOffer`; aislamiento Alpha/Beta sin cambios.
- Guarda común: enumerar todas las rutas de texto del motor y comprobar que ninguna evita la comprobación; crisis independiente de catálogo/generación.
- Experimento de composición: resultados reproducibles offline, sin pagos; clasificar falsos positivos/negativos.
- Verificación de no regressiones: suite determinista afectada, `typecheck` y `build` si el entorno está disponible; sin ejecutar Evals pagadas ni pruebas que activen `A09_PAID`.
- Evidencia separada de pruebas omitidas; no declarar aprobado lo omitido.

## 6. Fuera de alcance de Fase 1

- Cambiar la presentación pública final de Senses o inventar etiquetas Esencial/Intermedia/Preferente.
- Permitir selección a nivel de ítem/variante indistinguible; crear estados nuevos.
- Crear el campo/migración de estrategia de rebaja (`D-P3-1/D-P3-2`).
- Modificar el esquema de catálogo para descripción pública/privada separada.
- Adoptar un contrato estructurado nuevo del Commercial Agent o un tercer agente.
- Reindexar, borrar memoria o reescribir historial; tocar datos reales/Senses; staging; WhatsApp; despliegues.
- Reutilizar lotes de evaluación ni ejecutar Golden 08.

## 7. Qué guardas usamos y por qué

### 7.1. Guardas de identidad, autorización y dominio (ya existentes; se conservan)

- **Actor, permiso y tenant en servidor:** rutas CRM autorizan `assistant.read/manage`, etc., y derivan el tenant de la membresía; el repositorio nunca acepta tenant del LLM ([`crm-service.ts`](../../apps/backend/src/application/crm-service.ts), [`permissions.ts`](../../apps/backend/src/modules/identity/permissions.ts)). **Por qué:** un negocio no puede elegir ni consultar otro.
- **Revisiones de turno/configuración/activación/modo/suspensión:** el motor comprueba `configRevision`, activación, modo automático, suspensión protegida y epochs antes de generar y antes de persistir; el Send Gate revalida estado, revisión, conexión, ventana y lease ([`engine.ts`](../../apps/backend/src/modules/conversation-engine/engine.ts), [`send-gate.ts`](../../apps/backend/src/modules/channels/send-gate.ts)). **Por qué:** no enviar respuestas de un turno obsoleto, desactivado o con takeover.
- **Control Plane separado del LLM:** selección/preferencia se validan contra referencias autorizadas del turno, elegibilidad vigente y capability; las tools no reciben IDs del modelo; efectos idempotentes por `effect_key` ([`commercial-service.ts`](../../apps/backend/src/modules/commercial-control/commercial-service.ts)). **Por qué:** el modelo propone; el dominio decide y persiste.
- **Fencing y memoria nativa:** `RunFence` por hilo, WM en scope thread, proyección solo de ofertas comunicadas y `readOnly`/`lastMessages:false` evitan que un candidato bloqueado, un escritor vencido o un mensaje no entregado entren como comunicación. **Por qué:** la memoria no es el historial efectivo; un fallo o una respuesta rechazada no debe convertirse en verdad.

### 7.2. Guardas de autoridad del contexto (se refuerza en WP1)

- **Base protegida versionada:** el prompt base se versiona en código y no se expone editable; las instrucciones libres del negocio se presentan como datos de autoridad limitada.
- **Separación de bloques y roles:** WP1 no mezcla perfil/guía/pregunta/documento en `instructions` de sistema; el servidor decide posiciones y límites. **Por qué:** reducir que un texto libre de negocio, conocimiento o usuario suplante reglas protegidas (RNF-SEC-06/P1). No es una garantía de seguridad por sí sola: las reglas de dominio y la guarda siguen siendo la autoridad.

### 7.3. Guardas de visibilidad pública y selección (se refuerzan en WP2)

- **Elegibilidad de catálogo:** solo ítems activos/públicos y variantes activas elegibles; un ítem con variantes no se sustituye por el precio base; `getOffer` revalida referencia/tenant ([`catalog-repository.ts`](../../apps/backend/src/modules/catalog/catalog-repository.ts), [`catalog-service.ts`](../../apps/backend/src/modules/catalog/catalog-service.ts)). **Por qué:** RF-CAT-04/05 y no ofrecer inactivos ni precios inventados.
- **Vista pública y términos protegidos por tenant:** WP2 añade una sola proyección pública y deriva términos internos del tenant; no expone descripciones internas ni etiquetas privadas al modelo; la guarda comprueba la salida contra el término y no contra el mensaje del usuario. **Por qué:** RF-ENG-09/RF-CAT-05/RNF-QUA-06 y evitar falsos positivos en B donde la palabra es pública.
- **Selección con autorización de servidor:** `setCommercialSelection` usa cierre de servidor, valida oferta autorizada y elegibilidad actual; la selección no se deduce de una pregunta ni de una etiqueta privada. **Por qué:** RF-COM-02/03, sin asignación arbitraria de variante.

### 7.4. Guards de salida y afirmaciones comerciales (se amplían en WP2/WP3)

La guarda actual `guardCandidateResponse` en [`output-guard.ts`](../../apps/backend/src/modules/conversation-engine/output-guard.ts) aplica:

- **Exposición interna:** frases prohibidas y `internalValues` (IDs/referencias); WP2 añade términos protegidos por tenant normalizados, sin devolver el término en el error.
- **Confirmación de acciones:** patrones de compra/pago/reserva/ticket/derivación y confirmaciones de selección/preferencia solo si `commercialActionState` confirma el efecto.
- **Descuento:** hoy solo porcentajes si `discountAllowed=false`; WP3 amplía a promesas afirmativas de descuento/rebaja.
- **Precios:** si hay mención de precio, exige `priceInformationAllowed`, que toda oferta/importe/moneda tenga evidencia (`allowedPrices`) y que la asociación sea correcta. WP3 hace data-driven la moneda y fail-closed la desconocida; la composición mínima de P4 será una alternativa a evaluar para reducir fragilidad de regex.
- **Formato/longitud:** no vacío, máximo 2000 caracteres, texto plano/WhatsApp.
- **Por qué:** no enviar precios, promesas o confirmaciones sin fuente/efecto; RNF-QUA-06 y CE-V05. La guarda es la última barrera, no la única: catálogo, Control Plane y Send Gate siguen autorizando.

### 7.5. Guardas de seguridad y atención humana

- **Respuesta protegida de crisis:** la señal semántica de riesgo inminente usa una respuesta fija de seguridad antes del catálogo/negociación; no depende de que el modelo llame una tool ni de que catálogo/generación funcionen (diseño §14.3/RF-COM-10). Se mantiene aunque se refactorice la guarda común.
- **Solicitud humana y suspensión:** modo manual, suspensión protegida y `human_request` son protecciones no desactivables por configuración; en B se implementan ticket/suspensión durables. **Por qué:** Human in the Loop y prioridad de seguridad sobre venta.

### 7.6. Guardas de pruebas y evaluación

- **Separación determinista/pagada:** la suite normal no activa `A09_PAID`; las pruebas de borde se hacen con Mock/proveedor simulado. **Por qué:** evidencia reproducible sin coste y sin confundir mock con integración real.
- **Históricos preservados:** Golden 04–07 se conservan con sus resultados y alertas; los criterios futuros de H13 se separan. **Por qué:** un acierto con categorías hoy internas no valida confidencialidad; tampoco se borra evidencia pasada.
- **Criterio de parada:** cualquier fuga de término protegido, precio sin evidencia, selección inconsentida, mezcla de tenants o envío de pendiente invalidado mantiene el bloqueo aunque un juez dé nota alta.

## 8. Autorizaciones y siguiente paso

Para ejecutar la Fase 1 se necesita autorización explícita de:

1. implementar en rama/worktree local las WPs 0–4, sin commit/push/despliegue iniciales;
2. aceptar las recomendaciones mínimas D-P1-1, D-P2-3 conservadora, D-P5-1 data-driven y D-P3-1 conservadora;
3. permitir pruebas deterministas locales y, si se autoriza entorno local, integración sin Evals pagadas;
4. confirmar que D-P2-1, D-P2-2, D-P2-3 definitiva, D-P3-2, D-P4-1 final y Golden 08 quedan fuera hasta nueva decisión.

**Primer entregable de una sesión de Fase 1:** WP0 + WP1.1 + WP1.2 en modo ensayo/pruebas (captura del borde y compatibilidad Mastra), con informe de si la representación propuesta cumple o requiere alternativa. No se avanza a WP2–WP4 hasta que ese ensayo y la autorización correspondiente estén verdes.
