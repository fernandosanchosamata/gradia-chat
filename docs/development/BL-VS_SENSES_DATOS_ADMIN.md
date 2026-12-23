# BL-VS · Procedencia de datos Senses, modelos y administración pendiente

**Fecha:** 2026-12-23 · **Alcance:** inventario y planificación local; sin cambios remotos, despliegues ni consumos pagados.

## 1. Procedencia y disponibilidad de datos de Senses

- **Confirmado en `HANDOFF.md` (2026-12-20) y `docs/validation/BL-A09_HORIZONTE_13.md`:** los datos de Senses se leyeron en modo solo lectura de `senses_bot_db` (D1 de Cloudflare, vía Wrangler) para inventariar los 13 documentos y los 19 servicios activos.
- **Acceso actual verificado (solo lectura):** `wrangler d1 list` muestra `senses_bot_db` (`e22c5555-988a-41a7-b62a-2e97b9028786`). Conteos leídos: `kb_docs` = 13 documentos, `commercial_offers` = 23 registros (los 19 activos se usaron en H13), `settings` = 21 claves, incluidas `business_name`, `business_context`, `custom_instructions`, `tone`, `model_override`, `senses_safety_message`, `commercial_payment_*`, entre otras. Se consultó únicamente esquema/conteos; no se copiaron datos.

### Qué es original y qué es sintético en las evaluaciones

| Dato | Origen | Estado |
|---|---|---|
| Nombres, precios y categorías de los 19 servicios activos | `senses_bot_db` (lectura D1) | **Originales**, volcados al catálogo H13 |
| Número de sesiones de cada servicio | `senses_bot_db` | **Originales**, declarados en el fixture H13 |
| Descripciones y condiciones comerciales del catálogo H13 | Elaboración sintética | **No originales**; deben reemplazarse por `commercial_offers.description/terms/...` |
| 13 documentos de conocimiento H13 | Reescritura sintética (`Centro Horizonte`, 71 282 chars, 132 fragmentos) | **No originales**; los textos originales de `kb_docs` no están en el repositorio |
| Instrucciones/capacidades/políticas de Senses | No existen en el repositorio; en D1 están en `settings` (`custom_instructions`, `business_context`, etc.) y lógica de la app anterior | **Pendientes de mapear/definir** para gradIA chat |
| Conversaciones, pacientes, leads, tickets, pagos, comprobantes | `senses_bot_db` | **Excluidos**; no importar datos clínicos ni personales |

**Conclusión:** no hay información suficiente y vigente en el repositorio para cargar la configuración real de Senses; sí existe acceso de solo lectura a la fuente `senses_bot_db` y los 13 documentos originales están disponibles allí. La extracción se limitará a `kb_docs`, `commercial_offers` y claves seleccionadas de `settings` (whitelist), sin conversaciones ni datos personales, y requiere autorización para importar en staging.

## 2. Modelos y parámetros de las evaluaciones

- **Proveedor:** OpenRouter (`https://openrouter.ai/api/v1/chat/completions`).
- **Modelo conversacional (semántica y comercial):** `openai/gpt-6-luna`.
- **Juez (solo evaluación, no runtime):** `anthropic/claude-haiku-5.5`.
- **Límites de salida usados en el arnés:** semántica `4096` tokens, comercial `1500`, juez `4096`.
- **Enrutamiento OpenRouter usado en el arnés:** `provider: { max_price: { prompt: 0.2, completion: 0.5 }, allow_fallbacks: false }`.
- **Razonamiento:** no se envió un parámetro explícito de razonamiento; los ledgers registran `reasoningTokens` devueltos por el proveedor.
- **Embeddings (D-05):** `openai/text-embedding-3-small`, 1536 dimensiones, umbral provisional `0.45`, índice `knowledge_te3small_v1` en evaluaciones; en runtime falla si falta la API key.
- **Brecha detectada en runtime S0:** `application/model-factory.ts` configura el modelo OpenAI-compatible con `providerId/modelId/apiKey/url`, pero todavía no aplica los límites `max_tokens` por etapa ni el bloque `provider.max_price/allow_fallbacks` de OpenRouter; además los `reserve/record` de embeddings son no-op. Antes de la prueba real hay que decidir/implementar paridad configurable (sin hardcodear modelos) y un tope de gasto.

## 3. Capacidades administrativas: existente vs pendiente

| Capacidad | Backend actual | API/CRM | Brecha |
|---|---|---|---|
| Instrucciones, capacidades y políticas del asistente | A02 completo: `assistant-repository`/`assistant-schema`, GET/PUT `/api/assistant`, activación separada | API existe; frontend solo lectura + botón de activación (S0) | Formulario de edición en frontend con las seis secciones; sin cambios de modelo |
| Catálogo: crear/editar/activar servicios, variantes, precios y condiciones | A03 solo **lectura** (`catalog-service`: searchCatalog/getOffer/visibility); sin repositorio de escritura ni endpoints admin | No existe | Endpoints y escritura de catálogo (ítems, variantes, precios, condiciones, visibilidad, default), auditoría/validación y UI |
| Documentos de conocimiento: cargar/editar/desactivar | A04 servicio completo (`createDocument`, `updateDocument`, `setDocumentActive`, `getDocument`, `searchKnowledge`) y jobs de indexación | No hay rutas admin ni worker de indexación en runtime (solo script local determinista) | Rutas API, listado/estado de indexación, worker/trigger de indexación con embeddings reales y UI |
| Generación/actualización de embeddings y estado de indexación | `KnowledgeService` + PgVector + jobs `index_document`; estados `pending/indexing/ready/failed/inactive` en `knowledge_documents` | Solo script local `scripts/seed/index-knowledge-local.ts` con embeddings deterministas | Procesar jobs con proveedor real en runtime/staging, exponer estado y permitir reindexación segura |
| Permisos | `catalog.manage` y `knowledge.manage` y `assistant.manage` ya definidos para admin en `identity/permissions.ts` | — | Conectar autorización a las nuevas rutas |

## 4. Entregables incrementales propuestos

1. **D0 (bloqueante para primer WhatsApp, sin UI nueva):** importar configuración real de Senses a tenant independiente (whitelist D1), mapear ofertas a catálogo/variantes, cargar los 13 documentos originales, configurar asistente (instrucciones/capacidades/políticas), reindexar con embeddings reales y aplicar paridad de parámetros del modelo.
2. **D1 · Administración del asistente (A02):** formulario frontend para las seis secciones y activación; reutiliza API existente.
3. **D2 · Administración de conocimiento (A04):** API REST CRUD/activar + listado con estado de indexación + disparo de reindexación; UI de documentos y estado; reutiliza `KnowledgeService`.
4. **D3 · Administración de catálogo (A03):** API REST CRUD de ítems/variantes/precios/condiciones/visibilidad/activo; UI de catálogo; validación estricta y aislamiento tenant.
5. **D4 · Ajustes comerciales/horarios/medios de pago (S1/S3):** solo cuando se implementen las entidades correspondientes; no adelantar aquí.

## 5. Ejecución D0 en staging · 2026-12-23

- **Extracción D1 (solo lectura):** whitelist `kb_docs` (13 documentos originales, 120 090 chars), `commercial_offers` (23 filas, 19 activas) y 9 claves de `settings`; sin conversaciones, pacientes ni datos clínicos. Archivos temporales fuera de Git en `.tmp/senses-import/`.
- **Tenant Senses:** `33333333-3333-4333-8333-333333333333` (`Senses Psicólogos`), conservando Alfa y Beta. Admin CRM: `admin.senses@gradia.test` (contraseña en `SEED_SYNTHETIC_PASSWORD` de `.env.staging.local`).
- **Catálogo importado:** 9 ítems, 16 variantes, 19 ofertas activas con precios reales (p. ej. Consulta regular Junior 80, Senior 90, Máster 90; Paquete evaluación 450/480/499,90; Terapia 490/600/640). Descripciones/condiciones construidas desde campos reales (`description`, `terms`, `modality`, `sessions`, `advance_minor`, `includes_report`, `audiences`).
- **Conocimiento:** 13 documentos activos `ready` con embeddings reales D-05 `openai/text-embedding-3-small`; 154 vectores en `app_vectors.knowledge_chunks` para el tenant Senses. Aislamiento verificado: Alfa/Beta conservan sus 8 vectores deterministas y las búsquedas cruzadas no devuelven documentos del otro tenant. Prueba de recuperación: «¿Qué necesito para conectarme a una atención virtual?» → Top-1 `Modalidades de atención` (0.6215).
- **Corrección A04 necesaria:** `KnowledgeService` enviaba todos los chunks de un documento en una sola llamada de embeddings (los documentos reales superaban el límite de 7000 bytes del proveedor). Se añadió división en lotes (`batchEmbeddingInputs`, commit `f605234`).
- **Configuración del asistente:** `language=es`, tono `cercano`, formalidad `informal`, extensión `breve`, emojis sí; `custom_instructions` adaptadas de D1 (1033 chars); capacidades catálogo/conocimiento/preferencias/recomendación activas; `priceInformation=true`; `authorizedDiscount=false`, `knownAvailability=false`, handoffs en `false` (no implementados aún).
- **Mapeo de `settings` de Senses:** `business_name`, `business_context`, `tone`, `custom_instructions` → equivalencia directa/adaptada; `business_timezone`, `commercial_payment_instructions`, `commercial_payment_recipient` → entidades futuras S1/S2/S3 (no activadas); `model_override=auto` → no importado (modelos globales configurables); `senses_safety_message` (valor de prueba `+51 123456789`) → no importado; el core mantiene respuesta protegida de seguridad y se requiere mensaje real validado en B04. No se importaron `notice_*`, `escalation_keywords`, `bot_paused`, `buffer_seconds`, `max_chunks` (obsoletos o de fases futuras).
- **Conexión Zernio:** `external_account_id=6ad0e26189d4b73baaf2fdcb`, `phone_e164=+51924332770`, `credential_ref=env:ZERNIO_API_KEY`, activa temporalmente; allowlist `33333333-...|6ad0e26189d4b73baaf2fdcb|+51924332770` con soporte de match por teléfono (commit `b7ad847`).
- **Paridad LLM y presupuesto:** max tokens 4096/1500, `provider.max_price {prompt:0.2, completion:0.5}`, `allow_fallbacks=false` configurables; límite duro `LLM_BUDGET_MAX_USD=1` con reserva atómica en `app.llm_budget_usage` (chat 0,01 por llamada; embeddings 0,001 liquidado con costo real). Gasto de embeddings al 2026-12-23: USD 0,000591; sin llamadas de chat aún.
- **Migraciones staging:** aplicadas las 6 pendientes + `20261223000003_vs_llm_budget.sql` (total 16). Se reparó solo el checksum de ledger de `20261219000001_m05_dispatch_revision.sql` (CRLF→LF canónico, mismo SQL) antes de aplicar.
- **Despliegue:** backend `v13` revisión `gradia-chat-backend-00019-wol` al 100%, `maxScale=1` temporal; frontend Pages `gradia-chat-web` publicado (`https://e9cee617.gradia-chat-web.pages.dev`). Cloud Logs confirman `channel.live_configured` con `openai/gpt-6-luna` y `budgetMaxUsd=1`.
- **Pendiente de validar E2E:** primer mensaje real desde el WhatsApp autorizado; verificar respuesta LLM, Inbox, trazas, dedupe y desactivación del asistente al cerrar la prueba.

## 6. Deuda técnica registrada

- **Comparaciones A09:** la ampliación de `comparisonQueries` en `engine.ts` es una extensión de expresión regular existente para reconocer «diferencia hay entre…». Se registra como **deuda técnica**; no se seguirán ampliando regex para interpretaciones conversacionales. Solución futura: interpretación estructurada/contrato semántico o capacidades de recuperación sin heurísticas de frase.
