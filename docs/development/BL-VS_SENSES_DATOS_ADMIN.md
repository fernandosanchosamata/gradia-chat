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

## 5. Deuda técnica registrada

- **Comparaciones A09:** la ampliación de `comparisonQueries` en `engine.ts` es una extensión de expresión regular existente para reconocer «diferencia hay entre…». Se registra como **deuda técnica**; no se seguirán ampliando regex para interpretaciones conversacionales. Solución futura: interpretación estructurada/contrato semántico o capacidades de recuperación sin heurísticas de frase.
