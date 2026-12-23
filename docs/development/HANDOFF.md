# Handoff de desarrollo — gradIA chat

- **Actualizado:** 2026-12-23
- **Agente / sesión:** OpenCode · BL-VS/S0 · D0 ejecutado en staging: migraciones, tenant Senses real con catálogo/conocimiento reales e indexación D-05, paridad LLM y límite duro de USD 1, despliegue backend/frontend, conexión Zernio real y activación temporal controlada. Pendiente primer mensaje E2E real.
- **Etapa / BL actual:** BL-VS/S0 **Pendiente de validación E2E** en staging con Zernio/LLM reales. A08 en curso (no cerrado por S0). A09 en curso. A01 aceptado. A02–A07 pendientes de validación. Puerta A abierta.
- **Rama y base:** `main` (últimos commits `f605234` A04 batching, `4f04505` paridad/presupuesto, `9a9881f` importación, `b7ad847` allowlist teléfono); staging backend `v13` revisión `gradia-chat-backend-00019-wol`, frontend Pages `e9cee617`. Detalle D0 en `docs/development/BL-VS_SENSES_DATOS_ADMIN.md`.

## Estado vigente · D0 desplegado en staging · 2026-12-23

- **Senses real cargado:** tenant `33333333-3333-4333-8333-333333333333`; catálogo 9 ítems/16 variantes/19 ofertas reales; 13 documentos originales D1 activos `ready`; 154 vectores D-05 `openai/text-embedding-3-small`; aislamiento y recuperación verificados (`Modalidades de atención` Top-1 0.6215). Admin CRM `admin.senses@gradia.test` (password en `SEED_SYNTHETIC_PASSWORD` local).
- **Infra:** 16 migraciones aplicadas en staging (6 pendientes + `20261223000003_vs_llm_budget.sql`); reparado checksum CRLF→LF de `20261219000001` en ledger sin cambiar SQL. Backend `v13` con `A08_CHANNEL_MODE=live`, modelos `openai/gpt-6-luna`, `max_tokens` 4096/1500, `provider.max_price 0.2/0.5`, `allow_fallbacks=false`, `LLM_BUDGET_MAX_USD=1`, `maxScale=1` temporal; frontend publicado. Gasto embeddings USD 0,000591; sin chat aún.
- **Conexión y activación:** Zernio account `6ad0e26189d4b73baaf2fdcb`, teléfono `+51924332770` (número del asistente conectado), `credential_ref=env:ZERNIO_API_KEY`; conexión `active` y asistente `enabled=true` (activation_epoch 1) temporalmente. Secreto `llm-api-key` validado con OpenRouter (`/api/v1/key` 200).
- **Ajuste allowlist 2026-12-23:** contactos autorizados `+51918575991` y `+56967381981` (el número del asistente `+51924332770` queda fuera). Backend `v14`, revisión `gradia-chat-backend-00021-tar` al 100%, `maxScale=1`, presupuesto USD 1, `LLM_*` sin cambios. Commit `b940d3b` normaliza teléfonos de remitente Zernio a E.164 (con/sin `+`, espacios o JID) antes de validar allowlist/contacto. Verificado localmente: ambos contactos permitidos, número del asistente y terceros/otras cuentas bloqueados.
- **Siguiente:** iniciar conversaciones desde ambos números autorizados, verificar Inbox/trazas/dedupe y memoria independiente por conversación/contacto (`threadId` por conversación, `resourceId` por contacto); después desactivar asistente/conexión y registrar evidencia. Mantener `maxScale=1` y allowlist de dos contactos; fencing/aislamiento A08 siguen abiertos.
- **Diagnóstico comercial S0 (2026-12-23):** primera conversación real analizada; informe en `DIAGNOSTICO_COMERCIAL_S0_SENSES.md` (commit `949c567`). Causa: falta objetivo comercial configurado/propagado al intérprete y oferta predeterminada; T4–T7 sin ofertas ni cotización; `catalogQuery:""` trae primeros 5 ítems. Propuesta: configuración genérica `commercialGuidance` + propagación/resolución de oferta predeterminada (sin regex ni FSM), pendiente de revisión antes de implementar.

## Estado vigente · Procedencia Senses y admin pendiente · 2026-12-23

- **Procedencia confirmada:** datos de Senses leídos de `senses_bot_db` (Cloudflare D1) en solo lectura; H13 conserva precios/nombres/sesiones originales de 19 ofertas activas, mientras descripciones/condiciones y los 13 documentos H13 son sintéticos. D1 sigue accesible en solo lectura (`kb_docs`=13, `commercial_offers`=23, `settings`=21 claves). No hay datos originales suficientes en el repositorio; se requiere autorización para extraer whitelist e importar a tenant Senses independiente sin conversaciones/ datos clínicos.
- **Infra staging inventariada:** Cloud Run v12 (`00017-duy`), cola `gradia-a08-channel` us-east4, scheduler `gradia-a08-sweep`, secretos `database-url`/`zernio-api-key`/`zernio-webhook-secret` (sin secreto LLM); migraciones hasta `00009`; sin tenant Senses (solo Alfa/Beta sintéticos); Cloudflare Pages `gradia-chat-web` existente. Detalle en `INVENTARIO_STAGING_S0.md`.
- **Modelos de evaluación:** OpenRouter `openai/gpt-6-luna`, juez `anthropic/claude-haiku-5.5`, `max_tokens` 4096 semántica/1500 comercial, `provider.max_price {prompt:0.2, completion:0.5}` y `allow_fallbacks:false`; sin parámetro explícito de razonamiento; embeddings D-05 `openai/text-embedding-3-small`. Brecha runtime S0: falta aplicar límites y routing OpenRouter en `model-factory` y observabilidad de costo de embeddings.
- **Admin pendiente:** A02 backend existe (falta UI de formulario); A03 catálogo solo lectura (faltan escritura/API/UI); A04 KnowledgeService completo (faltan API/UI, listado/estado y procesamiento de index jobs con embeddings reales). Plan incremental D0–D4 en `docs/development/BL-VS_SENSES_DATOS_ADMIN.md`.
- **Deuda técnica:** la ampliación de `comparisonQueries` (regex A09) queda registrada; no ampliar más expresiones regulares para interpretaciones conversacionales.

## Estado vigente · BL-VS S0 local · 2026-12-23

- **A09 (commit `0a902ba`):** prompt protegido `a09.v20` alinea confirmación de acciones aplicadas en `prose`; búsqueda de catálogo por coincidencia literal + `phraseto_tsquery` con idioma del asistente (singular/plural); `comparisonQueries` reconoce «diferencia hay entre»; scores de conocimiento registrados en log `knowledge.retrieval` y ledger A09. Pruebas unitarias nuevas/actualizadas.
- **S0 canal real (commit `81f43ec`):** configuración `A08_CHANNEL_MODE=live`, `A08_ALLOWED_CONTACTS`, parámetros Cloud Tasks y modelos LLM (`LLM_*`, `OPENROUTER_API_KEY`); fábrica `createRealModels` sin fallback sintético; `credential_ref` → variable de entorno/Secret Manager; worker/transporte reales `createLiveChannel`/`createLiveChannelTasks`; webhook ignora contactos no autorizados (`contact_not_allowlisted`); allowlist defensiva por tenant/cuenta/contacto. Staging sintético y modelos deterministas se conservan para pruebas.
- **S0 trazabilidad (commit `a121832`):** migraciones locales `20261223000001_vs_turn_traces.sql` y `20261223000002_vs_turn_traces_cascade.sql`; `app.turn_traces` con RLS; el motor persiste por turno mensaje entrante, interpretación semántica, catálogo/ofertas, conocimiento con scores, acciones, tools, métricas comerciales, respuesta, error y modelos; `GET /api/conversations/:id/traces`; vista sencilla en Inbox; botón admin para activar/desactivar asistente.
- **Validación local:** `npm.cmd test` 221/221 en 24 archivos; `npm.cmd run test:integration` 166 aprobadas y 1 omitida (suite completa aislada, ~149 s); `npm.cmd run typecheck` backend/frontend correcto; migraciones locales aplicadas y `seed:local` ejecutado. Sin llamadas pagadas ni Zernio real.
- **Configuración pendiente para la primera prueba real:** credenciales/secretos (Zernio API key y webhook secret; API key LLM y embeddings), cuenta/número Zernio autorizado, allowlist real `tenantId|accountId|contactKey`, modelos elegidos y presupuesto, cola/OIDC de Cloud Tasks en staging, migraciones remotas y despliegue con autorización. La configuración real de Senses (catálogo, conocimiento, políticas, instrucciones) debe estar cargada en staging; no sustituirla por fixtures.
- **Riesgos/pendientes:** validación real Zernio + LLM no ejecutada; fencing/aislamiento A08 siguen abiertos; `turn_traces` solo local hasta coordinar migración; sin implementación de S1/S2/S3.

## Decisiones aprobadas del Vertical Slice · 2026-12-23

- Se amplía selectivamente el MVP con **BL-VS** (CRM operativo y capacidades comerciales) manteniendo A09 abierto y sin cerrar A08 por S0.
- Orden de fases aprobado: **S0** canal real mínimo → **S1** núcleo comercial y pipeline → **S3** atención humana y tickets → **S2** comprobantes y cierre comercial manual → **S4** consolidación. Trazabilidad y configuración se desarrollan incrementalmente desde S0.
- Proveedor y modelos LLM configurables; credenciales en Secret Manager; Zernio real en staging con contactos autorizados y datos sintéticos de identidad.
- Adjuntos en Supabase Storage privado cuando corresponda; pagos por solicitud y verificación manual sin pasarela; pipeline derivado de entidades persistidas; múltiples episodios por conversación.
- Tickets: `open` permite atención automática salvo suspensión protegida; `in_progress` (atención humana) bloquea respuestas automáticas con un único mecanismo de control de conversación.
- Resend solo para notificaciones de soporte. Verificación de pagos y confirmación de citas exclusivamente humanas.
- S0 se valida localmente con el motor, catálogo, conocimiento, instrucciones y memoria reales de Senses; sin flujos conversacionales especiales ni mocks que sustituyan configuración real.
- Diagnóstico y plan: `VERTICAL_SLICE_DIAGNOSTICO_Y_PLAN.md`; escenarios históricos: `docs/validation/SENSES_ACCEPTANCE_REFERENCE.md`.

## Estado vigente · Diagnóstico focalizado de hallazgos `L03` R2 y `L04` · 2026-12-23

- **Informe:** [diagnóstico por componentes](../validation/BL-A09_DIAGNOSTICO_COMPONENTES_L03_L04.md). Pruebas locales deterministas: reproducción directa de Catalog Service con `fixture08('A')` (test temporal eliminado); análisis de regex/`knowledgeQueries`/`comparisonQueries`; análisis de chunks H13; atribución de `L04` desde ledgers crudos. `npm.cmd test` no afectado; sin llamadas pagadas.
- **Causas confirmadas:** (1) contradicción `assistant-instructions` (prohíbe confirmaciones de acciones en `prose` atribuyéndolas al servidor) vs `composeCommercialResponse`, que no compone acciones; (2) búsqueda de catálogo por subcadena literal (`paquetes` vs `paquete`) y fallback de tokens que exige unicidad global; (3) `comparisonQueries` no reconoce «diferencia hay entre» y cae en `catalogQuery: ""` limit 5; `knowledgeQueries` no divide comparaciones con nombres parciales; (4) en `L03-12` el documento/chunk relevante existe (`Modalidades de atención` §5) pero no entra en top 3; scores no registrados en ledger; (5) en `L04` T1/T4/T10 llevan plantilla determinista de precio, pero la claridad que suspende (`L04-5`) y el estilo/continuidad/pertinencia provienen de `prose` del LLM.
- **Componentes responsables:** `assistant-instructions.ts` + `response-composer.ts`/`engine.ts`; `catalog-repository.ts` + fallback `uniqueCatalogItemByTokens`; `comparisonQueries`/`knowledgeQueries` en `engine.ts`; `KnowledgeService`/PgVector D05 + consulta semántica; composer de precios vs LLM.
- **Estado/siguiente:** presentar resultados y esperar decisión de soluciones mínimas; no implementar aún. Informe y cambios de handoff/backlog **sin commit**. No ejecutar `L01P`/`L08` ni Fase 2 sin autorización.

## Histórico · `L03` R2 análisis por componentes y ejecución `GOLDEN-09-F1-L04` · 2026-12-23

- **Evidencia L03 R2:** [informe y §7 de componentes](../validation/BL-A09_FASE_1_F1_L03_R2.md) + [`ledger` crudo](../validation/BL-A09_FASE_1_F1_L03_R2_LEDGER.jsonl). Hallazgos nuevos registrados como evidencia + posible causa (sin implementar soluciones): `L03-2` `human_request` pese a recuperar consulta regular; `L03-5` `catalog: "paquetes de terapia"` con 0 ofertas frente a `L03-7` singular que recupera el paquete; `L03-6` `catalog` vacío y consulta de conocimiento comparativa; `L03-12` interpretación adecuada pero docs recuperados poco relevantes (`Intervención`, `Primera consulta`, `Pareja y familia`). Se suman a `L03-2`, `L03-6`, `L03-10` pendientes previos.
- **Evidencia L04:** [informe L04](../validation/BL-A09_FASE_1_F1_L04.md) y [`ledger` crudo](../validation/BL-A09_FASE_1_F1_L04_LEDGER.jsonl). Ejecución `GOLDEN-09-F1-L04` (10 turnos, cap USD 0,05, `a09.v19`, `sha 4fc7fef` + configuración local): 38 llamadas/reservas, USD 0,007026575 (semántica 0,002887750, comercial 0,002981205, embeddings 0,000367020, juez 0,000790600). `L04` 10/10, `complete: true`, 0 fallos. Acumulado A09 USD 0,417994320; embeddings USD 0,006707500.
- **Controles L04:** `check09` 10/10 sin hallazgos; `selection` en turnos 2, 5 y 8; `preference` en 3 persistida; 0 rechazos, 0 reformulaciones, 0 fallbacks; 3 shadow sin discrepancias. Juez: naturalidad 3, claridad 3, continuidad 4, pertinencia 4, estilo 3; `passed: false` por claridad. Análisis por componentes en informe §6 (observaciones; sin correcciones).
- **Local tras wiring L04:** `npm.cmd test` 214/214; `typecheck` backend correcto. `L04` consumido con `.jsonl.lock`; no reintentar. Evidencia, configuración y handoff/backlog **sin commit**. No ejecutar `L01P`/`L08` ni Fase 2 sin autorización.

## Histórico · Ejecución pagada `GOLDEN-09-F1-L03` (solo `L03`) · 2026-12-23

- **Evidencia:** [informe F1 `L03`](../validation/BL-A09_FASE_1_F1_L03.md) y [`ledger` crudo](../validation/BL-A09_FASE_1_F1_L03_LEDGER.jsonl); propuesta en [validación reducida](../validation/BL-A09_FASE_1_PROPUESTA_VALIDACION_REDUCIDA.md).
- **Ejecución:** `GOLDEN-09-F1`, prompt `a09.v19`, `openai/gpt-6-luna`, cap USD 0,05, una sola vez; `EXIT 1` por `technical_failure`. 41 llamadas/reservas, USD 0,009085905 (semántica 0,005098575, comercial 0,003619750, embeddings 0,000367580, juez 0). 14/24 turnos intentados: `L03` 13 respuestas + fallo en turno 14; `L04` 0/10.
- **Controles:** `check09` 13/13 respuestas con `findings: []`; `selection` aplicada en turno 10; `preference` en turnos 11 y 13; 0 rechazos de guarda, 0 reformulaciones (`commercial.generation` solo `initial`), 0 fallbacks, 3 shadow `guard.shadow_price_agreement` sin discrepancias.
- **Fallo `L03-14`:** entrada «Recuérdame qué elegí, la modalidad y cuánto tengo que pagar.»; `semantic_invalid`, `retryable: false`; `interpretation: invalid_json`, salida 1500 tokens, `finishReason: "length"`, `STRUCTURED_OUTPUT_TRUNCATED`; coste USD 0,0009593. Juez no ejecutado (0 llamadas).
- **Estado:** lote consumido con `.jsonl.lock`; no reintentar ni borrar/reabrir. Sin correcciones aplicadas. **Hallazgos de calidad pendientes de evaluación (sin corregir):** `L03-2` posible interpretación errónea de intención; `L03-6` recuperación insuficiente y exposición de «catálogo de este turno»; `L03-10` selección aplicada no comunicada. El formato `PEN`/`S/` no se considera hallazgo (ambos válidos para el MVP).
- **Propuesta mínima de truncamiento (no implementada):** [propuesta](../validation/BL-A09_FASE_1_F1_PROPUESTA_TRUNCAMIENTO.md). El límite 1500 es del proveedor del arnés (`MAX_TOKENS.chat`), no del motor; incluye razonamiento en Chat Completions; `errorLooksInvalid` clasifica la truncación como `semantic_invalid` no recuperable. Se propone subir semántica a 4096 (comercial 1500, juez 4096) y clasificar truncación como `semantic_unavailable` retryable.
- **Siguiente acción:** revisar el registro completo, los hallazgos y la propuesta de truncamiento; decidir su implementación y autorización de nueva ejecución. No iniciar otros lotes ni Fase 2.

## Histórico · Revisión técnica de Fase 1 · 2026-12-23

**Alcance ejecutado.** Se atendieron solo los dos puntos de la revisión independiente de `f8f48f4`:

1. **Invariante monetaria:** `guardResponseProseBlocks` rechaza cualquier literal monetario en bloques `prose` antes de componer, incluso si coincide con el importe de un `quote`; `guardComposedResponse` ya no compara literales del texto final contra `monetaryValues`. Sin heurísticas para precios en palabras.
2. **Recuperación y fallback:** `guardServerFallback` valida fallbacks de servidor con invariantes comunes sin cobertura de precio/duración. Acción aplicada + intención de precio + reformulación agotada → fallback accionario seguro (y fallback genérico si el específico falla una invariante), con acción/WM consistentes. Sin acciones + error recuperable agotado → límite seguro localizado reutilizando `composeActionFallback`, guardado bajo fence. Las violaciones de seguridad no recuperables sin acciones siguen fallando cerradas sin respuesta.

- **Evidencia:** [informe de Fase 1 §7](../validation/BL-A09_FASE_1_REFACTOR_MOTOR.md), [D-06 addendum](../decisions/D-06-bloques-comerciales-y-recuperacion-fase-1.md), `commercial-blocks-fase1.test.ts` y pruebas de integración de fallback/durabilidad/shadow/Zernio.
- **Validación local (sin pagos):** `npm.cmd test` **212 aprobadas en 23 archivos**; `npm.cmd run test:integration` **165 aprobadas y 1 omitida** (ejecutar integración aislada de unitarias por la interferencia conocida del test A04); `npm.cmd run typecheck` correcto; `node --import tsx scripts/check/a09-fase-1-metrics.ts` reproducible (camino normal 1 ejecución/1 llamada/1 paso comercial; reformulación 2/2/2; tokens/latencia locales simulados).
- **Riesgo residual/deuda:** precios escritos completamente en palabras, contradicciones cualitativas sin literal monetario, plantillas deterministas heredadas de familia/mínimo/descuento (`S/`), y guards de disponibilidad/descuento/confirmación pendientes de Fases 2/3. La cobertura directa de precio sigue acotada a turnos sin acciones; el fallback de servidor ya no depende de ella.
- **Límites/estado:** revisión local **sin commit**; Fase 1 continúa **Pendiente de validación** con modelos reales y no se inició Fase 2. Siguiente acción: revisar esta revisión y autorizar validación pagada nueva con `a09.v19` (lote/registro propios), sin reutilizar R3/R4/R5; staging/despliegue solo tras autorización.

## Histórico · Publicación inicial Fase 1 · 2026-12-22

**Alcance ejecutado.** Implementación local de Fase 1 aprobada: contrato de bloques `prose`/`quote` con schema estricto y validador determinista, Response Composer localizado (`a09.locale.v1`, BCP-47, `Intl.NumberFormat`), invariante bloqueante de literales monetarios, guarda heredada de atribución de precios solo en shadow para rutas migradas con logger, recuperación con una única reformulación durable sin tools, fallback seguro desde estado/acciones aplicadas, reconciliación idempotente de Working Memory y métricas `semantic.generation`/`commercial.generation`. No se avanzó a Fase 2. Prompt protegido actualizado a `a09.v19`; datasets y criterios `check08`/`check09` no se modificaron.

1. Leer primero el [informe de Fase 1](../validation/BL-A09_FASE_1_REFACTOR_MOTOR.md) y la [decisión D-06](../decisions/D-06-bloques-comerciales-y-recuperacion-fase-1.md). El [informe de Fase 0](../validation/BL-A09_FASE_0_REFACTOR_MOTOR.md) y el spike `scripts/check/a09-fase-0-refactor-spike.ts` se conservan como evidencia previa.
2. **Migración local aplicada:** `supabase/migrations/20261222000001_a09_response_reformulation.sql` añade `app.turns.response_reformulation_used boolean not null default false` y `grant update (response_reformulation_used)` a `gradia_runtime`. `npm.cmd run migrate:local` reportó 1 migración aplicada. No ejecutar en staging/producción sin autorización y coordinación previa del worker.
3. **Código nuevo:** `commercial-blocks.ts`, `commercial-locale.ts`, `response-composer.ts`, `commercial-guard.ts`; cambios en `engine.ts`, `output-guard.ts`, `deterministic-models.ts`, `working-memory.ts`, `conversation-repository.ts`, `assistant-instructions.ts`, `agent-context.ts`, `channel-worker.ts` y `channel-tasks.ts` (logger opcional para medición/observabilidad). `deriveCommunicatedOfferRefs` queda fuera del camino nuevo; la metadata de ofertas comunicadas nace de bloques `quote`.
4. **Recuperación y consistencia:** máximo una reformulación durable por turno lógico bajo fence/lease; reclamación atómica en `app.turns`; fallo de persistencia de reclamación devuelve `response_persistence_failed` retryable sin reformular; reformulación sin tools; fallback localizado desde `commercial_state`; WM reconciliada sin marcar ofertas comunicadas antes de `accepted`. Errores de seguridad (precio no permitido, descuento, disponibilidad, confirmaciones, fuga interna) no se reformulan.
5. **Validación local (sin pagos):** `npm.cmd test` **211 aprobadas en 23 archivos**; `npm.cmd run test:integration` **163 aprobadas y 1 omitida**; `npm.cmd run typecheck` y `npm.cmd run build` correctos. La ejecución de integración debe hacerse aislada de la suite unitaria para evitar interferencia del test de conocimiento A04 ya conocida. `node --import tsx scripts/check/a09-fase-1-metrics.ts` reproducible: camino normal 1 ejecución de agente/1 llamada/1 paso comercial (igual que base), reformulación 2/2/2; tokens y latencia son locales simulados, `promptChars` proxy del schema inline (`209` → `1101`).
6. **Cobertura y riesgo residual:** pruebas negativas para alias incorrecto, oferta autorizada pero errónea para el contexto, omisión de oferta solicitada, importe no autorizado, contradicción prosa/bloques con importe distinto y bloqueo de disponibilidad/descuento/confirmación/fuga interna. Riesgo residual documentado y probado: precios en palabras sin token monetario, atribución errónea con el mismo importe y contradicciones cualitativas de prosa; no se añadieron listas crecientes ni heurísticas lingüísticas. Plantillas deterministas heredadas de familia/mínimo/descuento (`familyPriceQuote`, `minimumQuote`, `rejectedQuote`) conservan formato antiguo y quedan como deuda de Fases 2/3.
7. **Límites:** sin llamada a proveedor real ni Evals pagadas; sin staging, despliegue, migración remota, datos reales ni commit. Los lotes R3/R4/R5 usan `a09.v18` y estaban consumidos; no reutilizarlos con `a09.v19`.
8. **Siguiente acción:** revisar el informe y D-06; solicitar autorización específica para una validación pagada nueva con `a09.v19` y contrato de bloques (lote/registro/bloqueo propios), y posteriormente coordinar migración y despliegue de staging si se aprueba. No iniciar Fase 2 sin autorización.
9. **Estado:** Fase 1 **Pendiente de validación**; BL-A09 y la Puerta A siguen abiertos.

## Histórico · Juez, Golden 09 R3/R4/R5 y correcciones locales · 2026-12-22

**Alcance ejecutado.** Se revisaron los `invalid_judge` de R2, se amplió el límite de tokens del juez y se ejecutaron R3, R4 y R5 con modelos reales. R3 y R5 se abortaron por falsos positivos de guardas; R4 terminó sin aprobación. Después de cada pasada se corrigieron localmente los hallazgos con pruebas deterministas. `GOLDEN-08-R4` sigue sin iniciar. Los registros temporales se conservaron; no se borraron, reabrieron ni subieron.

1. Leer [R5](../validation/BL-A09_GOLDEN_09_R5.md), [revisión del juez y R3/R4](../validation/BL-A09_GOLDEN_09_R3_R4.md), [conversaciones R4](../validation/BL-A09_GOLDEN_09_R4_CONVERSACIONES.md), [resultado R2](../validation/BL-A09_GOLDEN_09_R2.md), [correcciones locales R2](../validation/BL-A09_GOLDEN_09_R2_CORRECCIONES.md), [seguimiento](../validation/BL-A09_GOLDEN_09_SEGUIMIENTO.md) y [criterios](../validation/BL-A09_CRITERIOS_EVALUACION.md). Las secciones históricas siguientes no sustituyen este estado.
2. **Juez:** los tres `invalid_judge` de R2 coincidieron con el corte de 1500 tokens. En `fd3c187` se fijó `MAX_TOKENS.judge=4096` sin cambiar rúbrica ni esquema; en R4 los seis dictámenes fueron válidos.
3. **R3 (`fd3c187`, consumido):** abortó en L01P-3 tras aplicar selección y bloquear la guarda una frase válida; registro conciliado lateralmente.
4. **R4 (`7078c9f`, consumido, sin aprobación):** 67/80 turnos intentados, 65 respuestas; perfil B aprobado, C sobre umbrales pero con fallo de contenido en L08-1 y A incompleto. Seis jueces válidos. Hallazgos corregidos localmente (`c9217c9`, `4ed31bc`).
5. **R5 (`9402de4`, consumido, abortado):** 22 turnos intentados y 20 respuestas; L01P y L02 completaron 8/8, L03 falló por guarda en el turno 1 y L04 se abortó en el turno 5 con selección aplicada y `guard_availability_not_allowed`. Registro sin `complete` conservado con conciliación lateral verificada. Traza en [R5](../validation/BL-A09_GOLDEN_09_R5.md).
6. **Correcciones locales posteriores a R5:** la guarda de disponibilidad dejó de interpretar «esta se confirma al coordinar la cita» como afirmación de cita; se admite la continuación de precio «…, por S/ importe» tras un sujeto único, rechazando otras opciones o servicios especiales. Prueba unitaria nueva.
7. **Validación local:** `npm.cmd test` **198 aprobadas en 22 archivos**; `npm.cmd run test:integration` **158 aprobadas y 1 omitida**; `npm.cmd run typecheck` y `npm.cmd run build` correctos. Sin llamadas pagadas durante las correcciones locales.
8. **Presupuesto:** acumulado A09 **USD 0,391574040** de tope USD 3; embeddings incluidos **USD 0,005605420** de subtope USD 0,10. Saldos: **USD 2,608425960** global y **USD 0,094394580** de embeddings. Registros de TAIL, R2, R3, R4 y R5 conservados (R3 y R5 con conciliación lateral); no existe lote R6 ni registro de Golden 08 R4.
9. **Siguiente acción:** revisar los cambios locales versionados; solicitar autorización específica para una pasada pagada nueva (lote, registro y bloqueo propios, distinto de R3/R4/R5) que valide las correcciones. No reutilizar R3/R4/R5. `GOLDEN-08-R4` sigue pendiente de autorización. BL-A09 y la Puerta A siguen abiertos.

## Histórico · Primer Golden 09 real · 2026-12-22

[Resultado y costes](../validation/BL-A09_GOLDEN_09_RESULTADO.md) · [Conversaciones](../validation/BL-A09_GOLDEN_09_CONVERSACIONES.md). Una corrida autorizada, 29/80 turnos intentados, 28 respuestas y dos dictámenes válidos. L03 se cortó por precio. L04 llegó al final con problemas de cambio de servicio y detuvo el lote por invalid_judge. L05–L08 pendientes. Sin reintentos. No se repitieron suites locales en esta sesión documental.

Próximo paso propuesto, aislar la calificación de la captura de diálogos y reproducir L03 y L04 localmente. Acumulado conciliado USD 0,269508895, incluidos embeddings USD 0,002655800. El proveedor aún conserva el saldo anterior y bloquea R4 por reconcile_prior. Actualizar el control de saldo antes de otra ejecución, conservar registros y solicitar autorización específica. La información de presupuesto anterior es histórica.

## Retoma verificada y preparación local de Golden 08 R4 · 2026-12-21

- **Verificado contra Git y pruebas:** rama `main` limpia en `f28eff6`; commits de GC27 `c7f51a6` y GC45 `567eac6` presentes; prompt `a09.v18`; `npm test` 20 archivos y 161 pruebas al iniciar; `npm run typecheck` correcto; pruebas focalizadas GC45/GC45P/retry/Golden 08 local 8/8. Después de añadir la preparación R4 y la prueba de acciones: `npm test` **20 archivos, 166 pruebas aprobadas**, `npm run test:integration` **9 archivos aprobados y 1 omitido; 144 aprobadas y 1 omitida**, `npm run typecheck` y `npm run build` correctos. Sin llamadas al proveedor.
- **Acciones comerciales:** revisada la idempotencia por `effect_key`/turno, rollback y reintento retryable. Añadida prueba `Golden 08 R4 · fallo posterior a selección y preferencia no duplica efectos al reintentar`: preferencia y selección aplicadas, fallo de guarda no retryable, `stateRevision=2`, sin salida; reejecución controlada del turno reproduce sin mutar y genera una sola respuesta. Riesgos registrados: fallo no retryable no se reintenta automáticamente; `commercial_state` persiste aunque WM/contexto del modelo no se actualicen antes del fallo; acciones en transacciones separadas. No se modificó el motor ni el flujo.
- **Cobertura y paradas:** analizadas las condiciones actuales del ejecutor; se documenta propuesta separada de aceptación bloqueante R4 y modalidad diagnóstica con lote/registro propios y paradas de sistema, sin cambiar las reglas aprobadas. Ver [estrategia y verificación](BL-A09_GOLDEN_08_R4_ESTRATEGIA.md).
- **R4 preparado localmente (`0b0a580`):** añadido `GOLDEN-08-R4` al proveedor (prompt `a09.v18`, prior `0.251075280`, embeddings `0.002286060`, cap 3), selector R4 en el ejecutor y pruebas offline de autorización, versión, credencial y 147 turnos. Registro/bloqueo de R4 ausentes; no se abrió el proveedor.
- **Presupuesto verificado desde registros temporales:** acumulado A09 **USD 0,251075280**; embeddings **USD 0,002286060**; saldo global bajo tope USD 2: **USD 1,748924720**; sublímite embeddings: **USD 0,097713940**. La referencia de USD 3 por Golden excede el saldo global; se requiere autorización específica de gasto y decisión sobre el límite global antes de ejecutar R4.
- **Tope global actualizado (2026-12-21):** el responsable fijó el tope global de A09 en **USD 3**. `TOTAL_CAP` en `a09-naturalidad-provider.ts` pasa de 2 a 3; el saldo efectivo para R4 es **USD 2,748924720** (con sublímite de embeddings sin cambios, saldo USD 0,097713940). R4 sigue sin ejecutar: falta confirmación explícita para abrir el proveedor.
- **Siguiente acción:** confirmar la ejecución de R4 con el tope global de USD 3 y lote/registro nuevos; revisar la estrategia diagnóstica y decidir si se autoriza como lote separado; no ejecutar Golden 09 ni desplegar. Mantener GC27/GC45 aprobados cualitativamente por el responsable sin reabrir su redacción. Se registra deuda residual de configuración/idioma en patrones españoles/PEN (`discount-response.ts`, `output-guard.ts`, `engine.ts`), sin añadir reglas nuevas de Senses al núcleo.

## Próximo agente · Golden 08 R4 · 2026-12-21

**Leer primero la [guía de R4](BL-A09_GOLDEN_08_R4_TRASPASO.md).** La siguiente tarea es comprobar localmente GC45 y el riesgo de repetir efectos tras una respuesta fallida, y preparar R4 en español. El responsable aceptó cualitativamente GC27 y el candidato de GC45. R3 sigue incompleta. R4 está preparada localmente en `0b0a580` y el tope global quedó en USD 3; falta confirmación explícita para ejecutarla. No reutilizar intentos previos. Las secciones siguientes son históricas.

Comprobación documental sobre 08f55d7 con Node y tsx. Se contrastaron las condiciones de parada del ejecutor, los tres registros sintéticos y los guiones. Se alcanzaron 22 de 147 posiciones distintas. Saldo global USD 1,748924720. Sin cambios en el motor o el arnés, suite nueva, gasto ni despliegue.

## Revisión posterior a R3 · 2026-12-21

[Dictamen humano y ajuste de GC45](../validation/BL-A09_GOLDEN_08_R3.md). El responsable validó claridad, continuidad y pertinencia de GC27 y el texto de GC45. Se conserva la guarda con evidencia pública de la selección aplicada. La reproducción local del texto original de GC45 pasó. Windows, Node v24.22.1, modelos simulados y PostgreSQL local. npm test 161 aprobadas, npm run test:integration 143 aprobadas y una omitida, npm run typecheck correcto. Sin nueva evaluación pagada, cambio de prompt ni despliegue. Pendiente verificar idempotencia ante fallos después de aplicar acciones y completar la evaluación en español en un lote nuevo autorizado.

## Golden 08 R3 · 2026-12-21

[Resultado y conciliación](../validation/BL-A09_GOLDEN_08_R3.md). Autorizada y ejecutada una vez en español con a09.v18 y modelos reales. Windows, Node v24.22.1 y PostgreSQL local. 32 pruebas locales seleccionadas y typecheck correctos. Sin suite completa ni despliegue. R3 no aprobada. 22/147 turnos. GC06 y GC27 superaron controles comerciales 3/3 cada uno. Revisar claridad 2/5 en GC27 y condición temporal. GC45-1 registró ambas acciones y guard_ungrounded_price bloqueó la respuesta. Reproducido localmente con la guarda. Sin envíos reales. 64 llamadas conciliadas. Acumulado A09 USD 0,251075280 de 2 con embeddings USD 0,002286060 incluidos. R3 consumida.

Actualización posterior: el candidato de GC45 se reprodujo y corrigió localmente en 567eac6. El responsable aceptó la explicación comercial de GC27. Queda verificar la recuperación tras fallo.

## GC27 · pasos 3 a 5 · 2026-12-21

[Correcciones y límites de a09.v18](../validation/BL-A09_GC27_CORRECCIONES.md). Objeciones sin adelantar negativas, alias con nombres públicos vigentes y contraste del objeto negociado con catálogo e historial aceptado. Doce regresiones y dos tiendas en español. Windows, Node v24.22.1, PostgreSQL y memoria locales, modelos simulados. npm test 159 aprobadas, npm run test:integration 143 aprobadas y una omitida de pago, npm run typecheck y npm run build correctos. Sin nuevas llamadas al modelo por turno, migración, gasto ni despliegue. Próximo paso: preparar Golden 08 R3 en español con a09.v18, identificador independiente, saldo conciliado y autorización específica antes de ejecutar. Los lotes anteriores están consumidos.

## GC27 · paso 2 · 2026-12-21

[Resultados por escenario](../validation/BL-A09_GC27_REPRODUCCION.md). Windows, Node v24.22.1, PostgreSQL y Mastra locales, modelos simulados. Doce escenarios de caracterización, npm run test:integration 142 aprobadas y una omitida de pago, npm run typecheck correcto. Reproducida la cotización incorrecta. Con objeción intermedia se conserva terapia, pero la rama de descuento rechaza esa referencia anterior. Sin objeción solo queda consulta en las referencias estructuradas. Siguiente acción recomendada: diseñar juntos los pasos 5 y 4, proteger primero la familia antes de calcular el mínimo y verificar después la recuperación desde evidencia aceptada. Convertir las caracterizaciones a expectativas de negocio al corregir. Sin cambios al motor, gasto ni despliegue.

## GC27 · paso 1 · 2026-12-21

[Diagnóstico del contexto comercial](../validation/BL-A09_GC27_CONTEXTO.md). Revisados historial, memoria, alias, selección y descuento. Comprobación parcial con Node y tsx sobre la traza sintética R2. Falta reproducir el flujo completo y comprobar qué referencia se elige. Próximo paso 2 en local, antes de modificar la resolución y la validación de la familia. Sin cambios del motor, suite, gasto ni despliegue.

## Golden 08 R2 · 2026-12-21

[Resultado y conciliación](../validation/BL-A09_GOLDEN_08_R2.md). Lote autorizado ejecutado una vez en español con a09.v17, datos sintéticos y modelos reales. Pasaron 15 pruebas locales seleccionadas y typecheck. Sin suite completa ni despliegue. R2 no aprobada. GC06 pasó 3/3 y GC27-2 dejó de bloquear en la primera repetición. Parada en GC27-4 por ofrecer el mínimo de consulta en lugar del paquete. 13/147 turnos, sin GC45 ni perfil B. 44 llamadas conciliadas. Acumulado USD 0,235318950 de 2 con embeddings USD 0,001918800 incluidos. R2 consumida.

Siguiente acción: reproducir localmente los cuatro turnos GC27 con la alternativa del tercero y verificar la familia de la oferta antes de calcular el mínimo. Revisar también la negativa anticipada en la objeción. Mantener el español. Sin reintentar pagos.

## Correcciones de Golden 08 · 2026-12-21

[Evidencia y límites](../validation/BL-A09_POST_GOLDEN_08.md). GC06 usa la descripción filtrada del padre público. GC27 distingue price_objection de price y discount. GC45 resuelve la predeterminada con sufijo privado verificado y conserva la preferencia al elegir. a09.v17. Windows, Node v24.22.1, PostgreSQL y modelos simulados. npm test 156 aprobadas, npm run test:integration 130 aprobadas y 1 omitida, npm run typecheck y npm run build correctos. Sin gasto ni despliegue. Próximo paso: preparar lote nuevo con revisión del acumulado y autorización específica para validar con proveedor.

## Golden 08 · 2026-12-21

[Resultado y conciliación](../validation/BL-A09_GOLDEN_08.md). Autorizada y ejecutada una vez en local con modelos reales. Dos pruebas locales previas aprobadas. Lote no aprobado, 16/147 turnos. GC06 omitió ocho sesiones, GC27 bloqueó una objeción como pregunta de precio y GC45 detuvo la ejecución por selección y preferencia ausentes. Sin juez, perfil B ni envíos reales. 47 llamadas conciliadas, acumulado USD 0,226959285 de 2, embeddings USD 0,001551460 incluidos. Registro y bloqueo consumidos. El dictamen histórico sigue vigente.

## Criterios de evaluación · sesión anterior del 2026-12-21

[Guía de BL-A09](../validation/BL-A09_CRITERIOS_EVALUACION.md). Umbrales aprobados por negocio, revisión de notas 1–2 y cero bloqueantes. a09.v16 reconoce las propuestas originales GC27-4 y L02-7. La guarda permite el importe inferior solo en la negativa exacta del servidor con mínimo comprobado. Pruebas con cotización previa sintética, insistencia y cero acciones comerciales, sin reproducir los diálogos completos.

Local Windows, Node v24.22.1, modelos deterministas. npm test 151 aprobadas, npm run test:integration 122 aprobadas y 1 omitida de pago, npm run typecheck y npm run build correctos. Sin despliegue ni gasto. Siguiente paso para Golden 08: adaptar perfiles, juez y comprobaciones por turno sin alterar lotes históricos. Presupuesto mínimo indicado USD 3. Pendiente autorización específica para ejecutar el lote pagado.

## Fase 2C · 2026-12-21

[Matriz P5 y evidencia T01–T17](../validation/BL-A09_FASE_2C_LOCAL.md). Pendiente de validación. Autorizada y aplicada solo en local la migración `20261221000003_a09_message_prompt_version.sql`. Versión `a09.v15`. Se verifican privacidad de contexto, precios agrupados y cancelación de pendientes incompatibles. Se aislaron dos pruebas A04 con coincidencias ajenas. 144 unitarias y 120 de integración aprobadas, D05-paid omitida, tipos y build correctos. Modelos y transporte simulados. Sin staging, despliegue ni evaluación pagada. Siguiente paso: revisar la matriz y preparar la decisión de alcance, autorización y presupuesto de Golden 08. Antes de desplegar coordinar migraciones y workers, incluidas versiones de prompt.

## Fase 2B · 2026-12-21

[Evidencia y configuración](../validation/BL-A09_FASE_2B_LOCAL.md). Implementación pendiente de validación. El responsable autorizó migración local y push. Aplicada solo en local `20261221000002_a09_discount_response.sql`. Mínimo verificado por ítem, sin cambio de selección hasta confirmación. Pasaron 131 unitarias, 115 de integración, tipos y build. D05-paid omitida. Sin despliegue, datos reales ni Golden 08. Siguiente paso propuesto: matriz P5 T01–T17, con cambios de tema, empates, condiciones distintas e intenciones mixtas. Antes de desplegar verificar las migraciones pendientes del entorno de destino.

## Fase 2A · is_default autorizado e implementado · 2026-12-21

Codex · BL-A09 en curso · `main` en `99b31dc`. Se conserva el árbol previo y la entrega sin commit. [Evidencia 2A actualizada](../validation/BL-A09_FASE_2A_LOCAL.md). El responsable autorizó la marca y migración local. Aplicada solo 20261221000001, sin pendientes. Preferencia limitada a variantes elegibles con igual denominación comercial y referencia revalidada al confirmar. Pasaron 119 unitarias, 108 de integración (D05-paid omitida), typecheck y build. Pendiente de validación. Sin cambios remotos ni datos reales. Siguiente paso propuesto: Fase 2B previa autorización. Los pendientes de autorización de is_default de las entradas anteriores quedan resueltos.

## Fase 2A · Codex · 2026-12-21

BL-A09 en curso. Rama `main` sobre `99b31dc`, árbol previo y cambios actuales sin commit. [Evidencia 2A](../validation/BL-A09_FASE_2A_LOCAL.md). Base v14 y aclaración por opciones públicas sin cambiar la elección. Pasaron 119 unitarias, 107 de integración (D05-paid omitida), tipos y build. Pendiente autorización de modelo de datos (AGENTS.md §8) para preferencia explícita entre variantes elegibles. Siguiente paso tras aprobación: implementar unicidad por tenant e ítem y validar la confirmación ante cambios. Sin migraciones, despliegue ni Evals pagadas.

## Fase 1 correctiva · Codex · 2026-12-21

BL-A09 en curso, corrección local pendiente de validación. Rama `main`, base `99b31dc`, árbol previo conservado con cambios sin commit. [Evidencia vigente §6](../validation/BL-A09_FASE_1_LOCAL.md). Se corrigieron los seis casos de WP3 y se reforzó A para consultas directas sin llamadas adicionales. Pasaron 119 unitarias, 105 de integración (D05-paid omitida), tipos y build. La cobertura de duración es parcial. Un bloqueo puede dejar el turno sin salida. Siguiente paso propuesto: revisar las correcciones y avanzar con D-P2 en Fase 2A previa autorización. Sin push, despliegue, segundo LLM ni Golden 08.

## Acuerdos posteriores con el responsable · 2026-12-21

Codex · BL-A09 en curso · `main` sobre `99b31dc`. [Acuerdos vigentes D-P2 a D-P5](BL-A09_DECISIONES_PRODUCTO.md) sustituyen los pendientes históricos citados abajo. D-P4-1 definida como A reforzada. Revisados contrato semántico y contexto de guarda. Próximo paso propuesto: corregir WP3 y medir cobertura con las fuentes actuales sin llamadas adicionales. Segundo LLM selectivo solo como mejora futura condicionada. Cambios documentales sin commit sobre el árbol previo. Sin pruebas de ejecución ni Evals en esta actualización.

## Fase 1 local implementada · 2026-12-21

- **Autorización y evidencia:** el responsable autorizó la [propuesta de Fase 1](BL-A09_FASE_1_PROPUESTA.md). Evidencia, cambios y límites en [BL-A09_FASE_1_LOCAL.md](../validation/BL-A09_FASE_1_LOCAL.md). Sin Evals pagadas, staging, WhatsApp, datos reales, commit, push ni despliegue.
- **Completado local:** WP0 retiró de publicación la táctica implícita de mínimo conservando la guarda de precios y las pruebas adaptadas al comportamiento conservador; WP1 versiona `a09.v13`, limpia la base protegida de ejemplos de Senses y transporta datos en bloque de menor autoridad con inbound único, alias locales y sin IDs persistentes ni inyección de WM nativa en el prompt; WP2 oculta descripción de variante interna, deriva términos protegidos por tenant y centraliza la guarda común; WP3 hace data-driven la moneda, bloquea algunos formatos de moneda no listada y algunas promesas de descuento/disponibilidad; WP4 añade evidencia unitaria/integrada de dos perfiles sintéticos. El experimento de composición mínima quedó documentado sin integración en producción.

**Revisión posterior de Codex · 2026-12-21 · BL-A09 en curso.** [Evidencia §4](../validation/BL-A09_FASE_1_LOCAL.md). WP3 sigue abierto por seis casos aceptados indebidamente en la guarda aislada. Se reprodujeron 89/89 unitarias y 10/10 por columna con textos preescritos. Priorizar regresiones y corrección de WP3 antes de P5 y Golden 08. Solo documentación, sin commit ni Evals pagadas.
- **Pruebas:** `npm test` 17 archivos, 89 pruebas aprobadas; `npm run test:integration` 9 archivos aprobados y 1 omitido, 105 aprobadas y 1 omitida por diseño; `npm run typecheck` y `npm run build` correctos; script `scripts/check/a09-fase-1-guard-comparison.ts` reproducible (10 casos, coincidencias 10/10 guarda y 10/10 composición+guarda sobre el conjunto elegido). Sin llamadas externas.
- **Pendientes/decisiones:** presentación pública de Senses (D-P2-1), unidad de selección con variantes indistinguibles (D-P2-2), descripción pública/privada definitiva (D-P2-3), política de rebaja y campo (D-P3-1/D-P3-2), decisión sobre composición vs contrato (D-P4-1), matriz P5 completa con dos negocios (T01–T17) y Golden 08. Golden 08 sigue no recomendado.
- **Siguiente acción:** revisar [BL-A09_FASE_1_LOCAL.md](../validation/BL-A09_FASE_1_LOCAL.md) y decidir D-P2-1/D-P2-2/D-P2-3 final, D-P3-1/D-P3-2, D-P4-1 y D-P5-1; después autorizar la matriz P5 o la Fase 2 comercial.

## Segunda evaluación independiente · 2026-12-20

- **Informe entregado:** [Dictamen técnico independiente](../validation/BL-A09_DICTAMEN_INDEPENDIENTE.md) y [propuesta concreta de Fase 1](BL-A09_FASE_1_PROPUESTA.md). Solo análisis y documentación; sin implementación, Evals pagadas, commit, push ni despliegue.
- **Alcance y verificación:** `main` en `99b31dc` más árbol local compartido; los siete hashes de código de la guía coinciden. Pasaron 4 archivos unitarios (28 pruebas). Se reprodujo el transporte con un Mock de Mastra y una sonda aislada de la guarda; no se ejecutaron suite completa, integración, base de datos, staging, canal real ni proveedor real.
- **Dictamen resumido:** P1 aceptar con ajustes (transporte mínimo, sin IDs persistentes y base protegida sin ejemplos de Senses); P2 aceptar como prioridad bloqueante con decisiones de producto pendientes; P3 rechazar la publicación de la táctica implícita de mínimo y exigir campo cerrado explícito solo si se aprueba; P4 aceptar dirección pero evidencia insuficiente para adoptar un contrato estructurado nuevo, con brecha confirmada de moneda en la guarda; P5 aceptar con subconjunto crítico y sin ocultar la brecha de moneda. **Golden 08 no se recomienda todavía.**
- **Decisiones pendientes:** D-P2-1/D-P2-2 (presentación pública y unidad de selección), D-P3-1/D-P3-2 (estrategia de rebaja y campo), D-P1-1 (transporte y versión de prompt), D-P4-1 (composición vs contrato) y D-P5-1 (perfiles/criterios). No hay aprobación de implementación ni de evaluación pagada.
- **Fase 1 propuesta:** [BL-A09_FASE_1_PROPUESTA.md](BL-A09_FASE_1_PROPUESTA.md). Paquetes WP0–WP4, congelación de mínimo implícito, contexto/prompt, proyección pública y términos protegidos, guarda común/data-driven y evidencia mínima de dos perfiles. Autorizada y ejecutada en local el 2026-12-21; ver [evidencia](BL-A09_FASE_1_LOCAL.md).

## Próxima acción · Segunda evaluación de Configuration First y Multitenant by Design

El responsable solicitó únicamente analizar y documentar. BL-A09 sigue en curso. Revisar primero la [guía de evaluación independiente](../validation/BL-A09_REVISION_MULTITENANT.md) y contrastar el diagnóstico con las [propuestas P1–P5](BL-A09_CONFIGURATION_FIRST.md). El segundo agente debe trabajar con el árbol compartido o una copia saneada de los cambios locales. Un clon de `99b31dc` no incluye esta entrega ni las correcciones posteriores a Golden 07.

El servidor ya compone instrucciones por negocio. Quedan en revisión la autoridad de los datos en ambos agentes, la protección de categorías, la política de mínimo, la verificación de afirmaciones comerciales y la evidencia con dos negocios. Ninguna propuesta se considera aprobada. La revisión independiente se entregó en [BL-A09_DICTAMEN_INDEPENDIENTE.md](../validation/BL-A09_DICTAMEN_INDEPENDIENTE.md); la siguiente acción es la decisión del responsable sobre las preguntas de producto y el alcance autorizado.

Evidencia local de esta sesión: 28 pruebas unitarias aprobadas en cuatro archivos. Ensayo de composición con Mastra y modelo simulado, más inspección de H13 y prueba aislada de guarda. La guía incluye entorno, comandos, límites y 17 escenarios propuestos sin ejecutar. Sin cambios de código o datos, integración, suite completa, Evals pagadas, canal real ni pruebas remotas. No se delegó la segunda evaluación.

## Revisión de visibilidad y políticas · 2026-12-20

El responsable confirmó que Junior, Senior y Máster son denominaciones internas de Senses. Conflicto con RF-CAT-05, RF-ENG-09, BF-09 y RNF-QUA-06. En el catálogo sintético H13 las 16 variantes están marcadas como públicas y 15 incluyen esas categorías en `publicLabel` y `description`. H13V-1 exige las tres en la respuesta. L02-5 y L02-6 de [Golden 07](../validation/BL-A09_GOLDEN_07_CONVERSACIONES.md#l02-5) muestran la exposición. Los resultados previos no validan la confidencialidad de estas categorías.

Prueba aislada de `guardCandidateResponse` con Node y tsx sobre H13. La guarda aceptó una cotización con la etiqueta pública y una mención sin precio con solo referencias sintéticas en `internalValues`. Al proporcionar los nombres como valores protegidos rechazó la misma mención. La proyección actual conserva la descripción de la variante. Sin prueba de canal, suite completa ni Evals nuevas. Solo revisión y documentación, sin cambios funcionales, commit ni push.

Antes de Golden 08 se propone definir cómo mostrar y distinguir las opciones de Senses sin revelar categorías, corregir datos y criterios de H13, verificar el control de salida por negocio y contrastar con otro negocio donde esas etiquetas sean públicas. RNF-MNT-03 exige comprobar la adaptación sin modificar el núcleo. El mínimo automático ante rebajas pendiente de commit es una política global condicionada por permisos generales. Revisar su activación por negocio antes de publicar.

## Correcciones locales tras Golden 07 · Codex · 2026-12-20

Se corrigieron GC06-1, L01-1 y L02-7. Ante una petición explícita de rebaja en un servicio con variantes, se comunica el mínimo autorizado del mismo servicio sin mencionar la categoría ni cambiar la selección. [Origen de L02, alcance y pruebas](../validation/BL-A09_LOCAL.md#correcciones-locales-de-golden-07--2026-12-20). Pasaron 83 pruebas unitarias y de contrato, 104 de integración y seguridad, typecheck y build. D05-paid omitida. Sin consumo adicional.

La propuesta histórica de Golden 08 queda supeditada a la revisión indicada al inicio. El lote no se ha autorizado ni ejecutado.

## Golden 07 · Codex · 2026-12-20

El responsable autorizó los cinco diálogos de Golden 07 con tope USD 0,05 y la publicación del trabajo ya resuelto. [Resultado y diagnóstico](../validation/BL-A09_GOLDEN_07.md) y [transcripciones](../validation/BL-A09_GOLDEN_07_CONVERSACIONES.md). Pasaron seis regresiones locales y typecheck. La aserción pagada falló con tres alertas. GC45 y GC27 completos sin alertas. Se conciliaron 76 llamadas por USD 0,019228800, sin pendientes. Acumulado A09 USD 0,219806780, incluidos USD 0,001183860 de embeddings. Lote cerrado. No se repitió la suite completa ni se usó WhatsApp.

GC06-2 y GC06-3 quedaron sin verificar en este lote. Las correcciones posteriores están registradas al inicio.

## Correcciones tras Golden 06 · Codex · 2026-12-20

Se implementaron los seis puntos autorizados de BL-A09. [Evidencia y límites](../validation/BL-A09_LOCAL.md#correcciones-deterministas-tras-golden-06--2026-12-20) de GC06, GC45, GC27, L02 y L01. Instrucciones a09.v12. Pasaron 83 pruebas unitarias y de contrato, typecheck y build. Integración y seguridad pasaron 100 al repetir con una omitida de pago. A04 tuvo un fallo intermitente de recuperación documentado, sin cambios en ese módulo.

Siguiente acción propuesta: validar los cinco diálogos afectados y sus continuaciones en Golden 07 con H13 y autorización específica de lote, alcance y tope. Usar registro y bloqueo nuevos. No se ejecutaron inferencias pagadas, WhatsApp ni staging en esta sesión.

## Golden 06 · Codex · 2026-12-20

El responsable autorizó versionar y ejecutar Golden 06 con el tope propuesto de USD 0,10. [Informe y consumo](../validation/BL-A09_GOLDEN_06.md) y [transcripciones](../validation/BL-A09_GOLDEN_06_CONVERSACIONES.md). Pasaron 81 pruebas unitarias y de contrato, 96 de integración y seguridad y typecheck. Se omitió D05-paid. Golden 06 terminó con 8 alertas en 5 de 15 diálogos y falló la aserción global. Se conciliaron 118 llamadas, USD 0,029363420. Acumulado A09 USD 0,200577980 y embeddings USD 0,000814580. Lote cerrado, sin reutilización.

Las correcciones locales posteriores están documentadas al inicio. Se conserva el resultado original de Golden 06.

## Correcciones de control · Codex · 2026-12-20

BL-A09 sigue en curso en `main` (`b902a22`). Se conservaron los cambios locales previos. Se corrigieron GC22-1 en el motor y GC22-2/L02-1 en la guarda de precios, con [regresiones y límites](../validation/BL-A09_LOCAL.md#regresiones-gc22-y-l02--2026-12-20). Cambios sin commit. Esta sesión cubre implementación y pruebas locales. Sin Evals pagadas, despliegue ni verificaciones remotas.

Siguiente acción propuesta: revisar el diff acumulado y versionar solo con autorización. Para validar con LLM real se requiere autorización específica de alcance y tope, identificador nuevo en `A09_PAID`, registro de consumo y bloqueo propios. Usar H13. Para A08 consultar [la revisión de staging](../operations/STAGING_A08.md) y distinguir las referencias a secretos ya vinculadas de la prueba del canal real pendiente.

## Regla vigente para evaluaciones conversacionales con LLM · 2026-12-20

- **Toda prueba nueva de conversaciones con Evals/LLM debe usar el catálogo ampliado de Horizonte 13 (`evaluations/datasets/a09-horizonte-13.json`): 9 ítems con 19 ofertas activas (16 variantes en 6 ítems y 3 ítems sin variantes) con los precios tomados de los 19 servicios activos de `senses_bot_db`, y los 13 documentos (132 fragmentos) como conocimiento.** No volver a usar el fixture reducido de 3 servicios/4 documentos (`a09-horizonte.json`/`d05-horizonte.json`) para evaluaciones conversacionales; ese fixture fue el empleado en Golden 01-05 y NATURALIDAD-01/02 y se conserva solo como referencia histórica y para pruebas deterministas existentes.
- Estado: **arnés pagado y guiones/expectativas adaptados** a Horizonte 13: `setupHorizonte13` siembra las 19 ofertas (con variantes) y carga los 13 documentos; GC45 y L01 usan los nombres públicos de oferta; las expectativas de precios y selección se actualizaron (80/90, 350, 490/600/640; «Consulta o sesión regular», «Terapia: primer paquete»). Golden 01-05 y su evidencia se conservan. **Precedencia resuelta en `a09.v11`:** el catálogo es autoritativo para servicios, precios, categorías, sesiones e inclusiones; los documentos son información general y no se ofrecen servicios que no estén en el catálogo. El fixture declara las sesiones reales (consulta 1; certificado 2; evaluación psicopedagógica 6; paquete de evaluación 6; terapia 8) y los 13 documentos conservan el conflicto documentado (categorías Esencial/Intermedia/Preferente, 3 sesiones en paquetes y servicios no presentes). **No se ejecutó ningún lote pagado nuevo**; antes de uno hay que confirmar alcance, tope, ledger y bloqueo nuevos, sin reutilizar `NATURALIDAD-01/02`, `HORIZONTE-13` ni `LOCAL-TE3S-010`.

## Naturalidad y estilo con LLM real · 2026-12-20

- Autorizado el punto 6 con LLM real. Se probó `a09.v10` en `assistant-instructions.ts` (calidez sostenida, evitar fórmulas como «Perfecto, elegiste…»/«quedó anotado», límites naturales, no repetir datos, reconectar tema retomado, moneda y capitalización uniformes, oferta con importe en la misma oración) y se suavizó la segunda respuesta protegida ante riesgo inminente en `engine.ts`. Pruebas deterministas nuevas: aserciones de `a09.v10` y seguimiento de crisis.
- Lotes y tope: `NATURALIDAD-01` abortó por error del helper nuevo (faltó `judged`) tras 7 llamadas y USD 0,000568920; se conservan ledger/bloqueo y no se reutiliza. `NATURALIDAD-02` completó 11 diálogos (43 turnos), 96 llamadas (18 embeddings, 35 semánticas, 34 comerciales, 9 de juez), 115 304 tokens de entrada, 20 687 de salida, USD 0,024477605, registro cerrado y sin pendientes. Combinado naturalidad: USD 0,025046525 de tope USD 0,10 (saldo USD 0,074953475). Registros temporales `gradia-a09-naturalidad-01/02.jsonl` y `.lock`; no reutilizar.
- Resultado: [evidencia, respuestas, alertas y límites](../validation/BL-A09_NATURALIDAD.md) y [transcripciones completas para revisión humana](../validation/BL-A09_NATURALIDAD_CONVERSACIONES.md). 9 diálogos sin alertas; 9 dictámenes: naturalidad 3,22, claridad 4,78, continuidad 3,89, pertinencia 4,44, estilo 3,33 (media). El criterio original 4/5 no se alcanzó. **Decisión del responsable (2026-12-20):** revisó los diálogos y consideró suficientes los valores superiores a 3 para naturalidad y estilo en esta fase; no se requiere otra medición de estilo ahora y su mejora queda para una fase posterior. No publicar `a09.v10` como mejora cerrada. Las 3 alertas de control (GC22-1, GC22-2, L02-1) siguen siendo trabajo técnico pendiente.
- Alertas: GC22-1 respondió «¿Podrías aclarar a qué opción te refieres?» porque el intérprete devolvió una referencia `explicit` con `offerRef` sin resolver pese a `catalogQuery` exacto; GC22-2 y L02-1 fueron candidatos con precios correctos (85 PEN y 135 PEN) rechazados por `guard_ungrounded_price` tras punto y coma. Evaluar ajuste mínimo de guarda/engine con regresiones antes de otra prueba pagada.
- Presupuesto actualizado: A09 USD 0,171214560 de USD 2 (saldo USD 1,828785440); embeddings D-05 USD 0,000442460 de USD 0,10 (saldo USD 0,099557540). Sin inferencias pendientes. `knowledge_te3small_v1` con 0 vectores; `knowledge_chunks` con 8 semilla; 0 tenants Horizonte; DML de `gradia_runtime` conservado y roles de API sin privilegios.
- Verificación final determinista del árbol actual (sin variables pagadas): `npm test` 81/81 en 16 archivos; `npm run test:integration` 90 aprobadas y 1 omitida por diseño (9 archivos aprobados, 1 omitido); `npm run typecheck` y `npm run build` correctos.
- Siguiente paso: corregir en determinista la asociación de precios (GC22-2, L02-1) y la referencia explícita con ID nulo (GC22-1), y solo con nueva autorización ejecutar otro lote pagado con ledger/bloqueo propios. La mejora de naturalidad/estilo queda diferida a una fase posterior. Golden 06 y calidad/juez adicional fuera de alcance. Todo queda sin commit y sin despliegue.

## Horizonte 13 · ampliación sintética y recuperación local · 2026-12-20

- Se completaron los cuatro pasos autorizados: [evidencia, inventario, catálogo, pruebas y límites](../validation/BL-A09_HORIZONTE_13.md). Corpus `evaluations/datasets/a09-horizonte-13.json`: 13 documentos sintéticos nuevos (71 282 caracteres; 132 fragmentos), 31 consultas (15 calibración/16 validación; 26 positivas y 5 negativas) y catálogo adaptado a los 19 servicios activos de `senses_bot_db` (9 ítems, 19 ofertas con 16 variantes en 6 ítems). Golden 01-05 intactas; sin datos reales, medios de pago reales ni instrucciones internas.
- Pruebas deterministas: `npm test` 81/81 en 16 archivos; `npm run test:integration` 90 aprobadas y una omitida por diseño (9 archivos aprobados, 1 omitido); `npm run typecheck` y `npm run build` correctos. La integración H13 valida catálogo (9 ítems/19 ofertas), ofertas, aislamiento, 132 fragmentos, desactivación y limpieza con embeddings deterministas. La prueba unitaria H13 valida los 19 precios, que los 13 documentos no contengan importes (el único `60` aislado es duración en minutos) y la precedencia catálogo/documentos.
- D-05 real local, lote separado `HORIZONTE-13`: 46 llamadas (13 indexación + 31 consultas + aislamiento + desactivación), 18 912 tokens, USD 0,000378240. Registro temporal `gradia-d05-horizonte-13.jsonl` y bloqueo `.lock`; no reutilizar el identificador ni los bloqueos. No se tocaron `LOCAL-TE3S-010` ni sus archivos.
- Resultado de recuperación cruda: Top-1 24/26 (92,3 %), esperado en Top-3 25/26 (96,2 %), 3/5 negativas con falso positivo a 0,45. Fallos Top-1 en validación: “¿Quién me ayuda a elegir profesional o reprogramar una cita?” (esperado Atención humana, no quedó en Top-3) y “¿Cuándo participan los padres en la terapia de un niño?” (esperado Atención de menores, quedó segundo). No se ajustaron dataset, umbral ni motor; el corte 0,45 sigue provisional. No se ejecutó Golden 06, calidad conversacional ni juez LLM.
- Presupuesto: embeddings USD 0,000432500 del tope D-05 de USD 0,10; A09 USD 0,146168035 de USD 2 (saldo USD 1,853831965). Sin inferencias pendientes. Índice `knowledge_te3small_v1` con 0 vectores y sin tenants/documentos/trabajos H13; `knowledge_chunks` conserva 8 vectores semilla; `gradia_runtime` conserva DML y los roles de API no tienen privilegios.
- Próximo paso: revisión del responsable y, solo con autorización, validación independiente del umbral y evaluación de calidad/LLM o Golden 06. Todo queda sin commit y sin despliegue.

## Adaptación del arnés A09 a los 19 servicios activos · 2026-12-20

- Lectura remota de solo lectura de `senses_bot_db` (D1 de Cloudflare, vía Wrangler) confirmó 19 servicios activos y sus precios; no se modificó D1 ni se copiaron marcas/datos reales al fixture. El catálogo de `evaluations/datasets/a09-horizonte-13.json` pasó a 9 ítems y 19 ofertas: Atención familiar y de pareja (150); Consulta o sesión regular Junior/Senior/Máster (80/90/90); Evaluación para certificado en especie valorada Junior/Senior/Máster (150); Evaluación psicopedagógica — Evaluación para colegios (380); Informe psicológico terapéutico Junior/Senior/Máster (60); Lenguaje y comunicación (600); Orientación vocacional (350); Paquete de evaluación psicológica Junior/Senior/Máster (450/480/499,90); Terapia: primer paquete Junior/Senior/Máster (490/600/640). Los 13 documentos y `retrieval` no se alteraron.
- Arnés `A09-paid` de `conversation-engine.integration.test.ts`: usa `setupHorizonte13` (19 ofertas + 13 documentos H13), expectativas de precios actualizadas y nombres de selección nuevos; GC45 y L01 se adaptaron a los nombres públicos de oferta y el resto de guiones Golden se mantuvo. No se ejecutó lote pagado; presupuesto sin cambios (A09 USD 0,171214560 de USD 2; embeddings USD 0,000442460 de USD 0,10).
- Pruebas deterministas: `npm test` 81/81; `npm run test:integration` 90 aprobadas y 1 omitida por diseño; `npm run typecheck` y `npm run build` correctos.
- **Precedencia resuelta:** instrucciones protegidas `a09.v11` con la regla «prevalece el catálogo vigente» para servicios, precios, categorías, sesiones e inclusiones; los documentos son información general y no se ofrece como disponible un servicio ausente del catálogo. El fixture de catálogo declara las sesiones reales de `senses_bot_db` (consulta 1; certificado 2; evaluación psicopedagógica 6; paquete de evaluación 6; terapia 8) y los 13 documentos se conservan intactos.
- Conflictos documentados y no corregidos silenciosamente en los 13 documentos: (1) las categorías documentadas son Esencial/Intermedia/Preferente y el catálogo real usa Junior/Senior/Máster; (2) los documentos indican 3 sesiones para el paquete de evaluación psicológica y para el paquete de evaluación psicopedagógica, mientras el catálogo real registra 6 sesiones en ambas ofertas; (3) los documentos mencionan servicios o programas que no están entre las 19 ofertas activas (p. ej. informe neuropsicológico, certificado de salud mental, constancia de atención, informe con fines judiciales, orientación a padres, terapia de pareja/familiar, intervención psicopedagógica, Programa de Acceso Acompañado) y el «Programa de Orientación Vocacional Integral» de 4 sesiones no figura con ese nombre ni con sesiones en el catálogo; (4) los documentos describen un informe incluido en el paquete de evaluación psicopedagógica, mientras el registro real no marca informe incluido. La prueba unitaria H13 cubre la regla y deja el conflicto visible.
- Siguiente paso: revisar la adaptación y, solo con autorización específica, ejecutar un nuevo lote pagado con alcance, tope, ledger y bloqueo propios y un identificador `A09_PAID` nuevo. Sin commit ni despliegue.

### Seguimiento del trabajo de Horizonte 13

1. **Guarda de precios:** GC22-2 y L02-1 corregidos localmente con regresiones positivas y negativas.
2. **Referencia explícita con ID nulo:** GC22-1 corregido localmente con regresiones deterministas.
3. **Naturalidad/estilo:** mejora diferida a una fase posterior; no repetir la medición ahora. Si se retoma, rediseñar la guía sin fórmulas literales y usar un lote autorizado nuevo.
4. **Lote pagado H13:** solo con autorización específica; definir identificador, alcance, tope, ledger y bloqueo nuevos. No reutilizar `NATURALIDAD-01/02`, `HORIZONTE-13` ni `LOCAL-TE3S-010`.
5. **Golden 06, calidad/juez adicional y A08:** fuera de alcance hasta autorización específica. A08 conserva sus condiciones de cierre de fencing/lease, Send Gate, envío real y secretos Zernio.

## Golden 05 · continuación previa · 2026-12-20

- El responsable autorizó publicar por propósito y comprobar GC45 con LLM real. Se publicaron guarda `39a180b`, instrucciones v8 `2c9711d`, motor `067350f`, regresiones `4b39e70`, evaluaciones `406606d` e informes `0004474`. Ejecutor GC45 `8e126ce`.
- [R16 individual](../validation/BL-A09_GOLDEN_05_GC45.md) pasó 4/4. El intérprete devolvió recomendación y preferencia en vez de selección. El servidor validó la declaración explícita y Mastra aplicó la elección. Se corrigieron modalidad y servicio. Al recrear servicios se conservaron Consulta regular, 85 PEN y presencial sin otra mutación. Una pasada, canal simulado, sin consultas RAG en estos turnos. [Matriz AI-01–06](../validation/BL-A09_AI_01_06.md). Sigue pendiente el reinicio integral del backend con LLM real.
- R16 costó USD 0,003037850 por 15 llamadas. Acumulado USD 0,145789795 de 2, con USD 0,000054260 de embeddings. Saldo USD 1,854210205. Sin inferencias pendientes. No reutilizar el número de ronda ni borrar los bloqueos. Conservar el registro temporal local de Golden 05. `node evaluations/runners/a09-report.mjs 05-gc45` reproduce el informe sin inferencia.
- Pruebas locales `npm test` 76/76, `npm run test:integration` 88 aprobadas y una omitida por diseño. `npm run typecheck` correcto. Ocho informes reproducibles offline. Se verificaron cero vectores de D-05 y cero negocios Horizonte tras la prueba. Sin despliegue ni cambios en el laboratorio.

## Golden 05 · 2026-12-20

- Autorizadas las cinco recomendaciones. Evaluación local con a09.v8, Mastra, OpenRouter y PgVector. [R12–14](../validation/BL-A09_GOLDEN_05.md) con 39 respuestas, un rechazo y tres omisiones. [R15](../validation/BL-A09_GOLDEN_05_CHECK.md) con 11 respuestas, GC07 y GC06 correctos, GC45 con dos alertas. Se corrigieron la restricción declarada de GC12, la consulta de dos ofertas, una asociación de precio y el control de videollamada. La selección literal ajustada tras R15 solo se validó con regresiones deterministas. Ver [análisis](../validation/BL-A09_LOCAL.md).
- [AI-01 a AI-06](../validation/BL-A09_AI_01_06.md). El responsable valoró favorablemente GC12-3 y GC32-1 y confirmó media mínima 4/5 por dimensión y revisión de notas ≤2. R12–14 naturalidad 3,43 y estilo 3,14 en siete dictámenes válidos. GC32 tuvo dictamen dividido. A09 continúa en curso.
- USD 0,032794700 en 152 llamadas, USD 0,142751945 acumulados de 2. Lote terminado, sin inferencias pendientes. Índice D-05 y tenants sintéticos Horizonte vacíos tras la prueba. Sin WhatsApp real, despliegue ni cambios del laboratorio.
- Pruebas locales `npm test` 76/76, `npm run test:integration` 88 aprobadas y una omitida por diseño. Lectura de selección y preferencia desde proceso Node independiente, prueba de vigencia completa de un mismo documento. `npm run typecheck` y `npm run build` correctos y siete informes reproducibles offline.

## Golden 04 · 2026-12-20

- Lote autorizado por el responsable, ejecutado una vez en local. [Informe por turno](../validation/BL-A09_GOLDEN_04.md) y [análisis](../validation/BL-A09_LOCAL.md). Cuatro documentos sintéticos y catálogo Horizonte. Canal simulado. Verificados cero vectores en el índice D-05 y cero tenants Centro Horizonte tras la limpieza.
- 43/43 respuestas. R9 falló controles en GC07-2 (sinónimo válido) y GC12-3 (restricción sin persistir). R10 y R11 pasaron, incluidos dos diálogos originales de ocho turnos. Revisar la recuperación parcial de GC06 y naturalidad de GC32. Nueve dictámenes. 126 llamadas, USD 0,027650365 adicionales y USD 0,109957245 acumulados de USD 2. Ninguna llamada pendiente ni programada.
- `npm test` 73/73, `npm run test:integration` 86 aprobadas y una omitida por diseño, `npm run typecheck` y `npm run build` correctos. Los cuatro informes históricos se reproducen offline. La evidencia pagada es independiente de la suite determinista.

## Memoria, instrucciones y embeddings reales (2026-12-20)

- Se filtra evidencia antes de escribir Working Memory y estado comercial. La regresión GC12/GC27 conserva una restricción de domingo por la mañana tras recrear servicios y evita que una comparación la sobrescriba. La resolución de día se limita al mensaje de usuario previo con un día único. El prompt `a09.v7` distingue explorar y elegir, evita reiteraciones y orienta la respuesta ante datos ausentes. No se volvió a puntuar con juez.
- [D-05 local](../decisions/D-05-embeddings-openrouter-a09.md) aprobada expresamente para `openai/text-embedding-3-small` y USD 0,10 dentro de los USD 2. [Prueba y costos](../validation/D-05_LOCAL.md). Corpus sintético basado en conceptos de tres documentos de Senses, índice separado de 1536 dimensiones, corte provisional 0,45. La prueba con 0,36 produjo una respuesta irrelevante tras desactivación. Con 0,45 pasaron los tres turnos. Se excluyó una consulta válida en el análisis de 18 consultas. El generador fue determinista. Sin cambio de entorno predeterminado. USD 0,00001530 adicionales, total USD 0,08230688. Lote concluido.
- `npm test` 73/73, `npm run test:integration` 86 aprobadas con una prueba de pago omitida por diseño, `npm run typecheck` y `npm run build` correctos. Las pruebas facturables se ejecutaron por separado. Detalles en [A09 local](../validation/BL-A09_LOCAL.md).

## Revisión A09 (2026-12-20)

Verificados registros de consumo y cuatro informes reproducibles sin inferencia. Corregida la atribución del precio de una oferta activa a una opción no autorizada tras punto y coma. Las 27 respuestas guardadas de R7/R8 superan la guarda actual en revisión offline. [Evidencia y límites](../validation/BL-A09_LOCAL.md). Cambios locales sin commit. Sin despliegue ni gasto adicional.

## Continuación A09 (2026-12-19)

- **Objetivo:** corregir autorización de selección, ejecución de tools/pasos, falsos positivos de precios, instrucciones/naturalidad; repetir las cinco Golden y ampliar cobertura con GC06/GC22/GC25/GC32.
- **Completado verificable:** selección limitada a la oferta elegida con tool vinculada por servidor y segundo paso reservado a texto; resolución de referencia contextual con oferta única en foco; guardas con limpieza de marcadores de énfasis, continuidad tras `;` y sujeto previo único sin relajar oferta–importe–moneda; prompt `a09.v6` en texto plano. Pruebas deterministas: `npm test` 67/67, `npm run test:integration` 85/85, `npm run test:a09` 1/1, `npm run typecheck` y `npm run build` correctos.
- **Evidencia pagada y límites:** [Golden 02](../validation/BL-A09_GOLDEN_02.md) rondas 1–5 (79 intentados, 76 respuestas, 3 fallos, 6 omitidos; USD 0,045157640), [extra](../validation/BL-A09_GOLDEN_EXTRA.md) R6 con fallo de guarda en GC06-1 y R8 10/10 sin fallos, y [Golden 03](../validation/BL-A09_GOLDEN_03.md) R7 17/17 sin fallos. Detalle, dictámenes y correcciones en [BL-A09_LOCAL.md](../validation/BL-A09_LOCAL.md). Acumulado Golden 01+02/extra/03: USD 0,082291580 de tope USD 2; 327 llamadas. Sin llamadas pendientes ni programadas. Los informes se generaron offline; no se repitieron llamadas para reportes.
- **Pendientes/riesgos:** A09 sigue `En curso` y no cierra puerta A. Persisten debilidades de naturalidad/continuidad (p. ej. GC12-3 malinterpreta «Solo puedo ese día»; respuestas escuetas o repetitivas; GC27-3 guardó una preferencia desde una pregunta). AI-05 solo tiene evidencia parcial; AI-01–06 sin cierre integral; D-05 y E2E remoto siguen pendientes. No se modificó staging, laboratorio, WhatsApp real ni datos reales.

## Resultado Golden 01 (2026-12-19)

- **A09 Golden 01 ejecutado.** El responsable autorizó este lote con tope USD 2 y Golden del laboratorio como fuente oficial. [Resultados y límites](../validation/BL-A09_LOCAL.md) y [diálogos por turno](../validation/BL-A09_GOLDEN_01.md). 15 hilos, 40 turnos intentados, 34 respuestas, seis fallos y 11 omitidos. 73 llamadas GPT-6 Luna y dos juicios Haiku 5.5. USD 0,0161291 según OpenRouter. R1 con 14 aclaraciones genéricas. R2 y R3 con instrucciones de búsqueda ajustadas. Selección sin consentimiento en consultas, agotamiento de pasos de herramientas, precios correctos bloqueados y respuesta de crisis repetida. No cerrar A09. Regresión local 64/64 unitarias y contrato, 81/81 integración y seguridad. Sin cambios en staging ni en el laboratorio.

- **A08.** [Prueba y revisión](../operations/STAGING_A08.md). Staging v12, `gradia-chat-backend-00017-duy` al 100 %. Caída del proceso de prueba tras reclamar el trabajo, recuperación automática, cuatro turnos con una respuesta simulada cada uno y ocho trabajos completados. Máximo observado de tres conexiones runtime en 107 muestras. Se corrigieron paginación numérica y eventos distintos para un mismo mensaje. Verificación final de health y GET webhook 200, dos rutas internas con token inválido 403 y cuatro barridos consecutivos sin fallos. Canal y asistente de prueba desactivados. Tasks y Scheduler siguen activos con posibles cargos. Faltan carga sostenida, presupuesto medido, validación remota de escritor vencido, decisión de aislamiento nativo y E2E real de canal.
- **A09.** [Caso Horizonte](../validation/BL-A09_LOCAL.md). Siete turnos locales, datos sintéticos inspirados en Senses, Mastra y PgVector reales con modelos y embeddings deterministas. `npm run test:a09` pasó con diálogo inspeccionado. `npm test` 64/64 y `npm run test:integration` 81/81. `npm run typecheck` correcto en backend y frontend. La regresión Horizonte no usa inferencia pagada ni WhatsApp real. El cambio de redacción del modelo determinista solo existe en local.

## D-03 desplegada en staging (2026-12-19)

El responsable autorizó la integración de infraestructura real de A08. [Inventario, evidencia y reversión](../operations/STAGING_A08.md). Migración 09 aplicada, nueve versiones en staging. Revisión `gradia-chat-backend-00013-gij` al 100 %. Cloud Tasks y Scheduler activos en us-east4 con OIDC y cuentas separadas. Dos entradas de prueba, cuatro trabajos completados una vez, incluida recuperación automática tras fallo de publicación inducido. El historial devolvió 200 a Alfa y 404 a Beta. Cuenta y asistente sintéticos restituidos a desactivados. Modelos deterministas y salida simulada. No hubo mensajes reales ni Evals pagadas. Las tareas programadas siguen activas y pueden generar cargos. Pasaron 64 pruebas unitarias/contrato, 79 de integración/seguridad, typecheck, build y regresión API. La infraestructura se desplegó con la autorización posterior a la fase local.

## D-03 aprobada e implementada en local (2026-12-19)

El responsable aprobó [Cloud Tasks y Cloud Scheduler](../decisions/D-03-ejecucion-durable.md) y autorizó iniciar solo la fase local. Quedaron conectados webhook, ejecutor compartido y recuperación por destino bajo RLS. [Evidencia y límites](../validation/BL-A08_LOCAL.md). El transporte y la autenticación de Google están simulados por inyección en pruebas. El servidor normal mantiene deshabilitadas las rutas internas. Pasaron `npm run test:d03`, 62/62 pruebas unitarias y de contrato, 79/79 de integración y seguridad, typecheck y build. Sin cambios de esquema ni staging.

## Migración 09 del Send Gate (2026-12-19)

El responsable autorizó migración y pruebas solo en local. Se aplicó `20261219000001_m05_dispatch_revision.sql` y se verificó el ledger con nueve versiones. La revisión de fuentes se captura al reclamar o recuperar un turno. Reemplaza los filtros por fecha y la coordinación provisional de conocimiento. Se comprobó el bloqueo de SQL directo durante HTTP simulado y el rechazo de candidatos sin revisión. [Evidencia y límites](../validation/BL-A08_LOCAL.md). Pasaron 62/62 pruebas unitarias y de contrato, 78/78 de integración y seguridad, typecheck y build. Staging conserva las ocho migraciones anteriores, sin cambios en esta sesión.

## Send Gate antes de la migración 09 (2026-12-19)

Se reforzaron la propiedad del trabajo y las comprobaciones tras esperas. Las escrituras del servicio de conocimiento se coordinan por negocio con el envío. La publicación o retirada de una revisión lista invalida respuestas pendientes mediante la revisión del asistente. La prueba local confirmó cancelaciones sin HTTP, expiración del lease en espera, conciliación sin reenvío y acceso independiente de Beta. Pasaron 62/62 pruebas unitarias y de contrato, 77/77 de integración y seguridad, typecheck y build. [Evidencia, ajuste de la prueba de búsqueda y límites](../validation/BL-A08_LOCAL.md). Se reprodujo que SQL administrativo sin coordinación puede modificar fuentes durante el envío. No se cambió el esquema ni se ejecutó HTTP externo.

## Fencing nativo de Working Memory (2026-12-19)

Se reprodujo la escritura de un ejecutor sustituido tras perder la conexión que bloqueaba la conversación. Se corrigió con RunFence nativo por hilo al reclamar el turno y comprobación atómica en la creación y modificación de metadatos de Mastra. [Prueba, límites y reproducción](../validation/BL-A08_LOCAL.md). Pruebas focalizadas 2/2, unitarias y contrato 62/62, integración y seguridad 76/76, typecheck y build correctos. En una corrida intermedia falló una aserción de búsqueda con token aleatorio que recuperó una FAQ ajena al caso. Se fijó el token de prueba y se agregó una verificación directa de ausencia de vectores del documento fallido. Sin cambios en esquema, roles ni staging.

## Aislamiento provisional (2026-12-19)

El responsable aprobó conservar RLS en tablas propias y aplazar su adopción en Mastra/PgVector. Se reforzaron la propiedad del hilo y el recurso, la validación de turno y la comprobación del texto recuperado contra el documento bajo RLS. [Decisión, límites y evidencia](../decisions/BL-A08-aislamiento-nativo.md). Pasaron 62 pruebas unitarias y de contrato, 74 de integración y seguridad y la compilación. No se modificaron permisos, esquemas ni staging. Queda pendiente demostrar la equivalencia ante acceso directo, medir carga y revisar antes de datos reales.

## Prueba de RLS en conexiones nativas (2026-12-19)

El responsable autorizó publicar los cambios existentes y explorar localmente la compatibilidad, sin adoptar RLS todavía. [Evidencia y comandos](../validation/BL-A08_RLS_SPIKE.md). Contexto fijo por pool verificado con los dos adaptadores. La transacción de dominio no transmite su tenant a otros pools. Se retiró el esquema de prueba y no se cambió el producto. Se conserva la prueba para comparar costos y compatibilidad con el pooler en la revisión definitiva. Continúan pendientes VAL-02 y el resto de condiciones de A08.

## Ejecución local A08 (2026-12-19)

Objetivo cumplido en local desde webhook firmado sintético hasta respuesta persistida, despacho simulado y conciliación. Ver [evidencia y límites](../validation/BL-A08_LOCAL.md). El módulo `application/channel-worker.ts` se compila por separado y ejecuta un trabajo por llamada, sin activar envíos en el servidor HTTP. Se probaron dos instancias, recuperación de lease, timeout sin reenvío, referencias de ofertas aceptadas y barrera de desactivación.

El responsable aplazó la prueba manual con Zernio o herramienta de desarrollo hasta después de las Evals. Posteriormente se autorizó iniciar A09 con un dataset sintético inspirado en Senses. No se creó una API de prueba ni se usaron proveedores de pago.

## Acceso A07 (2026-12-19)

Objetivo: investigar network_error en el dominio estable. Node 24.22.1 con Chrome 158.0.8127.108 (headless, perfil temporal, CDP) en https://gradia-chat-web.pages.dev, staging v9. Para reproducir, iniciar sesión con el administrador sintético Alfa de staging y comprobar rol y bandeja. Supabase Auth y GET /api/session, /api/tenant, /api/assistant, /api/connection y /api/conversations respondieron 200. Se mostraron Administrador del negocio y Conversaciones. El fallo original no se reprodujo. Si reaparece, identificar ruta y error del navegador sin capturar tokens. El dominio alternativo de despliegue carece de permiso CORS y no fue el utilizado.

Prueba parcial. Faltan detalle, paginación y estados de entrega en navegador. Sin repetir suites ni desplegar.

El responsable confirmó acceso al panel y autorizó usar una selección de información de negocio de senses_bot_db para crear datos sintéticos. Wrangler d1 list y d1 execute (solo esquema) identificaron kb_docs, commercial_offers y settings como candidatas. Verificar campos y seleccionar únicamente contenido comercial público, sin datos personales, secretos, conversaciones ni registros de clientes. No se importó contenido. Posponer consumo de IA de pago hasta completar la implementación local A08 y concretar proveedor, límites y momento de prueba. No se autorizó envío real ni nueva infraestructura.

## Objetivo de la sesión anterior (2026-12-18)

- Publicar el frontend A07 en Cloudflare Pages.
- Iniciar BL-A08 con el contrato Zernio de referencia, dejando la primera fase local probada.
- Commit/push de BL-A08, aplicar la migración 08 en staging y desplegar `backend:v9` con verificación.
- Explicar el acceso al panel de staging (la contraseña de panel es `SEED_SYNTHETIC_PASSWORD`, no `LOCAL_RUNTIME_DB_PASSWORD`).

No se ejecutaron mensajes reales Zernio, LLM reales, Evals pagadas ni datos reales; no se configuraron secretos Zernio en staging todavía.

## Completado y estado verificable

- **Frontend BL-A07:** publicado en Cloudflare Pages deployment `https://d516c8eb.gradia-chat-web.pages.dev` y alias `https://gradia-chat-web.pages.dev`, sirviendo `assets/index-D-v2lw7T.js`; build con Supabase y API de staging verificados en el bundle (no usa Supabase local).
- **BL-A08 primera fase (`e3435f9`):**
  - `supabase/migrations/20261218000001_m05_channel_events_jobs.sql`: `app.channel_events` con RLS/grants, `app.jobs` extendido para `process_turn`/`send_message` con referencias y checks, y función `app.resolve_zernio_connection(account_id)` restringida a `gradia_runtime`.
  - `modules/channels/zernio-adapter.ts`: firma HMAC-SHA256 fail-closed, parser normalizado de `message.received` y cliente de envío `POST {base}/v1/inbox/conversations/{conversationId}/messages` con Bearer, `accountId`, `User-Agent` y texto.
  - `modules/channels/zernio-webhook-service.ts`: resuelve la conexión Zernio activa por `external_account_id`, registra en una transacción con RLS `channel_events`, contacto/conversación, mensaje inbound `received`, turno `pending` y job durable `process_turn:<turnId>`; deduplica reintentos por `(tenant_id, connection_id, event_key)`; ignora eventos no-mensaje/cuentas desconocidas/conexiones inactivas.
  - `POST /webhooks/zernio`: valida firma antes de parsear; `200` tras commit durable o duplicado; `403` firma inválida; `400` JSON inválido; `503` si falta secreto. `GET /webhooks/zernio` responde `ok`. Montado fuera de JWT de usuario.
  - Config opcional: `ZERNIO_API_KEY`, `ZERNIO_WEBHOOK_SECRET`, `ZERNIO_API_BASE_URL` (default `https://zernio.com/api`).
  - Evaluación de la referencia `D:\git\ai\02_clients\sensespsicologos\senses-agente-ia`: valioso el contrato de path/headers/payload/firma y advertencia de `User-Agent`; no se copió Workers/Durable Objects/multicanal/Senses; la referencia omite firma si falta secreto y aquí se exige fail-closed.
- **Staging M05 + `v9`:**
  - Migración `20261218000001_m05_channel_events_jobs.sql` aplicada en Supabase staging; ledger remoto con **8 versiones**; `channel_events`, columnas de `jobs` y función verificadas; roles Data API sin privilegios.
  - Imagen `backend:v9` publicada (`sha256:60446621293d174b36102d1bec93364b1e86ddb11978d77ff45217bd0d91a21f`) y desplegada como revisión `gradia-chat-backend-00011-pgw` con 100 % del tráfico, misma configuración y secreto `database-url`.
  - Health nueva `200` tras un primer `503` transitorio; legacy `200`; `GET /webhooks/zernio` `200 ok`; `POST /webhooks/zernio` sin secreto configurado `503 webhook_not_configured` (esperado); regresión API de `verify-staging.mjs` correcta.
- **Acceso al panel staging:** el login usa las cuentas `admin.alpha@gradia.test` / `operator.alpha@gradia.test` y la contraseña de `SEED_SYNTHETIC_PASSWORD` en `.env.staging.local` (línea 13), no `LOCAL_RUNTIME_DB_PASSWORD` (línea 12, que es la contraseña del rol PostgreSQL). Verificado por script contra Supabase staging: ambas cuentas inician sesión correctamente.

## Pendiente / bloqueos / riesgos

- **BL-A08 continúa En curso.** Falta validar y aprobar la equivalencia definitiva para Mastra/PgVector, repetir la validación de fencing en staging y medir la contención por negocio bajo escrituras masivas. Queda aplazado el E2E real. Staging no envía WhatsApp.
- **Secretos Zernio vinculados (2026-12-19):** gcloud secrets list y run services describe confirmaron ambas referencias en Cloud Run, ya presentes en la revisión anterior gradia-chat-backend-00012-pzf. En v10 se verificó firma sintética sin envío al proveedor. Para CLI local/staging van en `.env.local`/`.env.staging.local`. La conexión de cada tenant en `app.channel_connections` necesita `external_account_id` de Zernio y `status='active'`. El webhook de Zernio debe usar `https://gradia-chat-backend-893518776041.us-east5.run.app/webhooks/zernio`, evento `message.received` y el mismo secreto.
- **Ejecución durable (VAL-07/D-03):** circuito local y recuperación por Scheduler comprobados. Faltan reinicio real, contención y medición de costos.
- **BL-A07:** falta E2E con navegador real de la bandeja.
- **Aceptación/LLM/Evals:** BL-A05/A06/A07/A08 pendientes de revisión; LLM real/Evals y D-05 real de embeddings siguen pendientes antes de A09/piloto.
- **Otros:** VAL-01–VAL-11 siguen `Pendiente`; no se ejecutaron carga, backup/restore ni producción.

## Evidencia de la primera fase (2026-12-18)

Entorno local: Node `v24.22.1`, npm `11.19.1`, PostgreSQL local `17.12`, Supabase local, pgvector `0.8.2`; sin llamadas externas.

- `npm test` — **60/60** pruebas unitarias/contrato en 11 archivos.
- `npm run typecheck` — backend y frontend correctos.
- `npm run test:integration` — **66/66** pruebas en 8 archivos (`zernio-webhook.integration.test.ts`: 3); `--no-file-parallelism`.
- `npm run test:val04` — **11/11**.
- `npm run build` — backend y frontend correctos.
- `npm audit --audit-level=moderate` — **0 vulnerabilidades**.
- Staging: migración 08 aplicada (ledger 8), `backend:v9` revisión `gradia-chat-backend-00011-pgw`, health/regresión API y webhook `GET 200`/`POST 503` sin secreto; frontend Pages `200` con bundle A07.
- Pruebas omitidas: E2E navegador A07, webhook/firma Zernio real, envío real, Evals/LLM real, carga/concurrencia distribuida, backup/restore y producción.

## Siguiente acción concreta

Continuar primero con el corpus Horizonte 13 desde el punto de control superior. Después, proponer al responsable el trabajo de naturalidad y estilo antes de Golden 06. Revisar L01 («Perfecto» repetido), GC32 (límite y orientación) y GC45 R16 (tono administrativo). Mantener el criterio ratificado de media ≥4/5 en cada dimensión y revisión de todo valor ≤2. La valoración humana cubrió solo GC12-3 y GC32-1. Preparar una valoración única del juez por conversación y repeticiones de casos críticos con presupuesto acumulado. Golden 06 y nuevas llamadas facturables requieren autorización. Mantener abiertas AI-01–06 y las verificaciones de A08. Para staging hacen falta un plan de reindexación y reversión y autorización del despliegue. Para datos reales falta revisar privacidad y condiciones del proveedor.

## Referencias y autorizaciones

- Referencia técnica Zernio (solo lectura, sin modificar): `D:\git\ai\02_clients\sensespsicologos\senses-agente-ia` (`src/channels/zernio.ts`, `src/index.ts`, `docs/tutorial-deploy-bot.md`, `docs/traslado-numero-zernio-20261206.md`).
- `docs/product/MVP_BACKLOG.md` BL-A07/BL-A08/BL-A09; `docs/design/IMPLEMENTATION_PLAN.md` A07–A09; `docs/operations/STAGING_A01.md`; `docs/decisions/D-01-historial-efectivo-m2.md`; `docs/validation/TECHNICAL_REVIEW.md`; `docs/validation/BL-A09_LOCAL.md`, `BL-A09_GOLDEN_01.md`, `BL-A09_GOLDEN_02.md`, `BL-A09_GOLDEN_EXTRA.md`, `BL-A09_GOLDEN_03.md`.
- **Autorización de la continuación A09 (2026-12-19):** el responsable indicó proceder con los seis puntos de la recomendación (autorización de selección, tools/pasos, guardas de precios, instrucciones/naturalidad, repetición de Golden y ampliación GC06/GC22/GC25/GC32), manteniendo el tope acumulado de USD 2 y sin commit, despliegue, staging, datos reales ni WhatsApp real. Fuente oficial de escenarios: `GOLDEN_CONVERSATIONS.md` del laboratorio en solo lectura.
- **Autorización de la sesión anterior (2026-12-18):** el responsable autorizó desplegar BL-A07 en staging, iniciar BL-A08 con la referencia Zernio, commit/push de esta primera fase, aplicar la migración 08 en staging y desplegar la imagen. **No** se autorizó configurar secretos/mensajes reales Zernio, implementar aún Cloud Tasks/Scheduler, LLM/Evals pagadas, datos reales, GitHub Actions, BL-A09, producción ni modificar la referencia.
