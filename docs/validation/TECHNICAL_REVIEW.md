# Revisión técnica — gradIA chat (PR-01 / PR-02)

**Fecha:** 2026-12-17  
**Agente / sesión:** OpenCode — revisión técnica de solo lectura  
**Alcance:** contraste de los diez documentos de producto y diseño con el repositorio de laboratorio `mastra-whatsapp-poc` y sus dependencias instaladas.  
**Carácter:** informe de preparación; no implementa producto, no modifica el laboratorio ni ejecuta pruebas pagadas o despliegues.  
**Estado:** revisión entregada y aprobada por el responsable; evidencia histórica de PR-01/PR-02 (no constituye validación ejecutada de VAL-01 a VAL-11).

---

## 1. Resumen ejecutivo

La dirección arquitectónica de gradIA chat es coherente con el alcance del MVP y con la evidencia histórica del laboratorio: monolito modular Node/TypeScript/Hono/Mastra sobre Cloud Run, PostgreSQL/Supabase con Auth, Storage y pgvector, frontend React/Vite separado y Zernio como único proveedor WhatsApp. No se ha encontrado una contradicción que obligue a cambiar el alcance ni la arquitectura propuesta.

La evidencia del smoke **no demuestra** las garantías centrales del producto que el propio diseño sigue marcando como pendientes:

1. **Historial efectivo del motor:** el smoke persiste la memoria nativa de Mastra durante `commercialAgent.generate()` y aplica las guardas de salida después. Un candidato bloqueado puede quedar en el historial interno y ser tratado como comunicado en el turno siguiente. No hay prueba de M1/M2, de mensajes humanos, de envíos inciertos ni de aceptación tardía. Es el riesgo bloqueante principal de A05/A07.
2. **Ejecución durable y despacho:** el smoke prueba transacciones y un advisory lock en el Control Plane, no una cola durable de turnos, leases, fencing, recuperación entre commit y publicación, Send Gate ni carreras entre dos instancias. Es bloqueante antes de A08.
3. **Permisos SQL nativos y de producto:** la migración del smoke solo aplica RLS y grants explícitos a las tablas `smoke_*`. Las tablas nativas creadas por `PostgresStore`/`PgVector` no están cubiertas, y el backend usa la conexión privilegiada de `DATABASE_URL`. No se puede reutilizar ese modelo como runtime de producto. Es bloqueante para los objetos propios de A01 y debe volver a probarse al incorporar objetos nativos en A04/A05.
4. **Identidad y roles:** el smoke resuelve un único `tenantId` activo por usuario, sin distinguir administrador, operador ni superadministrador, y hace que el `resourceId` de memoria y la propiedad del hilo pertenezcan al `userId` del operador. BL-A01 exige tres roles y el superadministrador no puede acceder automáticamente a conversaciones privadas; A07 exige identidad de conversación estable con independencia del operador.
5. **Generalización:** WM, contrato semántico y catálogo del smoke contienen enums y reglas de Senses (`servicioActual`, `categoriaInterna`, catálogos Demo B). No existe prueba de dos dominios comerciales distintos ni de políticas dinámicas.
6. **RAG, Zernio, correo, Evals y operación:** embeddings vía OpenRouter sin garantía contractual, sin fragmentación ni ciclo de revisión probado; contrato Zernio sin verificar; correo únicamente simulado; umbrales de calidad/capacidad y presupuesto no acordados.

**Recomendación:** aprobar la dirección del diseño y autorizar el inicio acotado de **BL-A01** junto con las pruebas locales aisladas de menor costo que permitan cerrar las incertidumbres de VAL-04/VAL-07/VAL-02 antes de llegar a A05/A07/A08. No autorizar todavía recursos pagos, servicios de mensajería real, proveedor de embeddings ni Evals vivas sin una autorización de gasto específica.

No se ejecutaron pruebas de software, builds, migraciones ni Evals en esta revisión. No se modificó `mastra-whatsapp-poc` ni se creó código de producto.

---

## 2. Baseline verificado

### 2.1. Documentos revisados

Los cinco documentos de producto en `docs/product/` y los cinco documentos de diseño en `docs/design/` fueron leídos en la versión 1.0 disponible, con foco en:

- `docs/product/PRODUCT_SCOPE.md`, `FUNCTIONAL_REQUIREMENTS.md`, `BUSINESS_FLOWS.md`, `MVP_BACKLOG.md`, `NON_FUNCTIONAL_REQUIREMENTS.md`.
- `docs/design/ARCHITECTURE.md` (§§5–14, AR-01–AR-12, V-01–V-10), `DATA_MODEL.md` (§§5, 8, 9, 13–16, MD-V), `CONVERSATION_ENGINE_DESIGN.md` (§§7–14, CE-V), `PROJECT_STRUCTURE.md` (§§3–12) e `IMPLEMENTATION_PLAN.md` (§§1–15).
- `AGENTS.md` y `docs/development/HANDOFF.md` para verificar el estado de partida.

### 2.2. Repositorio de laboratorio

- **Repositorio:** `D:\git\ai\mine\mastra-test\mastra-whatsapp-poc`
- **SHA revisado:** `263c67f4fd58b88629ac939e9c2dc6e69c8f87de`
- **Rama:** `main`
- **Working tree:** limpio en la comprobación de solo lectura.
- **Último commit relevante:** `263c67f` — documentación de cierre técnico y matriz de reutilización.
- **Lockfiles verificados:** existen `package-lock.json` en la raíz del PoC, en `experiments/cloudrun-smoke/backend/` y en `experiments/cloudrun-smoke/frontend/`.

**Versiones relevantes del laboratorio:**

| Componente | Versión declarada / observada | Nota |
|---|---|---|
| Node (requisito de los `package.json`) | `>=22.13.0` | El informe histórico del smoke observó Node `v24.22.1`; no se ejecutó en esta revisión. |
| `@mastra/core` | `1.89.0` | Fijada en raíz y en backend del smoke. |
| `@mastra/memory` | `1.44.0` | Fijada en raíz y en backend del smoke. |
| `@mastra/pg` | `1.40.1` | **Solo en el backend del smoke**; la raíz del PoC no declara `@mastra/pg` y usa LibSQL/DuckDB. |
| `@mastra/hono` | `1.7.31` | Backend del smoke. |
| `pg` | `^8.23.1` | Backend del smoke. |
| `hono` | `^4.13.27` | Backend del smoke. |
| `zod` | `^4.5.0` | Raíz y backend del smoke. |
| `typescript` / `vitest` | `^6.0.3` / `5.1.2` | Backend del smoke y raíz. |
| PostgreSQL del smoke histórico | PostgreSQL 17 (Supabase) | Reportado en `docs/INFRASTRUCTURE_SMOKE_RESULTS.md`; no se conectó ningún recurso en esta revisión. |

> Observación de inventario: la raíz del PoC no es el runtime del smoke. Cualquier traslado debe referenciar `experiments/cloudrun-smoke/backend/package.json` y su lockfile para las dependencias de producto; asumir las dependencias de la raíz induciría a error.

### 2.3. Evidencia inspeccionada y límites

Se inspeccionaron, entre otros:

- `experiments/cloudrun-smoke/backend/src/{agents,app,auth,config,control-plane,db,tenants,working-memory}.ts`.
- `experiments/cloudrun-smoke/supabase/migrations/20261216000001_smoke_schema.sql`.
- `docs/REUSABILITY_MATRIX.md`, `docs/INFRASTRUCTURE_SMOKE_RESULTS.md`, `docs/FINAL_REPORT.md` (§§7, 9, 10).
- Código y tipos instalados de `@mastra/core@1.89.0`, `@mastra/memory@1.44.0` y `@mastra/pg@1.40.1`, únicamente para confirmar APIs y comportamiento estático.

**Lo que el smoke sí acredita:** autenticación Supabase con JWT real, arranque Hono/Mastra en Cloud Run, TLS y pool PostgreSQL, persistencia de WM/hilo en PostgresStore, PgVector con filtro de tenant, Storage privado con URL firmada y transacciones de dominio con idempotencia en tablas `smoke_*` (evidencia histórica reportada: 49/49 checks y 6/6 de persistencia).

**Lo que no acredita:** proyección de historial efectivo, RLS/grants nativos, roles de producto, despacho durable completo, contrato Zernio, recepción de imágenes, correo real, operación con navegador automatizada, carga sostenida, calidad conversacional general ni aptitud para producción. El propio `docs/FINAL_REPORT.md` §§9–10 lo declara.

---

## 3. Hallazgos por severidad

### RT-01 — Alta (bloqueante A05/A07): el historial efectivo no está garantizado

**Evidencia:**

- `experiments/cloudrun-smoke/backend/src/app.ts:183-196`: después de `semanticAgent.generate()` se invoca `commercialAgent.generate()` con `memory: { thread, resource }` y recién después se ejecutan las guardas `findInternalCategoryLeaks`/`findInternalReferenceLeaks`; si fallan, se responde `response_blocked`.
- `experiments/cloudrun-smoke/backend/src/agents.ts:63-74,139-158`: `commercialAgent` usa `Memory` con `PostgresStore`, `lastMessages: 20`, WM en scope `thread`, y tools; el almacenamiento automático de mensajes es parte del ciclo de `generate()`.
- `experiments/cloudrun-smoke/backend/src/app.ts:198-201` y `:226-240`: la lectura de WM/historial se hace contra `runtime.memory`/`Memory`, no contra una proyección filtrada por estado de envío.
- `CONVERSATION_ENGINE_DESIGN.md` §8.3 ya identifica el problema y deja abiertas las opciones M1 (proyección nativa de mensajes efectivos) y M2 (contexto efectivo explícito + WM nativa), con revisión de AR-10 si ninguna cumple.

La inspección estática de las versiones fijadas confirma que `Memory` persiste mensajes de forma automática durante la generación y que existen opciones/APIs de configuración (`readOnly`, alcance de WM, `agentManaged`, merge de WM); sin embargo, **no se encontró ni se probó una API soportada que garantice por sí sola que un candidato bloqueado, fallido o incierto nunca entre al contexto efectivo**. Que el smoke haya pasado 49/49 no cubre este caso.

**Impacto:** el turno siguiente podría asumir como comunicado un precio, una condición o una acción que el cliente nunca recibió, o perder una corrección humana. Afecta directamente RNF-REL-01/03/05, CE-V01/CE-V02 y AI-03/AI-08.

**Acción mínima:** ejecutar el spike PR-02a/VAL-04 con las versiones fijadas antes de consolidar A05/A07: reproducción de candidato rechazado, fallo de envío, resultado incierto, aceptación tardía, reinicio, replay y mensaje humano sintético; comparar M1 y M2 y documentar la elegida. No construir una memoria paralela sin aprobación.

### RT-02 — Alta (bloqueante A08/B01): ejecución durable y Send Gate no demostrados

**Evidencia:**

- `experiments/cloudrun-smoke/backend/src/control-plane.ts:241` usa `pg_advisory_xact_lock(hashtext($1), hashtext($2))` dentro de operaciones del Control Plane; `:392-412` muestra transacciones breves para efectos de dominio.
- `control-plane.ts:117-142` contiene un `SimulatedEmailTransport` sin red; no existe un outbox/worker de turnos ni una cola durable.
- `app.ts:170-224`: el turno completo se ejecuta dentro del request HTTP; no hay tabla de trabajos/reclamaciones, lease persistente, fencing, ni recuperación entre commit y despacho.
- `ARCHITECTURE.md` §7.1–7.3 e `IMPLEMENTATION_PLAN.md` §3 (PR-02b) reconocen que Cloud Tasks/Scheduler es solo un candidato, no una decisión ni un servicio autorizado, y que los locks del smoke no protegen la generación ni el envío completo.

**Impacto:** pérdida de turnos o envíos duplicados tras caída/restart, respuestas automáticas después de un takeover si el gate no está coordinado con el modo, y estados inciertos presentados incorrectamente. Afecta RNF-REL-01/02/03/04/07 y CE-V08.

**Acción mínima:** PR-02b/VAL-07: PostgreSQL como fuente de verdad de trabajos/transiciones y comparación documentada de un mecanismo durable compatible con Cloud Run. Probar crash entre commit y publicación, efecto interno antes del checkpoint, lease vencido con worker aún activo, dos instancias y pausa entre autorización e inicio de red. Si se propone Cloud Tasks/Scheduler, presentar costo y límites antes de crearlo.

### RT-03 — Alta (bloqueante de objetos propios en A01; de nativos en A04/A05): permisos SQL incompletos

**Evidencia:**

- `20261216000001_smoke_schema.sql:158-214`: RLS habilitado y políticas definidas solo sobre tablas `smoke_*` y Storage; `:166-173` revoca grants a `anon`/`authenticated` y concede `SELECT` sobre tablas concretas del smoke.
- La migración no crea ni protege las tablas nativas que `PostgresStore`/`PgVector` crean en runtime; el propio `docs/INFRASTRUCTURE_SMOKE_RESULTS.md` (§4) y `docs/FINAL_REPORT.md` (§9, punto 12 y §10) señalan que faltan grants/RLS de Mastra y PgVector.
- `db.ts:32-47` construye el pool con `DATABASE_URL`; el patrón del smoke es una conexión privilegiada de base de datos, sin separación entre rol de migración/provisioning y rol de runtime no propietario.
- `app.ts:1,106-125` crea `MastraServer`, lo inicializa y monta rutas `/api/*` incluida `/api/working-memory` (`app.ts:254`), con una única comprobación de autenticación; no hay separación por rol ni lista blanca de endpoints de producto.
- `DATA_MODEL.md` §13.1 ya establece el requisito de rol no propietario, RLS con contexto transaccional, grants explícitos, prohibición de usar la conexión `postgres` como runtime ordinario y bloqueo de rutas genéricas.

**Impacto:** fuga entre negocios o exposición de memoria/historial a través de Data API o rutas genéricas; además, copiar el `revoke all ... public` del smoke en un proyecto con otros recursos podría afectar objetos ajenos. Afecta RNF-SEC-02 y CE-V04.

**Acción mínima:** definir el modelo de roles desde A01 (migración/provisioning separado del runtime, runtime no propietario y con grants mínimos), aplicar RLS a las tablas de dominio y verificar con consultas directas y pruebas de dos tenants. En A01 validar los objetos que realmente cree; al incorporar Mastra/PgVector en A04/A05, inspeccionar objetos, propietarios, políticas y grants efectivos después de `init`/upgrade. No montar `MastraServer` ni `/api/working-memory` como superficie pública de producto.

### RT-04 — Alta (A01 y A07): auth del smoke sin roles de producto e identidad de conversación acoplada al operador

**Evidencia:**

- `auth.ts:54-70`: `resolveTenantForUser` solo selecciona un tenant activo por `user_id`; no lee ni expone rol, no distingue administrador/operador y no contempla `platform_admins`. El rechazo de múltiples tenants es coherente con el límite del MVP (`DATA_MODEL.md` §5.2, `FUNCTIONAL_REQUIREMENTS.md` RF-TEN, un tenant por usuario), por lo que no es un defecto en sí; lo ausente son los **roles** y el superadministrador.
- `app.ts:106-114`: el contexto de auth solo guarda `{ userId, email, tenantId }`; todas las rutas autenticadas comparten el mismo nivel de permiso.
- `app.ts:65-70,173`: `makeThreadIds` namespaces el `threadId` por tenant, pero construye `resourceId: user:${userId}`; `app.ts:137-152` comprueba la propiedad del hilo contra un único `user_id` en `smoke_thread_owners` y exige igualdad con el usuario autenticado. Así, el acceso y la memoria quedan atados al operador del CRM. `IMPLEMENTATION_PLAN.md` §7 (BL-A05) exige identidad de hilo/resource aislada por negocio y conversación, **no por usuario operador**, y `MVP_BACKLOG.md` BL-A07 exige que otro operador autorizado consulte la misma conversación sin crear un hilo nuevo.

**Impacto:** A01 no puede aceptarse con la autorización del smoke: falta la matriz de tres roles y la garantía de que el superadministrador no accede automáticamente a conversaciones privadas. Si se reutiliza el modelo de propiedad y `resourceId` del smoke en A05/A07, dos operadores no podrán compartir la misma conversación o terminarán con historiales separados/incorrectos.

**Acción mínima:** implementar en A01 identidad de negocio, pertenencia y roles (administrador del negocio, operador, superadministrador con alcance de plataforma) con pruebas positivas/negativas y una matriz de permisos; no exponer conversaciones al superadministrador por defecto. En A05/A07 definir la identidad estable de conversación e interlocutor con independencia del operador.

### RT-05 — Media-Alta (A02/A05/A06): esquemas de negocio aún acoplados a Senses

**Evidencia:**

- `working-memory.ts:14-22`: `servicioActual: z.enum(SERVICE_IDS)`, `categoriaInterna: z.enum(['junior','senior','master'])` y modalidad con enums específicos; `:58-59` elimina `categoriaInterna` solo al proyectar al prompt, pero el schema persistido sigue conteniendo términos de Senses.
- `semantic.ts:34-38`: `serviceIdSchema` y `categorySchema` son enums fijos de los servicios/categorías de Senses.
- `tenants.ts:42-57,146-168`: catálogos y perfiles Senses/Demo B hardcodeados; no son datos de producto.
- `agents.ts:125-158`: `semanticAgent` y `commercialAgent` reciben instrucciones y tools específicas del laboratorio; `submitPaymentReceipt` y parte de las reglas de derivación no pertenecen al MVP.
- `CONVERSATION_ENGINE_DESIGN.md` §8.1 propone un esquema WM genérico y `DATA_MODEL.md` §5–6 exige catálogo relacional y políticas configurables; `IMPLEMENTATION_PLAN.md` §3 (VAL-03) exige dos dominios comerciales distintos.

**Impacto:** el producto no sería configurable para negocios con productos/servicios, monedas y políticas distintas sin cambiar código; además, el smoke no valida que el contrato semántico ni la WM sean genéricos.

**Acción mínima:** diseñar y probar con dos dominios sintéticos no-Senses, catálogo relacional, variantes/precios/monedas, políticas estructuradas y WM estricta sin enums de servicio. No persistir `categoriaInterna` ni precios/estados de pago en WM. Mantener la validación de IDs dinámica contra el catálogo vigente.

### RT-06 — Media (A04/A09): RAG y embeddings sin garantía de proveedor ni ciclo de vigencia probado

**Evidencia:**

- `docs/INFRASTRUCTURE_SMOKE_RESULTS.md` y `docs/FINAL_REPORT.md` §9 indican que el smoke usó `openai/text-embedding-3-small` (1536 dimensiones) mediante un endpoint OpenAI-compatible de OpenRouter; el propio documento advierte que la dependencia del proveedor no está garantizada contractualmente.
- No hay evidencia de fragmentación, revisión de documento, desactivación, job de indexación antiguo ni posfiltro de vigencia; `smoke_documents` quedó como deuda de limpieza y el índice real lo gestiona `PgVector`.
- `docs/REUSABILITY_MATRIX.md` clasifica Knowledge nativo de Mastra como alpha y no recomienda usarlo como base única de producto.

**Impacto:** respuestas con información obsoleta o de otro tenant, costos de embeddings no acotados y dependencia de un proveedor sin respaldo contractual. Afecta RNF-REL-06, RNF-CST y CE-V06/MD-V05.

**Acción mínima:** antes de A04, confirmar proveedor/modelo/dimensión, política de fragmentación, IDs de vector y filtro obligatorio por tenant; probar actualización/desactivación con un job antiguo y consultas sin evidencia. Antes de A09, medir relevancia y costo con presupuesto aprobado. No adoptar Knowledge alpha ni crear una segunda tabla de vectores.

### RT-07 — Media (A08/B03/C06): contrato Zernio sin verificar

**Evidencia:** el smoke no integra Zernio; no hay evidencia de autenticación de webhook, identidad estable de conexión/evento/mensaje, timestamps/orden, estados de envío, límites, media ni reconciliación. `ARCHITECTURE.md` §10 y §14 (V-05) y `DATA_MODEL.md` MD-V03 lo dejan explícitamente pendiente.

**Impacto:** no se puede construir A08 con garantías de deduplicación, orden o entrega; los mensajes inciertos o duplicados pueden corromper el historial o duplicar envíos.

**Acción mínima:** documentar el contrato real y ejecutar una prueba autorizada con número/credenciales de prueba antes de A08; ampliar a media en B03 y control definitivo de ventana en C06. No inventar garantías de exactly-once ni reconstruir orden que el proveedor no informe.

### RT-08 — Media (transversal; cierre A09/B/C): Evals, capacidad, presupuesto, correo, privacidad y operación no acreditados

**Evidencia:**

- `docs/INFRASTRUCTURE_SMOKE_RESULTS.md` y `docs/FINAL_REPORT.md` §§9–10: sin carga sostenida, HA, backups/DR, rotación de secretos, rate limiting, auditoría ni gestión de incidentes; el frontend no se probó con navegador interactivo; se usó `SimulatedEmailTransport`; el presupuesto histórico del smoke (USD 5) no se hereda.
- `NON_FUNCTIONAL_REQUIREMENTS.md` y `IMPLEMENTATION_PLAN.md` §11/§13 dejan pendientes umbrales de calidad/latencia/capacidad, presupuesto, retención/borrado, RPO/RTO, proveedor de correo y destinatarios autorizados.
- No se ejecutaron Evals ni pruebas de carga en esta revisión; la evidencia de fases del laboratorio es histórica y no constituye línea base del producto.

**Impacto:** no se puede cerrar la puerta A ni autorizar piloto con base en los checks del smoke; el costo puede crecer sin control y el tratamiento de datos sensibles puede quedar indefinido.

**Acción mínima:** acordar con el responsable, antes de A09/C08, rúbrica, muestra, repeticiones, límites de inferencia/contexto, presupuesto y procedimiento de pausa. Diseñar desde A01 la minimización y el manejo de secretos/datos sintéticos; dejar C07/C08 para correo real, retención, borrado, backup/restore y condiciones del piloto.

### RT-09 — Baja (trazabilidad documental): precisión de la evidencia y del alcance de reutilización

**Evidencia:**

- El resumen del smoke puede leerse como si la RLS cubriera todo el proyecto; la migración solo la aplica a `smoke_*` y el informe final aclara la brecha. Conviene mantener esa distinción explícita en cada referencia.
- `docs/development/HANDOFF.md` estaba desactualizado respecto de esta revisión (indicaba la revisión como pendiente); se actualiza al cierre de esta sesión.
- En la fecha original de esta revisión, el directorio de producto no era todavía un repositorio Git (`no .git`) y no existía `README.md`. Actualización 2026-12-17: `gradia-chat` ya está inicializado en rama `main` con historial y remoto `origin`, se creó `README.md`, BL-A01 se implementó en local y se desplegó en staging remoto sintético; el estado operativo, los commits y la evidencia se registran en `docs/development/HANDOFF.md` y `docs/operations/STAGING_A01.md`.
- `IMPLEMENTATION_PLAN.md` §4 menciona `smoke/src/...` como abreviatura; la ruta real es `experiments/cloudrun-smoke/backend/src/...`.

**Impacto:** riesgo de que un agente interprete como validado algo que solo es evidencia parcial o copie dependencias equivocadas. No cambia el alcance ni bloquea A01 si se corrige la trazabilidad.

**Acción mínima:** mantener las referencias con ruta y SHA completos, registrar `docs/validation/TECHNICAL_REVIEW.md` como evidencia de PR-01/PR-02 y no tratar este informe como validación ejecutada de VAL-01–VAL-11.

---

## 4. Matriz de reutilización confirmada

Leyenda: **RD** reutilizar patrón/función; **RA** adaptar antes de usar; **EX** solo referencia o evidencia; **PV** pendiente de validación; **NR** no reutilizar. La clasificación está confirmada por inspección estática del SHA indicado; **ningún componente fue copiado ni probado en ejecución durante esta revisión**.

| Componente / ruta en `mastra-whatsapp-poc` | Clasificación | Confirmación y adaptación obligatoria | BL |
|---|---|---|---|
| `experiments/cloudrun-smoke/backend/src/db.ts`, `config.ts` | RD / RA | Patrón de TLS estricto (`rejectUnauthorized`), pool acotado y parámetros explícitos; adaptar configuración por ambiente, separar roles/pools, timeouts, `application_name` y no exigir nombres/esquemas del smoke. | A01 |
| `experiments/cloudrun-smoke/backend/src/auth.ts`, `app.ts`, `index.ts` | RA | Patrón de verificación JWT y middleware fail-closed; reescribir autorización de tres roles, superadmin sin acceso a conversaciones, eliminar `/api/smoke/*`, `/api/working-memory` y exposición genérica de `MastraServer`. | A01/A07/A08 |
| `experiments/cloudrun-smoke/backend/src/agents.ts` (`Memory` + `PostgresStore`) | RA / PV | Conservar la integración nativa y WM en scope `thread`; fijar versiones, eliminar enums/reglas Senses y resolver VAL-04 antes de confiar en el historial. | A05 |
| `experiments/cloudrun-smoke/backend/src/working-memory.ts`; `src/phase2/schemas/working-memory.ts` | RA / PV | Mantener Zod estricto y validación de actualizaciones; retirar `servicioActual`/`categoriaInterna` y campos no pertinentes; probar correcciones, reinicio y concurrencia. | A05 |
| `experiments/cloudrun-smoke/backend/src/semantic.ts`; `src/phase2/schemas/semantic.ts` | RA | Conservar Structured Output strict y normalización; hacer referencias dinámicas contra catálogo y dominio, no enums de servicio; el resultado semántico debe orientar el turno. | A05 |
| `experiments/cloudrun-smoke/backend/src/visibility.ts`, `internal-refs.ts`; `src/phase2/guards/visibility.ts`, `src/phase4/guards.ts` | RA | Reutilizar guardas deterministas de fugas; extraer términos/IDs de la política de cada tenant y aplicar antes del despacho, sin depender de la salida del LLM. | A05/A06 |
| `experiments/cloudrun-smoke/backend/src/control-plane.ts`; `src/phase3/control-plane.ts` | RA / EX | Reutilizar patrón de transacciones, advisory lock acotado, idempotencia y constraints; adaptar a dominio de producto, renombrar tablas y separar efectos/ledger. El Control Plane en memoria es solo especificación. No trasladar pagos, recibos ni correo simulado. | A06/B02/B04 |
| `experiments/cloudrun-smoke/supabase/migrations/20261216000001_smoke_schema.sql` | RA | Usar como referencia de RLS/grants/Storage/pgvector; crear migraciones nuevas M01–M09, no copiar `smoke_*`, pagos ni `revoke` global; cubrir objetos nativos y roles de producto. | A–C |
| `experiments/cloudrun-smoke/backend/src/vector.ts`; `src/phase2/fixtures/catalog.ts` | RA | Reutilizar PgVector, filtro obligatorio de tenant y posfiltro; añadir fragmentación, revisión, vigencia, proveedor confirmado y pruebas de job obsoleto. El catálogo Senses solo sirve como fixture de referencia. | A04/A03 |
| `experiments/cloudrun-smoke/backend/src/storage.ts` | RA | Conservar bucket privado y URL firmada; adaptar autorización, validación MIME/tamaño, ruta opaca, límites y ciclo de vida para imágenes de B03. | B03 |
| `experiments/cloudrun-smoke/backend/src/tools.ts`, `workflows.ts`; `src/phase3/tools.ts`, `workflows.ts` | RA / EX | Reutilizar contratos `createTool`, `RequestContext`, validación y orquestación donde aporte; retirar `submitPaymentReceipt` y efectos simulados; adaptar derivación/crisis a políticas aprobadas. | A05/A06/B |
| `experiments/cloudrun-smoke/frontend/src/` | RA | Reutilizar login, cliente HTTP y bandeja mínima como referencia; corregir identidad de hilo por conversación, sesión/refresh, estados de error y pruebas de navegador. El bug de historial corregido en `d45c874` no tiene confirmación visual final registrada. | A07/B/C |
| `experiments/cloudrun-smoke/backend/scripts/` y `tests/phase2`–`phase5` | EX / RA | Convertir scripts y Golden en pruebas parametrizadas, sintéticas y deterministas; separar llamadas pagadas del flujo por defecto y no reutilizar contraseñas fijas ni datos Senses. | A–C |
| Knowledge nativo de Mastra (`src/phase4/knowledge.ts`) | PV / NR | API alpha y búsqueda keyword-only con LibSQL en la evidencia; no usarlo como base única de RAG sin validación y justificación nuevas. | A04 |
| Fábricas locales LibSQL/DuckDB, baseline `src/mastra` y `workers/cloudflare-smoke/` | EX / NR | Solo referencia histórica o de pruebas puras; no usar como persistencia de producto ni como runtime del MVP. | — |
| `experiments/cloudrun-smoke/backend/Dockerfile` y configuración de build | RA | Mantener Node 24/no root y build reproducible; añadir CI, lockfile único, separación backend/frontend, secretos fuera de la imagen y escaneo. | A01/A07 |

---

## 5. Registro de validaciones VAL-01 a VAL-11

Los IDs `VAL-*` agrupan las validaciones de los cuatro documentos técnicos según `IMPLEMENTATION_PLAN.md` §3. Los IDs originales se conservan para trazabilidad. El momento límite es una **puerta lógica por BL**, no una fecha calendario inventada. En la revisión original ninguna validación se declaró `validada`: todas permanecieron `Pendiente` porque no se ejecutaron pruebas nuevas. Las actualizaciones locales del 2026-12-17 registran evidencia parcial en las filas afectadas, pero ninguna validación cambia a `validada` sin revisión y aprobación.

| Grupo | IDs de origen | Momento límite | Estado | Evidencia actual y brecha principal | Prueba propuesta |
|---|---|---|---|---|---|
| **VAL-01** — Build y reutilización | V-10, PS-V01, PS-V05 | Revisión antes de A01; build local cuando se autorice | **Pendiente** | Revisión: SHA, package.json, lockfiles y matriz inspeccionados, sin repositorio de producto ni build ejecutado. Actualización 2026-12-17: repositorio creado, workspace con lockfile único, `npm run typecheck` y `npm run build` pasan; imagen Docker del backend y frontend desplegados en staging sintético (`docs/operations/STAGING_A01.md`). Falta revisión y reproducibilidad en entorno limpio o CI. | T01 |
| **VAL-02** — Fronteras y permisos | V-03, MD-V02, CE-V04, PS-V02, PS-V03 | Diseño antes de A01; comprobar con cada recurso A01/A04/A05 | **Pendiente** | Revisión: RLS/grants solo en `smoke_*`; conexión runtime privilegiada; sin roles de producto; `MastraServer` y `/api/working-memory` montados. Actualización 2026-12-17: M01 en esquema `app` con roles/RLS/grants de producto, `gradia_runtime` sin SUPERUSER/BYPASSRLS; pruebas de seguridad A01 locales y staging remoto; A02 añadió política RLS/grants por columna para `assistants`; A03 añadió M02/RLS de catálogo; A04 añadió M03 `knowledge_documents`/`jobs` con RLS y grants y PgVector nativo `app_vectors.knowledge_chunks` con DML solo runtime/provisioner; A05 añadió M04 `contacts`/`conversations`/`messages`/`turns` con RLS/grants y PostgresStore nativo en `app_mastra` con DML solo runtime/provisioner; backend `v5` verificado en staging (ledger M01–M04, tablas `app_mastra` presentes, health `200`); A06 añadió en local y en staging (migración 07, imagen `v6`) `commercial_state`/`commercial_actions` con RLS, grants acotados, revocación de roles Data API y pruebas de acceso directo; ledger remoto con 7 versiones y verificación de health/API; **límite**: las tablas nativas PgVector/Mastra no tienen RLS propia porque sus pools no propagan `app.tenant_id`, se compensa con filtro de tenant + revalidación relacional y roles Data API sin acceso. Condición de cierre A08 y pruebas necesarias documentadas en `docs/product/MVP_BACKLOG.md` BL-A08 y `docs/development/HANDOFF.md`; falta revisión e implementación antes de producción/A08. | T02, T07 |
| **VAL-03** — Esquemas y políticas | V-02, MD-V06, CE-V03 | Antes de A02/A03/A05/A06 según componente | **Pendiente** | Revisión: WM y contrato semántico con enums Senses; catálogos Demo B; no hay dos dominios comerciales distintos ni políticas dinámicas probadas. Actualización A02/A03/A05: configuración genérica de seis secciones y políticas estructuradas (default deny, sin enums Senses); catálogo relacional de dos dominios (oficina/PEN y diseño/USD); contrato semántico genérico y WM estricta con correcciones probados en A05 local con modelos deterministas; backend A05/A06 (`v6`) verificado en staging con migración 07; A06 añadió control comercial determinista (selección/preferencia, elegibilidad, tools Mastra con contexto autorizado y bloqueos con códigos saneados) probado con dos dominios y modelos deterministas. Falta validar con LLM real, Evals, políticas dinámicas y condiciones que no conceden permisos. | T05 |
| **VAL-04** — Historial y WM | V-01, MD-V01, CE-V01, CE-V02 | Spike antes de consolidar A05/A07; exclusión concurrente antes de A08; ampliar B01 | **Pendiente** | Revisión: `commercialAgent.generate()` persiste antes de las guardas; sin pruebas de estados, mensajes humanos, reinicio ni concurrencia. Actualización 2026-12-17: spike local 11/11 con modelo/canal falsos, D-01 aprobada como M2 (`docs/decisions/D-01-historial-efectivo-m2.md`) e implementada en A05 local: contexto efectivo explícito, `Agent.generate` con `lastMessages:false`/`readOnly:true`, WM nativa Zod bajo advisory lock con relectura, persistencia y reinicio probados con modelos deterministas; referencias/ambigüedad y pendientes excluidos del historial efectivo. Sesión correctiva 2026-12-18: `readOnly:true` aplicado en `native-memory.ts` y verificado con cero mensajes en `app_mastra.mastra_messages`; historial efectivo corregido para devolver los 50 mensajes más recientes en orden ascendente; WM revalida turno/fence/lease antes de escribir y rechaza escritor con lease expirada. Staging `v6` verificado con migración 07 y health/API. Pendiente verificación multi-proceso/fencing completo (condición de cierre y pruebas en HANDOFF/BL-A08), garantía de `recentOfferRefs` solo con mensajes outbound `accepted` en A08 y proveedor real. | T03 |
| **VAL-05** — Grounding y salida | CE-V05 | Antes de A05/A06/A09 | **Pendiente** | Revisión: el smoke tiene guardas de fugas concretas, pero no grounding general de importes/afirmaciones críticas ni recomposición sin doble efecto en dos dominios. Actualización A05/A06 local: guardas deterministas bloquean precio sin evidencia/no autorizado, descuento porcentual no autorizado, exposición interna y confirmación de acciones no ejecutadas; A06 exige acción `applied` en el ledger del turno para confirmar selección/preferencia y bloquea confirmaciones ficticias de compra/pago/cita/ticket; catálogo/knowledge se consultan con tenant de servidor y revalidación. Sesión correctiva 2026-12-18: la guarda de precios verifica correspondencia oferta–importe–moneda por segmento y bloquea emparejamientos o monedas incorrectas; pruebas unitarias e integración añadidas; corrección `cc46ad1` acepta moneda pospuesta (`cuesta 49 soles`, `cuesta 49 PEN`) y notación `S/. 49`, bloquea `S/. 999` y añade pruebas de regresión. Backend `v6` verificado en staging con migración 07 y health/API (sin turno conversacional end-to-end ni LLM real); la corrección de precios queda pendiente de imagen `v7`. Falta grounding con LLM real/Evals, recomposición y revisión A06/A09. | T05 |
| **VAL-06** — RAG | V-06, MD-V05, CE-V06 | Antes de A04; medir relevancia y costo antes de A09 | **Pendiente** | Revisión: embeddings usados vía OpenRouter sin garantía contractual; sin fragmentación, revisión, desactivación, job antiguo ni presupuesto confirmado. Actualización A04 local y staging (2026-12-17): M03, PgVector nativo 1536 con HNSW, fragmentación con encabezados/FAQ, trabajos `index_document` con lease/fence, publicación por revisión, desactivación/actualización, cancelación de job obsoleto, fallos y aislamiento probados con embeddings deterministas locales (`deterministic-local-v1`, sin costo); backend A04 imagen `v4` en staging con búsquedas paráfrasis verificadas y `not_found` para consulta ajena. D-05 real de proveedor/modelo/dimensión, calidad semántica, calibración y límite RLS de PgVector nativo pendientes. | T06 |
| **VAL-07** — Trabajo durable y despacho | V-04, MD-V04, CE-V08, PS-V06 | Diseñar antes de A04 si la indexación requiere jobs; validar antes de A08; ampliar B01 | **Pendiente** | Control Plane transaccional sin cola de turnos, lease/fence, recuperación commit/publicación ni Send Gate; Cloud Tasks/Scheduler no autorizado ni medido. | T04 |
| **VAL-08** — Zernio | V-05, MD-V03, CE-V07 | Antes de A08; media en B03; control definitivo de ventana en C06 | **Pendiente** | Sin integración con Zernio ni contrato verificado de webhook, identidad, orden, estados, límites o media. | T08 |
| **VAL-09** — Pruebas y medición | V-08, CE-V10, PS-V04 | Estrategia desde A01; criterios acordados antes de A09; revisar C08 | **Pendiente** | Evidencia histórica del laboratorio; no hay rúbrica, muestra Golden compatible, límites ni presupuesto del producto aprobados. | T09 |
| **VAL-10** — Atención humana y crisis | V-07, MD-V07, CE-V09 | Antes de B01/B02/B04 según flujo | **Pendiente** | Flujo de crisis del smoke basado en reglas Senses y correo simulado; sin procedimiento operativo aprobado ni prueba de takeover/transiciones. | T10 (B) |
| **VAL-11** — Privacidad, operación y correo | V-09, MD-V08, MD-V09, CE-V11 | Diseño desde A; lectura/contactos C05; proveedor/destinatarios antes de C07; cierre C08 | **Pendiente** | Sin retención/borrado, backups/RPO/RTO, proveedor de correo real ni política de datos sensibles aprobada. El smoke usó correo simulado. | T11 (A/C) |

**Regla de lectura:** las validaciones no bloquean A01 todas a la vez. Para autorizar A01 deben resolverse las condiciones de identidad/roles, roles SQL/RLS de los objetos que A01 cree, entorno/secretos y build. VAL-04, VAL-06, VAL-07, VAL-08 y VAL-09 deben programarse en sus puertas respectivas y no pueden declararse cumplidas por el smoke.

---

## 6. Decisiones que requieren aprobación

| ID | Decisión | Momento / recomendación |
|---|---|---|
| **D-01** | Elección entre **M1** (proyección nativa de mensajes efectivos) y **M2** (contexto efectivo explícito + WM nativa) para el historial del motor. | **Aprobada por el responsable (2026-12-17): M2** (`docs/decisions/D-01-historial-efectivo-m2.md`). Contexto efectivo explícito + WM nativa con `lastMessages: false` y `readOnly: true`; no crear una segunda memoria. La coordinación concurrente de WM se define antes de A05/A08. |
| **D-02** | Modelo de roles SQL y RLS: separación migration/provisioning vs runtime no propietario; políticas de dominio y tratamiento de objetos nativos. | Aprobar el principio para A01 y validarlo con T02/T07. No usar la conexión privilegiada del smoke como runtime ni copiar `revoke` globales sin análisis. En A04/A05 extender la prueba a Mastra/PgVector. |
| **D-03** | Mecanismo de ejecución durable y presupuesto: PostgreSQL como fuente de verdad + Cloud Tasks/Scheduler o alternativa equivalente. | Antes de A08; diseñar antes de A04 solo si la indexación lo requiere. Autorizar T04 local primero; cualquier recurso remoto/servicio con costo requiere propuesta de costo y autorización específica. |
| **D-04** | Implementación real de identidad y autorización de producto: tres roles, pertenencia a un tenant, matriz de permisos y superadministrador sin acceso automático a conversaciones. | Requerido en A01. Aprobar la matriz funcional y el procedimiento de inicialización de dos negocios sintéticos; no reutilizar usuarios/credenciales del smoke. |
| **D-05** | Proveedor/modelo/dimensión de embeddings, estrategia de fragmentación y política de vigencia. | **Aprobación parcial (2026-12-17):** el responsable autorizó avanzar sin costo con embeddings deterministas locales 1536 (`deterministic-local-v1`) para la implementación local de A04, sin llamadas pagadas (`docs/decisions/D-05-embeddings-locales-a04.md`). Proveedor/modelo/dimensión reales, disponibilidad, costo, tratamiento de datos y calibración semántica siguen pendientes antes de A09/piloto. |
| **D-06** | Contrato real de Zernio y entorno de prueba autorizado (número/credenciales de prueba, límites y costo). | Antes de A08; sin contrato verificado no iniciar la integración. |
| **D-07** | Políticas de negocio y umbrales: rúbrica Golden, límites de inferencia/contexto, latencia/capacidad, presupuesto, motivos/prioridades de tickets y procedimiento de crisis, retención/borrado, backups y correo. | VAL-03/05/09/10/11 en sus puertas. Para A01 solo se requiere la política de datos sintéticos, secretos y mínimos de acceso; el resto no debe adelantarse ni inventarse. |
| **D-08** | Autorización de repositorio y entorno de A01: inicialización Git de `gradia-chat`, lockfile/versiones de producto, proyecto de base de datos/entorno sintético y techo de gasto. | Repositorio Git inicializado; A01 implementado en local y desplegado en staging remoto sintético propio (`gradia-chat-staging` en Supabase/GCP y `gradia-chat-web` en Cloudflare Pages), con cuenta de facturación del responsable vinculada, sin alertas de presupuesto configuradas y sin recursos del smoke reutilizados. Evidencia y límites en `docs/operations/STAGING_A01.md`; A01 aceptado por el responsable el 2026-12-17. |

---

## 7. Pruebas mínimas propuestas

Ninguna de estas pruebas fue ejecutada en esta revisión. Los nombres de comandos son propuestas para el repositorio de producto futuro; deberán ajustarse al workspace que se cree. Las pruebas deterministas usan stubs/fakes y no realizan llamadas facturables.

| ID | Objetivo | Comando planificado | Entorno | Costo | Cubre |
|---|---|---|---|---|---|
| **T01** | Verificar instalación reproducible, typecheck, build backend/frontend y suite determinista con lockfile fijado. | `npm ci && npm run typecheck && npm run build && npm test` | Local/CI con Node 24 y el lockfile del producto; sin despliegue. | 0 APIs; cómputo local/CI. | VAL-01, PS-V01/V05 |
| **T02** | Comprobar roles migration/provisioning/runtime, RLS de tablas propias y, cuando se creen, permisos de objetos nativos Mastra/PgVector; intentar acceso directo/Data API y acceso cruzado. | `npm run test:integration -- permissions` (nombre propuesto) | PostgreSQL 17 + pgvector local o entorno sintético aislado; dos usuarios/tenants; sin datos reales. | 0 si es local; costo de instancia si se autoriza remoto. | VAL-02, DM-T15, RNF-SEC-02 |
| **T03** | Reproducir el caso de historial efectivo con modelo y canal falsos: candidato bloqueado, fallo/incertidumbre de envío, aceptación tardía, reinicio, replay, mensaje humano, dos operadores y escritor vencido; comparar M1/M2. | `npm run test:spike -- memory-effective-history` (nombre propuesto) | Servicio local con PostgreSQL real y versiones fijadas de Mastra; modelo/canal deterministas; sin llamadas a proveedores. | 0 APIs pagadas; cómputo local. | VAL-04, CE-V01/02, MD-V01 |
| **T04** | Probar recuperación durable y Send Gate con dos procesos: crash entre commit/publicación, efecto interno antes de checkpoint, lease vencido, evento duplicado, takeover y pausa antes de la llamada externa. | `npm run test:integration -- durable-execution` (nombre propuesto) | Dos instancias locales contra el mismo PostgreSQL y canal falso; luego, si se elige, experimento remoto autorizado con Cloud Tasks/Scheduler. | 0 en local; remoto a presupuestar y autorizar. | VAL-07, CE-V08, MD-V04, RNF-REL-01/02/03/04/07 |
| **T05** | Validar dos dominios comerciales no-Senses: catálogo relacional, variantes/precios/monedas, WM sin enums, políticas dinámicas, grounding de importes y recomposición sin duplicar efectos. | `npm run test:domain -- two-tenants` (nombre propuesto) | Local con dos tenants sintéticos y modelo sustituto; el grounding cualitativo con LLM se reserva para Evals autorizadas. | 0 con stubs; Evals pagan solo con autorización. | VAL-03, VAL-05, CE-V03/V05, MD-V06 |
| **T06** | Probar ciclo de RAG: proveedor/modelo/dimensión, fragmentación, filtro tenant, actualización/desactivación, job obsoleto, posfiltro de vigencia y ausencia de evidencia. | `npm run test:integration -- rag-lifecycle` (nombre propuesto) | Local con PgVector y embeddings deterministas; una prueba mínima con proveedor real solo si se autoriza y con presupuesto. | 0 local; embeddings reales a cotizar/medir. | VAL-06, CE-V06, MD-V05 |
| **T07** | Ejecutar la aceptación de acceso de BL-A01: dos negocios sintéticos, tres roles, credenciales inválidas, IDs manipulados, superadmin sin conversaciones, persistencia tras reinicio. | `npm run test:integration -- a01-access` (nombre propuesto) | App y PostgreSQL locales/entorno sintético aislado; sin recursos del smoke. | 0 APIs; infra local o staging autorizado. | VAL-02, RF-TEN-01–06, AI-03 parcial |
| **T08** | Verificar contrato Zernio: autenticación de webhook, identidad de evento/mensaje, orden disponible, estados, límites, media y reconciliación. | `npm run test:contract -- zernio` (nombre propuesto) | Documentación + prueba autorizada con número/credenciales de prueba; no ejecutar todavía. | Costo del proveedor y mensajes de prueba a confirmar; no autorizado. | VAL-08, MD-V03, CE-V07 |
| **T09** | Calibrar rúbrica, muestra Golden compatible, presupuesto de inferencia, límites de contexto y prueba de carga/saturación. | `npm run eval:smoke -- --limit <N> --budget <USD>` (nombre propuesto) | Dataset sintético aislado; modelos/juez solo tras confirmar disponibilidad y presupuesto. | Pagado, variable; requiere autorización explícita. | VAL-09, CE-V10 |
| **T10/T11** | Validar atención humana/crisis y privacidad/operación: transiciones, aviso único, retención/borrado, backup/restore, correo y destinatarios. | Pruebas de integración y E2E definidas en B/C. | Entorno sintético de B/C; proveedor de correo y Storage solo cuando se autoricen. | Infraestructura y proveedor a presupuestar. | VAL-10, VAL-11 |

**Orden recomendado:** T01 + T07 junto con el arranque de A01; T03 antes de A05; T02 completo y T06 antes de A04/A05 según el componente; T05 antes de A02/A05; T04 antes de A08; T08 antes de A08; T09 antes de cerrar A09; T10/T11 en B/C. T02 debe repetirse en cada recurso nuevo que cree objetos o permisos.

---

## 8. Riesgos bloqueantes de BL-A01 y condiciones de inicio

BL-A01 no necesita resolver VAL-04/VAL-06/VAL-07/VAL-08, pero sí debe quedar aislado de ellas y no crear deuda que las contradiga:

1. **Autorización y entorno:** no se ha autorizado todavía el repositorio de producto, el proyecto PostgreSQL/Supabase de A01 ni un presupuesto. Se requiere decisión explícita sobre el entorno sintético y el gasto máximo antes de crear recursos remotos. No reutilizar credenciales, bucket, usuarios ni presupuesto del smoke.
2. **Autorización de producto:** el smoke no implementa administrador/operador/superadministrador ni la regla de que el superadministrador no accede automáticamente a conversaciones privadas. A01 debe implementar la matriz de roles y probarla con dos negocios sintéticos.
3. **Permisos SQL:** el esquema M01 debe incluir roles, grants y RLS de dominio desde el inicio; no usar el rol propietario/privilegiado de `DATABASE_URL` como runtime ordinario. Si A01 inicializa objetos nativos de Mastra/PgVector, debe incluir su inspección y prueba de permisos; si no los inicializa, debe quedar documentado que esa validación pasa a A04/A05.
4. **Superficie HTTP:** no montar `MastraServer`, `/api/smoke/*` ni `/api/working-memory` en la aplicación de producto. Exponer solo health y las rutas de identidad/administración mínimas que A01 necesite, con autenticación y autorización por rol.
5. **Build y versiones:** partir de un único lockfile de producto con Node/TypeScript/Mastra/Hono fijados y build reproducible. Tener presente que `@mastra/pg` solo está declarado en el backend del smoke, no en la raíz del PoC.
6. **Datos y secretos:** usar únicamente datos sintéticos; `.env.example` solo con nombres/placeholders; secretos fuera del repositorio, de imágenes y del frontend; TLS validado sin desactivar `rejectUnauthorized`.
7. **Alcance del hilo:** aunque A01 no implemente el motor, el modelo de identidad no debe consolidar `threadId` dependiente del operador. La conversación se identificará por negocio e interlocutor/canal estable; los operadores autorizados accederán a la misma conversación en A07.
8. **Estado de aceptación:** si no se autoriza un entorno externo para desplegar y probar persistencia fuera del proceso, A01 podrá implementarse y probarse localmente, pero no podrá marcarse `Aceptado` hasta completar la evidencia de despliegue/persistencia exigida por su resultado.

---

## 9. Ajustes documentales propuestos

No se propone cambiar alcance, arquitectura ni modelo de datos. Ajustes de precisión, sujetos a aprobación cuando corresponda:

1. **Registrar esta revisión** como evidencia de PR-01/PR-02 en `docs/development/HANDOFF.md` y enlazar `docs/validation/TECHNICAL_REVIEW.md`; mantener el estado de los BL como `Pendiente` hasta ejecutar y aprobar su trabajo.
2. **Dejar explícito en las referencias al smoke** que la RLS histórica cubre tablas propias `smoke_*` y no las tablas nativas Mastra/PgVector, y que el runtime usó conexión privilegiada. El informe del PoC ya lo aclara en parte; conviene que la revisión de producto no lo resuma de forma más amplia.
3. **Precisar el alcance de A01** en `IMPLEMENTATION_PLAN.md` §7/MVP_BACKLOG BL-A01: qué objetos nativos de Mastra (si alguno) se inicializan en A01 y cuáles quedan para A04/A05. Esto evita interpretar que VAL-02 debe validar PgVector antes de A04 o, al contrario, que puede obviarse al llegar A04.
4. **Mantener las rutas completas** (`experiments/cloudrun-smoke/backend/src/...`) en el inventario de reutilización y registrar que `@mastra/pg` pertenece al backend del smoke, no a la raíz del PoC.
5. **No adelantar** en `AGENTS.md` ni en el backlog decisiones pendientes (M1/M2, Cloud Tasks/Scheduler, proveedor de embeddings, contrato Zernio, umbrales): tratarlas como condiciones de puerta según este informe.

---

## 10. Recomendación de BL-A01 y decisión solicitada

### Recomendación

**BL-A01 — Fundamentos del producto y acceso multitenant** es el primer incremento adecuado, en un alcance acotado: crear la estructura de producto separada de `mastra-whatsapp-poc`, configurar el entorno de desarrollo/pruebas con PostgreSQL/TLS y secretos fuera del código, implementar identidad de negocio, pertenencia de usuarios, tres roles y resolución autorizada de tenant, admitir un asistente y una conexión por negocio, cargar dos negocios sintéticos y demostrar aislamiento, persistencia y build reproducible.

El inicio debe quedar condicionado a la aprobación de esta revisión y a la definición explícita del entorno/presupuesto de A01. Los spikes locales de VAL-04/VAL-07 y las pruebas de permisos pueden ejecutarse en paralelo cuando se autoricen, pero **no** deben convertir A01 en una implementación anticipada del motor, de la mensajería real o de la administración C.

### Decisión que debe tomar el responsable

Para autorizar la siguiente fase, el responsable debe decidir y registrar:

1. **Aprobar la dirección arquitectónica y esta revisión técnica**, sin ampliar el alcance del MVP ni aceptar como validados los puntos pendientes.
2. **Autorizar la creación del repositorio `gradia-chat` y el inicio de BL-A01** con el alcance acotado anterior, o rechazarlo/condicionarlo con observaciones.
3. **Definir el entorno de A01 y el techo de gasto autorizado** (local aislado y/o proyecto sintético de Supabase/Cloud Run), indicando si se permite crear recursos remotos y con qué límite. Sin esta definición, A01 solo puede avanzar en local y quedará `Pendiente de validación` para la parte desplegada.
4. **Autorizar o denegar** los spikes locales sin costo propuestos (T01/T02/T03/T04/T05/T06/T07 y T09 determinista) y decidir que cualquier servicio pago (Cloud Tasks/Scheduler, embeddings reales, Zernio, Evals con LLM, correo) requerirá una autorización específica posterior con costo estimado.
5. **Aprobar la matriz de roles y los criterios de aceptación de A01**, confirmando que el superadministrador no obtiene acceso automático a conversaciones privadas y que no se reutilizarán datos, credenciales ni presupuesto del laboratorio.

**Resultado esperado al aprobar:** un siguiente handoff con BL-A01 `En curso` o `Pendiente de validación`, el entorno autorizado registrado sin secretos y el primer entregable acotado verificable. **Si no se aprueba:** mantener el producto sin código, conservar esta revisión como evidencia y no crear recursos ni modificar el PoC.
