# Inventario staging (solo lectura) y preparación de la primera conversación real

No modifiqué nada remoto: las consultas fueron de solo lectura (GCP, Supabase staging con transacción read-only, Cloudflare vía Wrangler). Los scripts temporales de consulta quedaron en `.tmp/` (ignorado por Git). No imprimí valores de secretos.

---

## 1. Inventario de infraestructura

| Recurso | Estado verificado |
|---|---|
| Proyecto GCP | `gradia-chat-staging` activo; cuenta activa `fernandosanchosamata@gmail.com` |
| Cloud Run | Servicio `gradia-chat-backend`, `us-east5`, revisión al 100% `gradia-chat-backend-00017-duy`, imagen `backend:v12`, URL `https://gradia-chat-backend-893518776041.us-east5.run.app` (legacy `...o2mmjv2tta-ul.a.run.app`) |
| Cloud Run configuración | 1 vCPU/512 MiB, `maxScale=2`, concurrencia 5, timeout 120 s, SA `gradia-chat-run@gradia-chat-staging.iam.gserviceaccount.com` |
| Cloud Tasks | Cola `gradia-a08-channel` en `us-east4`, RUNNING, 2 req/s, concurrencia máxima 1, 3 intentos. `gradia-chat-run` tiene `roles/cloudtasks.enqueuer` sobre la cola y `serviceAccountUser` sobre `gradia-a08-delivery` |
| Scheduler | Job `gradia-a08-sweep` en `us-east4`, cada minuto, habilitado, OIDC con `gradia-a08-sweep@...`, audiencia `/internal/channel/sweep` |
| Service Accounts | `gradia-chat-run`, `gradia-a08-delivery`, `gradia-a08-sweep`, `893518776041-compute` |
| Secret Manager | Solo 3 secretos: `database-url` (2 versiones), `zernio-api-key` (1), `zernio-webhook-secret` (1). **No existe secreto LLM/OpenRouter/Resend** |
| Cloud Run variables actuales | `A08_CHANNEL_MODE=staging-synthetic`; `ZERNIO_API_KEY` y `ZERNIO_WEBHOOK_SECRET` ya montados desde Secret Manager; `NODE_ENV/HOST/LOG/DB/SUPABASE/CORS`. **Faltan** `LLM_*`, `OPENROUTER_API_KEY`, `A08_ALLOWED_CONTACTS`, `CHANNEL_TASK_QUEUE/ORIGIN/DELIVERY_EMAIL/EXECUTE_SUBJECT/SWEEP_SUBJECT` |
| Supabase staging | Proyecto `eqjnmaaeraudnkxfcqoi` (pooler `aws-1-us-east-2.pooler.supabase.com`), accesible y con RLS/roles `gradia_runtime`, `gradia_provisioner`, `anon`, `authenticated`, `service_role` |
| Migraciones staging | Aplicadas hasta `20261219000001_m05_dispatch_revision.sql` (9 migraciones). **Pendientes:** `20261221000001` default variant, `20261221000002` discount response, `20261221000003` message prompt version, `20261222000001` response reformulation, `20261223000001`/`00002` turn traces. `app.turn_traces` no existe |
| Cloudflare Pages | Proyecto `gradia-chat-web` existente (`https://gradia-chat-web.pages.dev`), sin Git provider, última modificación hace ~4 días (anterior a S0). Reutilizable; requiere rebuild/deploy posterior |
| Conexiones Zernio | En BD staging: dos conexiones sintéticas (`synthetic-alpha-connection`/`synthetic-account-alpha` y Beta), ambas `disabled`, `credential_ref=local-synthetic-ref:*`, `phone_e164=null`. **No hay cuenta Zernio real registrada** |
| Artefactos/estado | Artifact Registry existente con imágenes hasta `v12`; Cloud Run y Scheduler activos (pueden generar cargos de uso existentes) |

---

## 2. Configuración funcional de Senses en staging

**Hallazgo principal: staging NO contiene configuración real de Senses. Solo contiene los dos negocios sintéticos Alfa/Beta (seed A01–A08).**

| Elemento | Staging real | Local | Brecha |
|---|---|---|---|
| Tenant/negocio | `Negocio Sintético Alfa` (`es`) y `Negocio Sintético Beta` (`en`) | Mismos sintéticos | Falta tenant/configuración real de Senses |
| Catálogo | Alfa: 3 ítems públicos activos (Cuaderno ecológico, Plan de suministros, Muestra), 1 interno, 1 inactivo, 6 variantes. Beta: 2 públicos, 3 variantes | Mismo catálogo sintético + fixtures de integración temporales | No hay servicios/precios reales de Senses (ni consulta, ni paquetes, ni variantes) |
| Conocimiento | Alfa: 2 documentos activos ready (`Envíos y entregas`, `Horario y atención`) + 1 inactivo; Beta: 2 documentos (`Design process`, `Studio conditions`) | Mismo seed; H13 es fixture de evaluación | No hay documentos reales de Senses |
| Embeddings/vectores | `app_vectors.knowledge_chunks` con **8 filas** (índice sintético generado con embeddings deterministas locales) | Igual | Al activar embeddings reales, los vectores existentes no son compatibles semánticamente; hay que reindexar con D-05 tras cargar conocimiento real |
| Instrucciones/capacidades/políticas | Alfa: `custom_instructions` = "Datos sintéticos; no usar información real." (43 chars); todas las capacidades/políticas en `false`; `enabled=false`; `config_revision=17`; `activation_epoch=10`. Beta análogo en inglés | Igual | Faltan instrucciones, capacidades y políticas reales de Senses |
| Memoria | Tablas `app_mastra` provisionadas; 1 thread, 0 mensajes, 0 thread_state; conversaciones 1, mensajes 14, turnos 7, jobs 18, `commercial_state/actions=0` | Local con datos de pruebas | Memoria funcional pero solo con la prueba sintética D-03; sin configuración clínica real |
| Conexión Zernio | Sintética y deshabilitada | Igual | Falta `external_account_id` real, teléfono, `credential_ref=env:ZERNIO_API_KEY` y activación controlada |

La configuración real de Senses (catálogo, precios, documentos, instrucciones, políticas) deberá provenir de la fuente autorizada del negocio (export/backup o coordinación) y cargarse en staging sin sobrescribir los datos sintéticos existentes. El dataset `evaluations/datasets/a09-horizonte-13.json` es un fixture de evaluación con servicios inspirados en Senses; **no debe usarse como sustituto de la configuración real**.

---

## 3. Revisiones técnicas puntuales

1. **Embeddings reales en runtime:** sí están integrados para el modo live. `application/model-factory.ts` crea `createOpenRouterEmbeddings` con `OPENROUTER_API_KEY`/`LLM_API_KEY` y lo inyecta en `createKnowledgeService`; el modelo D-05 `openai/text-embedding-3-small` (1536 dims) está fijo en `openrouter-embeddings.ts`. Dos observaciones: las funciones `reserve/record` de costo se pasan no-op (no hay control de presupuesto ni registro de costo de embeddings en runtime), y el índice de staging actual contiene vectores deterministas sintéticos, por lo que hay que reindexar con embeddings reales.
2. **Comparaciones A09:** se amplió la expresión regular existente `comparisonQueries` en `engine.ts` para aceptar `diferencia hay entre` y variantes ingleas (`difference(s) are there between`). **Sí modifica/amplía una regex heurística existente**; no crea una guarda nueva ni un FSM, pero conviene registrar que sigue siendo dependiente de expresiones regulares para detectar el par. `knowledgeQueries` no se cambió (sigue dividiendo solo con nombres públicos completos).
3. **Catálogo y aislamiento/idioma:** `searchCatalog` ejecuta dentro de `db.withTenant` (RLS `app.current_tenant_id()`) y añade filtro explícito `tenant_id`; solo lee ítems públicos activos y variantes públicas o con `public_label`; los términos protegidos se filtran después. Usa `phraseto_tsquery` con regconfig derivada del idioma del asistente del mismo tenant (`es`→`spanish`, `en`→`english`, default `spanish`) y coincidencia literal. Correcto para multitenancy; no hay índice GIN (cálculo por consulta, aceptable con catálogo pequeño).
4. **Condiciones de ejecución controlada para reducir riesgo de fencing:** la cola ya limita concurrencia a 1 y hay lease de 60 s, pero Cloud Run permite `maxScale=2` y el scheduler barre cada minuto. Para la primera prueba propongo medidas temporales (no definitivas): un solo contacto en allowlist, `maxScale=1` durante la ventana, un mensaje cada vez esperando respuesta, sin ejecutar otras tareas ni otros tenants, y monitoreo de `channel_task.*`/jobs. El riesgo de escritura nativa concurrente/fencing de A08 sigue abierto y documentado; no se declara cerrado por S0.
5. **Prueba omitida:** `D05-paid — recupera evidencia sintética con embeddings reales y PgVector` en `d05.integration.test.ts`; se ejecuta solo con `D05_PAID=LOCAL-TE3S-010` y `npm_command=exec` para evitar embeddings pagados. Es una omisión deliberada por costo, no un fallo.

---

## 4. Matriz de preparación del despliegue

| Recurso/configuración | Estado actual | Acción pendiente | ¿Puedo ejecutarlo yo? | Requiere tu intervención | Costo |
|---|---|---|---|---|---|
| Imagen backend S0/A09 | `v12` en Cloud Run; código local en `main` | Construir/push imagen nueva y desplegar en staging con etiqueta sin tráfico → promover | Sí, tras autorización | Autorizar deploy | GCP Cloud Run/Artifact Registry uso existente |
| Migraciones staging | Hasta `00009` | Aplicar las 6 pendientes (incluye `discount_response`, `message_prompt_version`, `response_reformulation`, `turn_traces`) | Sí, con `GRADIA_ENV_FILE=.env.staging.local npm run migrate:local` tras autorización | Autorizar migración remota | $0 |
| Secretos LLM/embeddings | No existen | Crear secreto (p. ej. `llm-api-key`/`openrouter-api-key`) y montarlo en Cloud Run; definir modelos | Crear secreto puede hacerlo yo si me pasas el nombre; el valor debes cargarlo tú o autorizar | Elegir proveedor/modelos, API key y presupuesto | Consumo por tokens (variable) |
| Variables Cloud Run | `A08_CHANNEL_MODE=staging-synthetic`; faltan LLM/allowlist/tasks | Añadir `LLM_*`, `A08_CHANNEL_MODE=live`, `A08_ALLOWED_CONTACTS`, `CHANNEL_*` con cola/SA ya existentes | Sí, tras autorización | Confirmar allowlist (accountId/contactKey) y modelos | $0 |
| Conexión Zernio real | Fila sintética deshabilitada | Actualizar fila de `channel_connections` con cuenta real, teléfono, `credential_ref=env:ZERNIO_API_KEY`, activarla solo durante la prueba | Sí, con datos autorizados | Proporcionar cuenta/número Zernio y confirmar que `zernio-api-key`/`zernio-webhook-secret` existentes son reales y vigentes | Según plan Zernio existente |
| Webhook Zernio | Secreto existente montado; conexión sintética | Configurar/confirmar webhook en panel Zernio hacia `https://gradia-chat-backend-893518776041.us-east5.run.app/webhooks/zernio` | No (panel Zernio) | Configurar webhook y verificar secreto | $0 |
| Configuración real Senses | **Ausente en staging** | Obtener catálogo, precios, conocimiento, instrucciones, capacidades y políticas reales y cargarlos en un tenant de staging; decidir si se reutiliza Alfa o se crea tenant Senses | Preparar script de carga y validación; ejecutar tras autorización con datos que proporciones | Entregar/ubicar la configuración real y autorizar su carga | $0 |
| Índice de conocimiento | 8 vectores sintéticos deterministas | Reindexar con embeddings reales D-05 tras cargar los documentos reales | Sí, tras autorización y con API key | Autorizar consumo de embeddings | Bajo (OpenRouter embeddings, tope sugerido) |
| Frontend Cloudflare Pages | Proyecto `gradia-chat-web`, deployment antiguo | Rebuild con `VITE_SUPABASE_URL/ANON_KEY/API_BASE_URL` de staging y deploy Pages | Sí, tras autorización | Autorizar publicación | $0 / plan existente |
| Cloud Tasks/Scheduler/SAs | Existentes y compatibles | Reutilizar; solo cambiar variables de origen/cola y `maxScale=1` temporal | Sí | Autorizar cambio temporal de `maxScale` | Uso mínimo existente |
| Resend | No existe secreto | **No requerido para S0** (solo S3) | — | — | — |

---

## 5. Lo que necesito de ti para continuar (paso a paso)

1. **Configuración real de Senses (bloqueante):** ¿desde dónde la cargo? (export JSON/SQL, archivo del repo Senses, o acceso autorizado a su base de datos). Necesito catálogo con precios/variantes, documentos de conocimiento, instrucciones, capacidades y políticas. Si prefieres, carga tú el export en una ruta local y indícame la ruta. También decide si uso el tenant Alfa de staging o creo un tenant Senses nuevo; recomiendo tenant nuevo para no mezclar con fixtures sintéticos.
2. **Modelos LLM y presupuesto:** confirma proveedor/URL, modelo semántico, modelo comercial y modelos de embeddings; y un tope máximo de gasto para la prueba. Para OpenRouter, carga tú el valor del secreto:
   ```powershell
   # tú, localmente; no pegar el valor en el chat
   "TU_API_KEY" | gcloud secrets create llm-api-key --project gradia-chat-staging --data-file=-
   # o nueva versión si existe
   "TU_API_KEY" | gcloud secrets versions add llm-api-key --project gradia-chat-staging --data-file=-
   gcloud secrets add-iam-policy-binding llm-api-key --project gradia-chat-staging `
     --member="serviceAccount:gradia-chat-run@gradia-chat-staging.iam.gserviceaccount.com" `
     --role="roles/secretmanager.secretAccessor"
   ```
3. **Zernio real:** confirma que `zernio-api-key` y `zernio-webhook-secret` existentes corresponden a la cuenta real que usarás; indícame `external_account_id`, número WhatsApp de prueba y el `contactKey`/teléfono de tu WhatsApp autorizado para la allowlist (`tenantId|accountId|contactKey`).
4. **Webhook:** en el panel de Zernio configura el webhook a `https://gradia-chat-backend-893518776041.us-east5.run.app/webhooks/zernio` con el mismo secreto.
5. **Autorización expresa:** para (a) aplicar migraciones en staging, (b) construir/publicar imagen y desplegar backend y frontend, (c) cargar la configuración real de Senses y reindexar conocimiento, (d) actualizar conexión/allowlist y activar `A08_CHANNEL_MODE=live`, y (e) ejecutar el gasto mínimo de LLM/embeddings dentro del tope que definas.

Cuando confirmes estos puntos, yo ejecuto la preparación (migraciones, carga validada, deploy, reindexación, variables) y te dejo solo los pasos del panel Zernio y el envío del mensaje desde tu WhatsApp. No inicio S1/S2/S3 ni despliego nada hasta tu autorización.
