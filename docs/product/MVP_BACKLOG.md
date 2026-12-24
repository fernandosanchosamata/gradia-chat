# gradIA chat — Backlog de implementación del MVP

**Versión:** 1.0  
**Fecha:** 2026-12-17  
**Estado:** Propuesta de orden de implementación para revisión arquitectónica.  
**Referencias:** `PRODUCT_SCOPE.md`, `FUNCTIONAL_REQUIREMENTS.md` y `BUSINESS_FLOWS.md` (v1.0).

## 1. Objetivo

Organizar los requisitos funcionales aprobados en entregas incrementales, con dependencias explícitas y resultados verificables. El backlog sirve como entrada para el diseño de arquitectura y modelo de datos y, posteriormente, como guía de implementación para los agentes de programación.

**Conversation Engine First:** el primer objetivo es conseguir conversaciones comerciales de calidad con Mastra dentro de gradIA chat. No se construirá primero un CRM administrativo completo. La configuración inicial de negocios, asistentes, catálogo, conocimiento y conexiones puede realizarse mediante datos de inicialización controlados; sus formularios se incorporarán al cierre del MVP.

Senses Psicólogos será el primer caso de uso, no una dependencia del núcleo genérico. Se utilizarán datos sintéticos y canales autorizados de prueba hasta que se cumplan las condiciones para un piloto real.

## 2. Convenciones de trabajo

- `BL-A01`, `BL-B01` y `BL-C01` identifican entregables del backlog; no sustituyen los IDs `RF-*` de requisitos ni `BF-*` de flujos.
- **P0:** núcleo conversacional y fundamentos bloqueantes. **P1:** atención humana y seguridad operativa. **P2:** cierre funcional y administrativo. Las tres prioridades son necesarias para completar el MVP; no son una clasificación de importancia de las reglas de seguridad.
- Las dependencias indican entregables que deben estar disponibles para validar la historia, no necesariamente tareas que impidan comenzar trabajo preparatorio en paralelo.
- Los criterios de aceptación detallados de cada RF y las alternativas de cada BF siguen siendo obligatorios. Este documento agrupa, no reemplaza, esas especificaciones.
- Estado inicial de todos los entregables del producto: **Pendiente**. Los resultados del laboratorio y del smoke test son evidencia de viabilidad y reutilización, no evidencia de que el producto esté implementado.
- No se asignan fechas, horas, puntos de historia ni costos de implementación sin estimar a partir del diseño y del inventario real de código.

## 3. Roadmap y puertas de avance

| Etapa | Prioridad | Entrega | Condición de avance |
|---|---|---|---|
| A — Núcleo conversacional | P0 | Motor Mastra, configuración por tenant, catálogo, RAG, control comercial básico, WhatsApp textual y bandeja mínima. | Conversaciones de prueba coherentes, aisladas, persistentes y evaluadas; cero fallos bloqueantes conocidos del alcance A. |
| B — Atención humana | P1 | Derivaciones, tickets, control manual, reactivación, imágenes y escalamiento seguro. | Intervención humana y acciones durables verificadas, sin respuestas automáticas indebidas ni duplicados. |
| C — Cierre del MVP | P2 | Formularios administrativos, contactos, bandeja ampliada, conexión WhatsApp, ventana de atención y correo. | Aceptación funcional completa y verificación de seguridad, privacidad y operación antes de autorizar un piloto. |

### 3.1. Preparación previa al desarrollo (no constituye una cuarta etapa funcional)

Antes de crear el producto:

- Cerrar y documentar el smoke test (aunque esto ya quedo cerrado) y revisar `FINAL_REPORT.md` y `REUSABILITY_MATRIX.md` del laboratorio cuando estén disponibles.
- Consolidar los cinco documentos funcionales, incluido `NON_FUNCTIONAL_REQUIREMENTS.md`.
- Diseñar arquitectura y modelo de datos a partir de estos documentos; resolver las decisiones abiertas identificadas en la sección 9.
- Seleccionar el código y las pruebas reutilizables del laboratorio. Mantener `mastra-whatsapp-poc` independiente y crear `gradia-chat` después de aprobar el diseño.
- Confirmar los recursos, secretos, entornos y presupuesto autorizados para el producto. No reutilizar por defecto credenciales, datos o recursos del smoke test ni de clientes.

La preparación no requiere construir funcionalidades adicionales del PoC ni repetir todos sus experimentos.

## 4. Etapa A — Núcleo conversacional (P0)

### BL-A01 — Fundamentos del producto y acceso multitenant

**Depende de:** preparación previa aprobada.  
**Estado:** Aceptado (2026-12-17; revisión y aceptación del responsable; implementación local, pruebas sintéticas y staging remoto verificados; evidencia en `docs/development/HANDOFF.md`, `docs/operations/STAGING_A01.md` y `docs/validation/VAL-04_MEMORY_SPIKE.md`).
**Resultado:** una aplicación desplegable con persistencia externa, acceso autenticado y dos negocios sintéticos aislados.

- Preparar la estructura de producto y su entorno de desarrollo y pruebas; reutilizar la configuración de infraestructura validada cuando corresponda.
- Habilitar identidad de negocio, pertenencia de usuarios, tres roles, resolución autorizada de tenant y datos de inicialización.
- Admitir un asistente y una conexión por negocio; no implementar todavía formularios de alta ni roles personalizados.

**Aceptación:** dos usuarios de negocios distintos acceden únicamente a sus datos; credenciales inválidas, permisos insuficientes e identificadores manipulados se rechazan. El superadministrador no obtiene acceso automático a conversaciones privadas. La persistencia sobrevive a reinicios.  
**RF:** RF-TEN-01, RF-TEN-02, RF-TEN-03, RF-TEN-04, RF-TEN-05, RF-TEN-06.  
**BF:** BF-01, BF-02. **AI:** AI-03 (parcial; se completa con los demás módulos).

### BL-A02 — Configuración persistente del asistente

**Depende de:** BL-A01.  
**Estado:** Pendiente de validación (servicio persistente de seis secciones, validación estricta, constructor de instrucciones y políticas protegidas, activación global, migración aditiva y endpoints administrativos implementados y probados en local; backend actualizado y verificado en staging remoto con imagen `v2` y migración A02; falta revisión del responsable y validación de efectos con BL-A05/A06/A08; evidencia en `docs/development/HANDOFF.md` y `docs/operations/STAGING_A01.md`).
**Resultado:** configuración de asistente consumible por el motor, sin formulario administrativo todavía.

- Incorporar identidad, idioma, contexto del negocio, estilo, instrucciones libres, capacidades y políticas estructuradas.
- Mantener el System Prompt base, contratos, secretos y reglas protegidos. Implementar validaciones básicas; no detectar contradicciones mediante funcionalidades avanzadas.
- Preparar la activación/desactivación global del asistente. Las capacidades deshabilitadas y políticas no autorizadas no podrán habilitarse mediante instrucciones libres.

**Aceptación:** dos negocios con configuraciones diferentes producen el comportamiento esperado al integrarse al motor; los cambios válidos se reflejan en siguientes turnos; la desactivación bloquea respuestas y una instrucción libre no concede permisos prohibidos. Validar los efectos con BL-A05 y BL-A06.  
**RF:** RF-AST-01, RF-AST-02, RF-AST-03, RF-AST-04, RF-AST-05, RF-AST-06, RF-AST-07, RF-AST-08, RF-AST-09.  
**BF:** BF-03. **AI:** AI-03, AI-05.

### BL-A03 — Catálogo comercial básico y herramienta de consulta

**Depende de:** BL-A01.  
**Estado:** Pendiente de validación (migración M02, servicio de catálogo relacional con contrato público `searchCatalog`/`getOffer`, seed sintético de dos dominios y pruebas de aislamiento y precios implementados en local; backend actualizado y verificado en staging remoto con imagen `v3`, migración M02 y catálogo cargado; falta revisión del responsable y validación de efectos con BL-A05/A06; evidencia en `docs/development/HANDOFF.md` y `docs/operations/STAGING_A01.md`).
**Resultado:** catálogo relacional genérico, separado del almacenamiento interno mediante un contrato de consulta.

- Incorporar productos, servicios, nombre, descripción, precio, moneda, variantes, condiciones, estado y visibilidad.
- Cargar catálogos sintéticos; ofrecer al motor únicamente datos autorizados y elegibles del tenant.
- No construir JSONB para atributos personalizados, plantillas, formularios dinámicos, inventario ni pedidos.

**Aceptación:** las variantes conservan sus importes; las consultas devuelven precios oficiales; datos inactivos o internos no se ofrecen indebidamente; el catálogo de otro negocio no puede consultarse. Las condiciones descriptivas no conceden permisos.  
**RF:** RF-CAT-01, RF-CAT-02, RF-CAT-03, RF-CAT-04, RF-CAT-05, RF-CAT-06.  
**BF:** BF-04, BF-09. **AI:** AI-01, AI-03, AI-05.

### BL-A04 — Base de conocimiento y RAG

**Depende de:** BL-A01.  
**Estado:** Pendiente de validación (documentos textuales, fragmentación, índice nativo PgVector 1536, embeddings deterministas locales autorizados sin costo, trabajos `index_document`, revalidación por revisión/estado, aislamiento y pruebas de fallos implementados en local; backend actualizado y verificado en staging remoto con imagen `v4`, M03, provisión PgVector, seed e indexación; [D-05 verificada en evaluación local](../decisions/D-05-embeddings-openrouter-a09.md) con OpenRouter y 1536 dimensiones, calibración independiente y piloto pendientes; revisión del responsable pendiente; evidencia en `docs/development/HANDOFF.md`, `docs/operations/STAGING_A01.md` y `docs/decisions/D-05-embeddings-locales-a04.md`).
**Resultado:** conocimiento textual recuperable semánticamente, separado por negocio.

- Registrar documentos independientes con título, un solo contenido textual y estado. Las preguntas frecuentes pueden incluirse en el mismo texto.
- Preparar embeddings, fragmentación e indexación en pgvector; mantener próximas las preguntas y respuestas relacionadas.
- Implementar recuperación autorizada, actualización/desactivación y tratamiento de fallos de indexación. No construir todavía el formulario de administración ni importación de archivos.

**Aceptación:** preguntas con redacción distinta recuperan información relevante; un documento desactivado o reemplazado no aporta contenido obsoleto; no existen fugas entre tenants. Ante falta de evidencia el asistente reconoce el límite. El conocimiento no sustituye precios ni políticas protegidas.  
**RF:** RF-KNO-01, RF-KNO-02, RF-KNO-03, RF-KNO-04, RF-KNO-05, RF-KNO-06, RF-KNO-07.  
**BF:** BF-05, BF-10. **AI:** AI-01, AI-03, AI-06.

### BL-A05 — Conversation Engine con Mastra

**Depende de:** BL-A01, BL-A02, BL-A03, BL-A04 (integración final; se puede comenzar con datos sintéticos antes de completar los conectores).  
**Estado:** Pendiente de validación (motor con Mastra Agent/Structured Output/Memory/PostgresStore, M2, Working Memory, conversaciones/mensajes/turnos M04, integración con configuración/catálogo/conocimiento, guardas y pruebas deterministas implementados en local con modelos sustitutos sin costo; staging actualizado a `backend:v7` con la sesión correctiva 2026-12-18: `readOnly:true` en Mastra Memory, recuperación de los 50 mensajes efectivos más recientes, revalidación de turno/fence/lease antes de escribir Working Memory y corrección de precios (moneda pospuesta y `S/.`), con migraciones M04 y la migración 07 de A06 aplicada y PostgresStore nativo; LLM real, Evals, revisión del responsable y cierre de fencing completo en A08 pendientes; evidencia en `docs/development/HANDOFF.md` y `docs/operations/STAGING_A01.md`).
**Resultado:** un motor que responde a mensajes normalizados sin depender de WhatsApp ni del CRM visual.

- Adaptar los agentes, Structured Output, historial, Working Memory y Request Context validados en el laboratorio.
- Integrar configuración y fuentes autorizadas. Separar la interpretación efímera del turno, la memoria persistente y el estado comercial.
- Mantener continuidad, referencias, múltiples intenciones, correcciones y ambigüedades; aplicar estilo y guardas de salida antes de entregar texto al canal.
- Manejar fallos del LLM, estructuras inválidas y herramientas sin afirmar efectos inexistentes.

**Aceptación:** las conversaciones multitur­no recuperan memoria tras reinicio; una corrección reemplaza el valor previo; «el segundo» se resuelve cuando existe contexto; una ambigüedad sin evidencia se aclara. No se arrastran intenciones, inventan precios ni exponen datos internos. Los casos integrados de negocio se completan con BL-A06.  
**RF:** RF-ENG-01, RF-ENG-02, RF-ENG-03, RF-ENG-04, RF-ENG-05, RF-ENG-06, RF-ENG-07, RF-ENG-08, RF-ENG-09, RF-ENG-10, RF-ENG-11.  
**BF:** BF-07, BF-08, BF-09, BF-10, BF-12. **AI:** AI-01, AI-02, AI-03, AI-05, AI-06.

### BL-A06 — Control Plane comercial básico y durable

**Depende de:** BL-A01, BL-A02, BL-A03, BL-A05.  
**Estado:** Pendiente de validación (migración `20261217000007_m04_commercial_control.sql` con `app.commercial_state` y `app.commercial_actions`, servicio de dominio con autoridad determinista separada del LLM, transacción acción+estado, idempotencia por `effect_key`, revalidación de turno/fence/lease/modo/epochs/configuración, tools Mastra finas `setCommercialSelection`/`recordPreference` con contexto autorizado, integración en el motor y guardas de confirmación implementados y probados en local con modelos deterministas; sesión correctiva 2026-12-18: revalidación compartida antes de escribir Working Memory, `recentOfferRefs` solo con ofertas efectivamente comunicadas y guarda de precios con correspondencia oferta–importe–moneda; migración 07 aplicada en local y en staging, imagen `backend:v7` desplegada y verificada en staging con RLS/grants, health y regresión API; faltan revisión del responsable, LLM real y Evals; no incluye tickets, derivación ni otros efectos B/C; evidencia en `docs/development/HANDOFF.md` y `docs/operations/STAGING_A01.md`).
**Resultado:** control de selecciones, preferencias, recomendaciones y acciones autorizadas independiente de la decisión del LLM.

- Adaptar el Control Plane y los contratos de tools/workflows del laboratorio. Sustituir los estados experimentales en memoria por persistencia real para las acciones que se incorporen.
- Validar elegibilidad, precios y políticas estructuradas; diferenciar intención, acción solicitada y efecto confirmado.
- Evaluar decisiones de derivación con datos sintéticos, sin afirmar que existe un ticket cuando aún no está implementado. Los tickets y escalamiento efectivo se completan en B.

**Aceptación:** una selección nueva sustituye a la anterior de manera coherente; una acción prohibida se bloquea aunque el modelo la pida; los efectos disponibles son durables y no se duplican por reintentos. El motor no confirma pagos, compras, citas o notificaciones inexistentes.  
**RF:** RF-COM-01, RF-COM-02, RF-COM-03, RF-COM-04.  
**BF:** BF-09, BF-10, BF-11, BF-12. **AI:** AI-02, AI-05.

### BL-A07 — Registro conversacional y bandeja mínima

**Depende de:** BL-A01, BL-A05, BL-A06.  
**Estado:** Pendiente de validación (API `GET /api/conversations` y `GET /api/conversations/:id/messages` con DTO público, paginación por cursor y secuencia, autorización `conversations.read` y aislamiento por tenant; bandeja mínima en `apps/frontend/src/features/inbox` con selección persistente en la URL, estados de entrega diferenciados y paginación básica; pruebas unitarias, de contrato e integración con persistencia tras reinicio; commits publicados `49e783b` backend y `5631e40` frontend, backend desplegado y API verificada en staging `v8`; frontend publicado en Cloudflare Pages, acceso y carga de bandeja verificados en Chrome el 2026-12-19; faltan revisión del responsable y E2E de detalle, paginación y estados de entrega; la integración con mensajería real se cierra en BL-A08; evidencia en `docs/development/HANDOFF.md` y `docs/operations/STAGING_A01.md`).
**Resultado:** una bandeja básica que permita observar conversaciones de prueba.

- Identificar el interlocutor y la conversación del negocio; mantener historial de mensajes entrantes y salientes y su origen.
- Implementar listado y consulta de historial para usuarios autorizados. No construir todavía búsqueda, filtros, no leídos ni administración de contactos.
- Diferenciar respuestas generadas de envíos confirmados al conectar BL-A08. No mostrar razonamiento o trazas como mensajes de clientes.

**Aceptación:** un operador puede seleccionar una conversación y revisar sus mensajes en orden; los mensajes de otro negocio quedan inaccesibles; el historial persiste al reiniciar. Se observa la conversación real de prueba una vez integrada la mensajería.  
**RF:** RF-CON-01, RF-CON-02, RF-CON-03.  
**BF:** BF-07, BF-21. **AI:** AI-01, AI-03, AI-04.

### BL-A08 — WhatsApp textual mediante Zernio

**Depende de:** BL-A01, BL-A05, BL-A06, BL-A07.  
**Estado:** En curso. [D-03](../decisions/D-03-ejecucion-durable.md) desplegada en staging con Cloud Tasks, Scheduler, OIDC y migración 09. [Prueba acotada y revisión de cierre](../operations/STAGING_A08.md) en v10–v12. Se recuperó el turno tras finalizar el ejecutor y se procesaron sin duplicados tres entradas adicionales. Se corrigieron paginación y deduplicación por mensaje. [Validación local](../validation/BL-A08_LOCAL.md) y [aislamiento provisional](../decisions/BL-A08-aislamiento-nativo.md). Faltan validación definitiva de aislamiento y fencing remotos, carga, presupuesto y E2E WhatsApp real aplazado.
**Resultado:** recorrido completo WhatsApp → motor → WhatsApp, observable desde el CRM mínimo.

- Configurar una conexión de prueba autorizada por negocio, mediante mecanismos controlados, no desde el panel.
- Autenticar y normalizar eventos; deduplicar de forma durable, respetar el orden por conversación y controlar concurrencia y reintentos.
- Aplicar activación del asistente y autorización de envío; limitar pruebas a condiciones válidas de WhatsApp. Si no se puede establecer que un envío está permitido, no enviarlo.
- Registrar el resultado de envío automático, distinguiendo aceptación del proveedor, fallo e incertidumbre. No repetir ciegamente envíos cuyo resultado sea incierto.

**Aceptación:** mensajes de WhatsApp de texto (no SMS) llegan al agente correcto y su respuesta aparece en la conversación; un webhook repetido no genera un envío extra; mensajes concurrentes no corrompen la memoria; un fallo se registra sin simular entrega. La parte manual de RF-WA-06 se completa en B.  
**Condiciones de cierre A08 (fencing/lease, referencias comunicadas y aislamiento nativo):** además de la integración con Zernio, antes de cerrar A08 debe demostrarse con dos instancias/pools y reclamación de lease que un worker vencido no puede sobrescribir Working Memory, insertar respuesta ni finalizar/despachar un turno tras ser reemplazado; debe cerrarse la carrera entre la revalidación y la escritura nativa de Mastra (fence/CAS compatible, cancelación efectiva o reconciliación validada) y definirse el comportamiento de lease renovado/recuperado. `recentOfferRefs` y cualquier referencia a opciones comunicadas solo deben reflejar ofertas de mensajes outbound con `delivery_status = 'accepted'`; mensajes `pending`, `failed`, `cancelled` o `uncertain` no deben actualizarlas y una aceptación tardía o fuera de orden debe reconciliarse. Para `app_vectors`/`app_mastra` debe definirse y verificarse un mecanismo soportado de aislamiento por tenant o una compensación equivalente aprobada, sin confiar solo en filtros de aplicación. **Pruebas necesarias:** dos workers/pools concurrentes con lease expirada y turno reclamado por un worker nuevo (el viejo intenta WM, respuesta y finalización sin efecto ni duplicado), reintento/recuperación sin deadlocks, turno pendiente que no actualiza referencias y envío aceptado que sí las actualiza, fallo/cancelación/incertidumbre sin actualización, aceptación tardía reconciliada, «el segundo» tras envío fallido que no resuelve a una oferta no comunicada, replay sin duplicados, lectura/escritura cruzada entre tenants en tablas nativas y roles sin acceso directo, y equivalentes desplegados.

**RF:** RF-CON-04, RF-WA-01, RF-WA-02, RF-WA-03, RF-WA-04, RF-WA-05, RF-WA-06 (automático).  
**BF:** BF-06, BF-07, BF-11, BF-12. **AI:** AI-01, AI-04.

### BL-A09 — Calidad conversacional y diagnóstico inicial (transversal)

**2026-12-23 · Diagnóstico focalizado de `L03` R2 y `L04` · Sin soluciones implementadas.** [Informe](../validation/BL-A09_DIAGNOSTICO_COMPONENTES_L03_L04.md). Confirmado: contradicción instrucciones/composer sobre comunicación de acciones (`L03-10`/`L04-5`); búsqueda de catálogo por subcadena literal falla en plural (`paquetes` vs `paquete`) y fallback de tokens exige unicidad; `comparisonQueries` no reconoce «diferencia hay entre» y `catalogQuery:""` cae en primeros 5; `knowledgeQueries` no divide comparaciones con nombres parciales; en `L03-12` el chunk relevante (`Modalidades de atención` §5) existe pero no entra en top 3 (scores no registrados); en `L04` T1/T4/T10 llevan plantilla determinista de precio, mientras claridad fallida (`L04-5`) y estilo/continuidad/pertinencia son `prose` del LLM. Pruebas locales deterministas, sin pagos; informe y handoff/backlog sin commit. Sin Fase 2.

**2026-12-23 · `L03` R2 análisis por componentes y ejecución `GOLDEN-09-F1-L04` · Lotes consumidos.** [Informe L03 R2 §7](../validation/BL-A09_FASE_1_F1_L03_R2.md) y [informe L04](../validation/BL-A09_FASE_1_F1_L04.md). Hallazgos L03 registrados como evidencia + hipótesis (sin correcciones): `L03-2` `human_request` pese a recuperar consulta regular; `L03-5` `catalog: "paquetes de terapia"` con 0 ofertas frente a `L03-7` singular; `L03-6` `catalog` vacío + conocimiento comparativo; `L03-12` interpretación adecuada con docs poco relevantes. L04 (`GOLDEN-09-F1-L04`, solo `L04`, cap USD 0,05, `a09.v19`): 10/10 turnos, 0 fallos, `check09` 10/10 sin hallazgos; juez naturalidad 3, claridad 3, continuidad 4, pertinencia 4, estilo 3; `passed: false` por claridad. 38 llamadas/reservas, USD 0,007026575; acumulado A09 USD 0,417994320. Lotes F1-L03/F1-L04 consumidos; sin Fase 2. Evidencia y configuración local sin commit.

**2026-12-23 · Ejecución pagada `GOLDEN-09-F1-L03` (solo `L03`) · Completada 14/14 · No aprobada por calidad (`passed: false`).** [Informe](../validation/BL-A09_FASE_1_F1_L03_R2.md) y [ledger](../validation/BL-A09_FASE_1_F1_L03_R2_LEDGER.jsonl). Sobre `4fc7fef` (A/B/C publicados: semántica 4096, comercial 1500, juez 4096; truncación recuperable; log de `reasoningTokens`), `L03` completó 14/14 turnos con 0 fallos; juez válido: naturalidad 2, claridad 4, continuidad 5, pertinencia 3, estilo 3; `passed: false`. `check09` 13/14 sin hallazgos; turno 12 `content`. 0 rechazos, 0 reformulaciones, 0 fallbacks; 2 shadow sin discrepancias; `selection` turno 10, `preference` 11 y 13. 43 llamadas/reservas, USD 0,010307800; acumulado A09 USD 0,410967745. Lote consumido, no reintentado; `L04` no ejecutado; sin Fase 2. Evidencia y handoff/backlog sin commit.

**2026-12-23 · Implementación mínima del truncamiento y lote `GOLDEN-09-F1-L03` · Publicada en `4fc7fef`.** [Propuesta actualizada](../validation/BL-A09_FASE_1_F1_PROPUESTA_TRUNCAMIENTO.md). `a09-naturalidad-provider.ts`: `MAX_TOKENS = {semantic:4096, commercial:1500, judge:4096}` por etapa y registro opcional de `reasoningTokens`; `engine.ts`: `STRUCTURED_OUTPUT_TRUNCATED`/`length` → `semantic_unavailable` retryable, `semantic_invalid` no retryable solo para JSON/esquema inválido. Sin retry nuevo ni refactor; sin proveedor OpenRouter real en producción en el repo (modelos inyectados; staging determinista). Hallazgos `L03-2`, `L03-6`, `L03-10` pendientes de evaluación sin corregir; `PEN`/`S/` retirado como hallazgo. `npm test` 213/213; `npm run test:integration` 166 aprobadas y 1 omitida; typecheck correcto. Lote `GOLDEN-09-F1-L03` (solo `L03`, cap USD 0,05, `a09.v19`) preparado; pendiente ejecución pagada autorizada. No ejecutar `L04` ni Fase 2.

**2026-12-23 · Validación pagada reducida F1 (`L03`) · Abortada por fallo técnico · Pendiente de validación.** [Informe F1](../validation/BL-A09_FASE_1_F1_L03.md) y [ledger](../validation/BL-A09_FASE_1_F1_L03_LEDGER.jsonl). Lote `GOLDEN-09-F1` con `a09.v19` ejecutado una sola vez; `EXIT 1` por `technical_failure` en `L03-14` (`semantic_invalid`, salida truncada `length`, 1500 tokens). 14/24 turnos intentados (`L03` 13 respuestas + 1 fallo; `L04` 0/10); 41 llamadas/reservas, USD 0,009085905 (juez USD 0). `check09` 13/13 sin hallazgos; 0 rechazos de guarda, 0 reformulaciones, 0 fallbacks; 3 shadow sin discrepancias; juez no ejecutado. Lote consumido y bloqueado, no reintentado; sin correcciones ni Fase 2. **Hallazgos de calidad pendientes de evaluación (sin corregir):** `L03-2`, `L03-6`, `L03-10`; formato `PEN`/`S/` no es hallazgo (ambos válidos para el MVP). **Propuesta mínima de truncamiento:** [propuesta](../validation/BL-A09_FASE_1_F1_PROPUESTA_TRUNCAMIENTO.md) (semántica a 4096 y truncación recuperable). Evidencia y documentación versionadas/publicadas en `origin/main`.

**2026-12-23 · Fase 1 del refactor del motor · Revisión técnica local sin commit · Pendiente de validación.** [Informe de Fase 1 §7](../validation/BL-A09_FASE_1_REFACTOR_MOTOR.md) y [D-06 addendum](../decisions/D-06-bloques-comerciales-y-recuperacion-fase-1.md). Sobre `f8f48f4`: la invariante monetaria se aplica directamente a bloques `prose` antes de componer (se rechaza cualquier literal monetario en prosa, incluso el mismo importe); los fallbacks de servidor ignoran cobertura de precio/duración, usan fallback genérico si el específico falla y, sin acciones y con error recuperable agotado, responden límite seguro localizado reutilizando `composeActionFallback`. Las violaciones de seguridad no recuperables sin acciones siguen fallando cerradas. `npm test` 212 aprobadas en 23 archivos; `npm run test:integration` 165 aprobadas y 1 omitida; typecheck correcto; métricas locales reproducibles. Sin pagos, staging, despliegue ni Fase 2; cambios de revisión sin commit.

**2026-12-22 · Fase 1 del refactor del motor · Pendiente de validación.** [Informe de Fase 1](../validation/BL-A09_FASE_1_REFACTOR_MOTOR.md) y [decisión D-06](../decisions/D-06-bloques-comerciales-y-recuperacion-fase-1.md). Implementados en local contrato `prose`/`quote` con schema estricto y validador determinista, Response Composer localizado BCP-47/`Intl.NumberFormat` (`a09.locale.v1`), invariante bloqueante de literales monetarios, guarda heredada de atribución de precios en shadow para rutas migradas, reformulación única durable (`app.turns.response_reformulation_used`, migración local aplicada), fallback seguro desde estado/acciones aplicadas, reconciliación idempotente de Working Memory y métricas de agente/modelo/tokens/latencia. Prompt `a09.v19`; sin cambios de datasets/criterios; sin Fase 2, staging, despliegue ni pagos. `npm test` 211 aprobadas en 23 archivos; `npm run test:integration` 163 aprobadas y 1 omitida; typecheck y build correctos. Riesgo residual documentado: precios en palabras, misma atribución de importe en prosa y contradicciones cualitativas; plantillas deterministas de familia/mínimo/descuento quedan como deuda de Fases 2/3. Siguiente: revisión y autorización de validación pagada nueva con `a09.v19`, luego coordinación de staging.

**2026-12-22 · En curso · Revisión del juez y validaciones R3/R4/R5; hallazgos de R5 corregidos en local.** [R5](../validation/BL-A09_GOLDEN_09_R5.md), [revisión y resultados R3/R4](../validation/BL-A09_GOLDEN_09_R3_R4.md), [conversaciones R4](../validation/BL-A09_GOLDEN_09_R4_CONVERSACIONES.md) y [seguimiento vigente](../validation/BL-A09_GOLDEN_09_SEGUIMIENTO.md). Los `invalid_judge` de R2 se debieron al corte de 1500 tokens; se amplió el juez a 4096 y en R4 los seis dictámenes fueron válidos. R3 abortó en L01P-3; R4 terminó sin aprobación con perfil B aprobado; R5 se abortó en L04-5 tras aplicar selección por un falso positivo de disponibilidad, con L01P y L02 completos y L03 bloqueado en turno 1. R3, R4 y R5 quedaron consumidos. Hallazgos de R5 corregidos en local con regresiones deterministas. `npm test` 198 aprobadas en 22 archivos; `npm run test:integration` 158 aprobadas y 1 omitida; typecheck y build correctos. Acumulado A09 USD 0,391574040 de tope USD 3 y embeddings USD 0,005605420 de USD 0,10. Pendiente nueva pasada pagada autorizada; Golden 08 R4 sigue sin iniciar. Puerta A abierta.

**2026-12-22 · En curso.** [Golden 09 parcial](../validation/BL-A09_GOLDEN_09_RESULTADO.md). 29/80 turnos intentados, 28 respuestas, dos dictámenes válidos. L03 bloqueado por precio, L04 con cambio de selección fallido y parada por juez incompleto. Pendientes L05–L08, perfiles B y C, revisión y regresión R4. Acumulado USD 0,269508895. Puerta A abierta.

**[Criterios de evaluación](../validation/BL-A09_CRITERIOS_EVALUACION.md) · 2026-12-21.** Umbrales aprobados por negocio. GC27-4 y L02-7 verificados con cotización sintética y modelos locales. [Golden 08 ejecutada y no aprobada](../validation/BL-A09_GOLDEN_08.md). 16/147 turnos procesados. GC06 omitió las ocho sesiones, GC27 bloqueó la objeción y GC45 detuvo el lote por selección y preferencia ausentes. Sin juez ni perfil B. Acumulado A09 USD 0,226959285. [GC06, GC27 y GC45 corregidos en local](../validation/BL-A09_POST_GOLDEN_08.md) con a09.v17. [Golden 08 R2](../validation/BL-A09_GOLDEN_08_R2.md) ejecutada en español y no aprobada. GC06 pasó 3/3. Parada en GC27-4 por cotizar consulta en lugar de terapia tras ofrecer una alternativa. 13/147 turnos, acumulado actualizado USD 0,235318950. [GC27 paso 1 documentado](../validation/BL-A09_GC27_CONTEXTO.md). [Paso 2 reproducido en 12 escenarios](../validation/BL-A09_GC27_REPRODUCCION.md). [GC27 pasos 3, 4 y 5 implementados en local](../validation/BL-A09_GC27_CORRECCIONES.md). Objeciones, alias públicos y verificación de la oferta antes de cotizar con a09.v18. [Golden 08 R3](../validation/BL-A09_GOLDEN_08_R3.md) no aprobada. 22/147 turnos. GC06 y GC27 pasaron los controles comerciales en tres repeticiones. El responsable validó cualitativamente GC27 y el texto de GC45-1. Parada histórica por bloqueo de precio tras dos acciones aplicadas. [Ajuste local y revisión humana](../validation/BL-A09_GOLDEN_08_R3.md#revisión-del-responsable-posterior-a-r3--2026-12-21). Acumulado USD 0,251075280. [Traspaso de Golden 08 R4](../development/BL-A09_GOLDEN_08_R4_TRASPASO.md). Pendiente verificar reintentos tras fallo y preparar R4 en español. Se alcanzaron 22/147 posiciones distintas en la serie. R4 todavía sin autorización de gasto.

**Retoma y preparación R4 (2026-12-21).** Verificado `main` en `f28eff6`, GC27 `c7f51a6`, GC45 `567eac6`, prompt `a09.v18`. [Acciones comerciales y estrategia de cobertura](../development/BL-A09_GOLDEN_08_R4_ESTRATEGIA.md): idempotencia por turno verificada con selección+preferencia; riesgos de fallo terminal/WM/contexto documentados; propuesta separada de aceptación bloqueante y diagnóstico por lote, sin cambiar reglas aprobadas. R4 preparada localmente en `0b0a580` (proveedor, selector, controles offline; 147 turnos). Presupuesto real verificado: acumulado A09 USD 0,251075280, embeddings USD 0,002286060; tope global actualizado por el responsable a **USD 3**, saldo efectivo USD 2,748924720 y sublímite de embeddings USD 0,097713940. `npm test` 166 aprobadas, `npm run test:integration` 144 aprobadas y 1 omitida, tipos y build correctos. R4 preparada y pendiente de confirmación explícita para ejecutar; Golden 09 no iniciado.

**Estado:** En curso (2026-12-21). [Golden 01/02/extra/03](../validation/BL-A09_LOCAL.md) con LLM real y embeddings deterministas. Golden 01: 40 turnos intentados, 34 respuestas, 6 fallos y 11 omitidos. Golden 02 (rondas 1–5): 79 intentados, 76 respuestas, 3 fallos y 6 omitidos, con correcciones de selección, tools, guardas e instrucciones. Extra R6: 8 intentados, 7 respuestas, 1 fallo de guarda y 2 omitidos. Verificación Golden 03 R7 (17/17) y extra R8 (10/10) sin fallos ni selecciones indebidas; USD 0,08229158 acumulados de tope USD 2. Corregidos GC27-3 y GC12-3 con regresión determinista. Instrucciones v7. [D-05 real local](../validation/D-05_LOCAL.md) con generador determinista, USD 0,08230688 acumulados. [Golden 04](../validation/BL-A09_GOLDEN_04.md) combinó v7, LLM y RAG reales en local. 43 respuestas en 11 diálogos, 9 sin alertas, USD 0,109957245 acumulados. [Golden 05](../validation/BL-A09_GOLDEN_05.md) con v8, 39 respuestas, un fallo y tres omisiones. GC12 persistió la restricción. [Verificación R15](../validation/BL-A09_GOLDEN_05_CHECK.md) con GC06 y GC07 correctos, GC45 falló la selección inicial. [GC45 R16](../validation/BL-A09_GOLDEN_05_GC45.md) confirmó la corrección con LLM real en 4/4 turnos, sin mutaciones al recuperar la elección. USD 0,145789795 acumulados. [Horizonte 13](../validation/BL-A09_HORIZONTE_13.md) completó inventario, 13 documentos sintéticos, 31 consultas y catálogo adaptado a los 19 servicios activos de `senses_bot_db` (9 ítems/19 ofertas con 16 variantes en 6 ítems); el lote D-05 local indexó 132 fragmentos y consultó 31 casos (Top-1 24/26; 3/5 negativas con falso positivo a 0,45) por USD 0,000378240, que elevan el total a USD 0,146168035 y los embeddings a USD 0,000432500 de tope USD 0,10. El arnés A09 quedó adaptado a H13 (19 ofertas + 13 documentos) y los guiones GC45/L01 usan nombres públicos de oferta; la precedencia de fuentes quedó resuelta en `a09.v11` (catálogo autoritativo para servicios, precios, categorías, sesiones e inclusiones; documentos como información general, sin ofrecer servicios ausentes del catálogo) y el fixture declara las sesiones reales; los 13 documentos conservan conflictos documentados (categorías Esencial/Intermedia/Preferente, 3 sesiones en paquetes, servicios no presentes, informe del paquete psicopedagógico) cubiertos por la regla. Calidad, juez LLM y Golden 06 pendientes. [AI-01 a AI-06 y revisión humana parcial](../validation/BL-A09_AI_01_06.md). Naturalidad 3,43 y estilo 3,14 con v8, bajo el criterio original 4/5. [Naturalidad y estilo con LLM real](../validation/BL-A09_NATURALIDAD.md): instrucción a09.v10 y dos lotes nuevos `NATURALIDAD-01` (abortado por error del helper, USD 0,000568920) y `NATURALIDAD-02` (11 diálogos, 96 llamadas, USD 0,024477605; 9 dictámenes: naturalidad 3,22 y estilo 3,33; 3 alertas de control: GC22-1 aclaración por referencia sin ID, GC22-2 y L02-1 precios correctos rechazados por la guarda tras punto y coma). El responsable revisó los diálogos y aceptó valores >3 para naturalidad y estilo en esta fase; la mejora de estilo queda para una fase posterior. Acumulado A09 USD 0,171214560 de 2 y embeddings USD 0,000442460 de 0,10. Puerta A abierta.

**[Golden 06](../validation/BL-A09_GOLDEN_06.md) (2026-12-20).** Tras las [regresiones de control](../validation/BL-A09_LOCAL.md#regresiones-gc22-y-l02--2026-12-20) se versionó el trabajo local y se evaluó Horizonte 13 con LLM y embeddings reales. Pasaron 81 pruebas unitarias y de contrato, 96 de integración y seguridad y typecheck. Se omitió D05-paid. Golden 06 falló con 8 alertas en 5 de 15 diálogos. GC22 y los cuatro casos específicos de H13 pasaron. Los cinco escenarios con alertas tienen [correcciones y regresiones locales](../validation/BL-A09_LOCAL.md#correcciones-deterministas-tras-golden-06--2026-12-20) con a09.v12. Pasaron 83 unitarias y de contrato y 100 de integración y seguridad al repetir la suite por una incidencia intermitente en A04. D05-paid omitida. Acumulado A09 USD 0,200577980 de 2 y embeddings USD 0,000814580 de 0,10. BL-A09 en curso y Puerta A abierta.

**[Golden 07](../validation/BL-A09_GOLDEN_07.md) (2026-12-20).** BL-A09 en curso. Correcciones previas publicadas en `origin/main` hasta `99b31dc`. La pasada selectiva con H13 y a09.v12 dejó GC45 y GC27 sin alertas. Falló la aserción por GC06-1, L01-1 y L02-7. Se guardaron 24 respuestas, con un bloqueo y dos turnos omitidos. Acumulado A09 USD 0,219806780, incluidos USD 0,001183860 de embeddings. Puerta A abierta.

**[Correcciones locales tras Golden 07](../validation/BL-A09_LOCAL.md#correcciones-locales-de-golden-07--2026-12-20).** GC06-1, L01-1 y L02-7 cubiertos por regresiones deterministas. Se informa el precio mínimo vigente del servicio ante solicitudes explícitas de rebaja sin identificar la categoría ni registrar una selección. Pasaron 83 pruebas unitarias y de contrato y 104 de integración y seguridad. Una omitida de pago. Pendiente validación real. BL-A09 en curso.

**Revisión de visibilidad (2026-12-20).** Sigue en curso. El responsable confirmó que las categorías de Senses son internas. La configuración y las expectativas de Horizonte 13 las exponen. [Diagnóstico local](../development/HANDOFF.md#revisión-de-visibilidad-y-políticas--2026-12-20). Pendiente validar RF-CAT-05, RF-ENG-09, BF-09, RNF-QUA-06 y RNF-MNT-03 con dos negocios y revisar la política de mínimo ante rebajas antes de Golden 08.

**Segunda evaluación independiente (2026-12-20).** BL-A09 en curso. [Análisis y propuestas P1–P5](../development/BL-A09_CONFIGURATION_FIRST.md), [guía de revisión independiente](../validation/BL-A09_REVISION_MULTITENANT.md) y [dictamen independiente](../validation/BL-A09_DICTAMEN_INDEPENDIENTE.md). El dictamen confirma bloqueantes de visibilidad/categorías, autoridad del contexto, táctica implícita de mínimo y guarda con moneda hardcodeada; P1–P5 quedan pendientes de decisión del responsable. Se verificaron 28 pruebas unitarias, transporte con modelo simulado y guarda aislada; sin implementación, Evals pagadas ni Golden 08 autorizados. Sin aprobación de cambios de diseño ni ejecución de Golden 08.

**[Fase 1 local](../validation/BL-A09_FASE_1_LOCAL.md) (2026-12-21).** Autorizada por el responsable y ejecutada solo en local. Se retiró de publicación la táctica implícita de mínimo; `a09.v13` limpia la base protegida de ejemplos de Senses; contexto por roles con datos de menor autoridad, inbound único, alias locales sin IDs persistentes y sin inyección de WM nativa; proyección pública conservadora de variante interna, términos protegidos por tenant y guarda común; guarda de monedas y promesas con cobertura parcial; evidencia mínima de dos perfiles y experimento de composición mínima sin integrarlo a producción. Pasaron `npm test` (17 archivos, 89 pruebas), `npm run test:integration` (9 archivos aprobados y 1 omitido; 105 aprobadas y 1 omitida), `typecheck` y `build`; sin Evals pagadas, staging, commit ni despliegue. BL-A09 continúa en curso; P5 completa, D-P2/D-P3/D-P4/D-P5 finales y Golden 08 siguen pendientes.

**Revisión posterior de Codex · 2026-12-21 · BL-A09 en curso.** [Evidencia §4](../validation/BL-A09_FASE_1_LOCAL.md). WP3 sigue abierto por seis casos aceptados indebidamente en la guarda aislada. Se reprodujeron 89/89 unitarias y 10/10 por columna con textos preescritos. Priorizar regresiones y corrección de WP3 antes de P5 y Golden 08. Solo documentación, sin commit ni Evals pagadas.

**BL-A09 · Acuerdos posteriores del 2026-12-21.** [D-P2 a D-P5 definidos](../development/BL-A09_DECISIONES_PRODUCTO.md). D-P4-1 conserva A y prioriza reforzar la guarda con señales del turno sin llamadas adicionales. Segundo LLM selectivo diferido. Continúan abiertos WP3, implementación y validación de políticas y guardas, matriz P5 y Golden 08.

**BL-A09 · Fase 1 correctiva · 2026-12-21.** [WP3 y opción A reforzada](../validation/BL-A09_FASE_1_LOCAL.md) implementados localmente, pendientes de validación. Seis regresiones corregidas, controles adicionales de precio y duración. Pasaron 119 unitarias, 105 de integración con una omitida, tipos y build. BL-A09 sigue en curso. Fase 2, P5 y Golden 08 pendientes.

**BL-A09 · [Fase 2A local](../validation/BL-A09_FASE_2A_LOCAL.md) · Pendiente de validación · 2026-12-21.** Migración de is_default autorizada y aplicada localmente. Preferencia, aclaración pública y rechazo de cotización obsoleta verificados. 119 unitarias y 108 de integración aprobadas, una omitida. Tipos y build correctos. BL-A09 sigue en curso.

**BL-A09 · [Fase 2B](../validation/BL-A09_FASE_2B_LOCAL.md) · Pendiente de validación · 2026-12-21.** Política de rebaja por asistente y mínimo por ítem publicados. Migración solo local. Pasaron 131 unitarias y 115 de integración, una omitida, tipos y build. Siguen pendientes P5 y Golden 08.

**BL-A09 · [Fase 2C y matriz P5](../validation/BL-A09_FASE_2C_LOCAL.md) · Pendiente de validación · 2026-12-21.** T01–T17 con evidencia determinista. Se corrigieron filtrado de contexto, precios de listas y despacho de candidatos de otra versión. Migración T15 solo local. 144 unitarias y 120 de integración aprobadas, D05-paid omitida, tipos y build correctos. BL-A09 sigue en curso, pendientes revisión y Golden 08.

**Depende de:** BL-A01 para comenzar; BL-A02 a BL-A08 para el cierre.  
**Resultado:** evidencia de que la conversación funciona con calidad suficiente para avanzar, no solo que responde.

- Reutilizar pruebas deterministas, casos Golden pertinentes y mecanismos de evaluación del laboratorio. Adaptarlos al alcance actual, excluyendo acciones futuras de pagos y comprobación automática.
- Ejecutar primero pruebas locales y del motor, luego recorridos integrados con WhatsApp de prueba. Utilizar GPT-6 Luna como baseline y Claude Haiku 5.5 como juez selectivo, sujetos a confirmar disponibilidad y configuración.
- Registrar errores de backend, modelo, herramientas, persistencia y canal desde el inicio; correlacionar turnos y fallos sin registrar secretos ni datos sensibles innecesarios.
- Evaluar naturalidad, claridad, continuidad, respuestas a múltiples preguntas, correcciones y reconocimiento de información desconocida. Mantener verificaciones deterministas para importes, autorizaciones, fugas, estados y duplicados.

**Aceptación:** AI-01 a AI-06 pasan en el alcance A; los resultados de calidad, fallos y regresiones quedan documentados. No existen fallos bloqueantes conocidos. Los umbrales, repeticiones y presupuesto se concretan en los requisitos no funcionales y el plan de evaluación. No se requiere un dashboard de métricas ni un juez por mensaje de producción.  
**RF:** RF-ENG-12 (A), RF-OPS-01, RF-OPS-02.  
**BF:** BF-22, BF-23. **AI:** AI-01 a AI-06.

### Puerta A — Validación del núcleo conversacional

- [ ] Conversaciones naturales, contextualizadas y fundamentadas con catálogo y RAG.
- [ ] Working Memory e historial sobreviven a reinicios y conservan correcciones.
- [ ] Autorización y aislamiento entre dos negocios verificados en todos los componentes incorporados.
- [ ] Mensajería textual, deduplicación, orden y fallos probados en entorno autorizado.
- [ ] Bandeja mínima disponible y pruebas de aceptación A documentadas.
- [ ] Revisión del usuario de la calidad de las conversaciones antes de priorizar funcionalidades administrativas.

No habilitar atención a clientes reales con la etapa A. Si se detecta una brecha de calidad, corregirla y repetir las pruebas afectadas antes de ampliar el producto.

## 5. Etapa B — Atención humana (P1)

### BL-B01 — Modos de atención, toma de control y envío manual

**Depende de:** puerta A.  
**Resultado:** un operador autorizado puede sustituir al asistente durante una conversación y devolverle el control.

- Incorporar modo automático/manual y estado abierta/pendiente/cerrada como dimensiones distintas.
- Tomar control, descartar envíos automáticos todavía pendientes, enviar mensajes manuales permitidos y registrar su origen y resultado.
- Reactivar IA con historial humano actualizado; cerrar y reabrir conversaciones sin eliminar memoria ni levantar suspensiones indebidas.

**Aceptación:** si un operador toma el control durante la generación, no se despacha el envío IA pendiente después del cambio confirmado; los envíos ya realizados no se pueden retirar. La reactivación conserva mensajes humanos y no reenvía respuestas descartadas; un mensaje nuevo reabre sin anular suspensiones.  
**RF:** RF-CON-05, RF-CON-06, RF-CON-07, RF-CON-08, RF-CON-09, RF-CON-10, RF-WA-06 (manual).  
**BF:** BF-14, BF-15, BF-11, BF-12. **AI:** AI-08.

### BL-B02 — Tickets, derivación y espera de atención

**Depende de:** BL-B01, BL-A06.  
**Resultado:** derivaciones persistentes y visibles para el equipo del negocio; notificación exclusivamente mediante ticket en esta etapa.

- Adaptar las tools/workflows de derivación a efectos reales y durables. Registrar motivo, resumen, prioridad, conversación y estado pendiente/resuelto.
- Coordinar creación de ticket, aviso único de derivación y suspensión automática. Mantener estado pendiente si no hay operador; no prometer plazos o atención inmediata.
- Proteger contra duplicados y efectos parciales. La resolución del ticket no reactiva por sí sola el asistente.

**Aceptación:** una solicitud humana produce un ticket único, un aviso permitido y una conversación pendiente con IA suspendida; un reinicio o nuevo mensaje no la reactiva. El operador puede consultar y resolver el ticket; reintentar un evento no repite efectos conocidos.  
**RF:** RF-COM-05, RF-COM-06, RF-COM-07, RF-COM-08, RF-COM-09.  
**BF:** BF-13, BF-16, BF-11, BF-12. **AI:** AI-07.

### BL-B03 — Imágenes adjuntas en WhatsApp y CRM

**Depende de:** BL-A08, BL-A07.  
**Resultado:** un operador autorizado puede ver imágenes recibidas, incluidos comprobantes.

- Asociar archivos privados a los mensajes y conversaciones correctas; registrar fallos de descarga o acceso.
- Mostrar la imagen en el historial sin extraer automáticamente nombre o monto y sin confirmar pagos. No crear un módulo de gestión de comprobantes ni habilitar acceso público a archivos privados.

**Aceptación:** una imagen sintética se visualiza por el operador del negocio; accesos cruzados son rechazados; el historial conserva la asociación y la ausencia de confirmación de pago.  
**RF:** RF-CON-11, RF-WA-07.  
**BF:** BF-17. **AI:** AI-09.

### BL-B04 — Seguridad de situaciones críticas y regresiones de derivación

**Depende de:** BL-B01, BL-B02 y procedimiento de seguridad acordado para Senses.  
**Resultado:** escalamiento seguro y verificable, con interrupción de acciones comerciales cuando corresponda.

- Adaptar la evidencia de crisis del laboratorio al producto: reglas protegidas, respuesta segura y ticket prioritario; no depender exclusivamente de una llamada voluntaria a una tool por el LLM.
- Verificar fallos del canal y persistencia, y evitar texto duplicado en la respuesta de crisis. No afirmar que el equipo ha atendido o recibido una notificación que no está confirmada.
- Asegurar que la suspensión y el escalamiento no se anulen por instrucciones del negocio ni reintentos; aplicar el procedimiento aprobado de atención humana.

**Aceptación:** escenarios críticos sintéticos detienen la orientación comercial y aplican el escalamiento previsto sin duplicar efectos ni inventar hechos. El procedimiento y las condiciones de reactivación protegida están documentados y probados.  
**RF:** RF-COM-10 (y regresiones RF-COM-03, RF-COM-09).  
**BF:** BF-18, BF-12. **AI:** AI-10.

### BL-B05 — Estados operativos y validación de atención humana

**Depende de:** BL-B01 a BL-B04.  
**Resultado:** operadores pueden reconocer solicitudes pendientes y fallos de envío; evidencia de aceptación de B.

- Mostrar modos de atención, seguimiento, tickets y fallos relevantes en la interfaz mínima ampliada. No crear un dashboard avanzado.
- Repetir Evals afectadas y casos de concurrencia, reintentos, ausencia de operador, imágenes y crisis; conservar evidencias técnicas protegidas.

**Aceptación:** AI-07 a AI-10 pasan, junto con las regresiones A afectadas. Los estados observados corresponden a resultados reales y son visibles para operadores autorizados.  
**RF:** RF-OPS-03, RF-ENG-12 (B).  
**BF:** BF-13 a BF-18, BF-22, BF-23. **AI:** AI-07 a AI-10.

### Puerta B — Atención humana confiable

- [ ] Tickets durables e idempotentes y aviso de derivación coherente con el resultado real.
- [ ] Modo manual, reactivación, cierre y reapertura verificados, incluyendo carreras con respuestas en proceso.
- [ ] Imágenes privadas y ausencia de validación automática de pagos.
- [ ] Situaciones críticas probadas y procedimiento de atención humana revisado.
- [ ] Pruebas de regresión y aceptación B sin fallos bloqueantes conocidos.

## 6. Etapa C — Cierre del MVP (P2)

### BL-C01 — Administración de negocios y usuarios

**Depende de:** puerta B, BL-A01.  
**Resultado:** alta operativa de negocios desde el CRM sin modificar código del motor.

- Permitir al superadministrador registrar negocios y habilitar su administrador inicial.
- Permitir al administrador gestionar sus propios usuarios y roles; retirar accesos de forma efectiva.
- Mantener un negocio por usuario ordinario, un asistente y un número por negocio. Sin sign up público, suscripciones ni permisos personalizados.

**Aceptación:** un negocio nuevo y sus usuarios quedan habilitados mediante la interfaz autorizada; al retirar acceso se rechazan nuevas operaciones protegidas.  
**RF:** RF-TEN-07, RF-TEN-08.  
**BF:** BF-01, BF-02. **AI:** AI-11.

### BL-C02 — Formulario de configuración del asistente

**Depende de:** BL-C01, BL-A02.  
**Resultado:** configuración administrable por el negocio con formularios convencionales.

- Mostrar las seis secciones acordadas y la activación del asistente. Las políticas deterministas se presentan como opciones estructuradas; las instrucciones particulares permanecen en texto libre.
- Aplicar validación básica, permisos y controles protegidos. No incorporar simulador, versionado de configuración, detección avanzada de contradicciones ni editor del System Prompt.

**Aceptación:** el administrador modifica y consulta la configuración de su negocio; los siguientes turnos reflejan cambios válidos; un operador no puede alterarla ni las instrucciones invalidar controles protegidos.  
**RF:** RF-AST-10.  
**BF:** BF-03. **AI:** AI-11, regresión AI-05.

### BL-C03 — Formularios del catálogo comercial

**Depende de:** BL-C01, BL-A03.  
**Resultado:** catálogo configurable desde el CRM sin editar datos directamente.

- Incorporar creación, consulta, edición, activación y desactivación de productos, servicios y variantes mediante formularios convencionales.
- Mantener estructura sencilla y separación del contrato de consulta. No incorporar plantillas ni atributos dinámicos.

**Aceptación:** un precio modificado o variante desactivada se refleja en consultas posteriores; los cambios no afectan a otro negocio y no permiten ofrecer datos internos indebidamente.  
**RF:** RF-CAT-07.  
**BF:** BF-04. **AI:** AI-11, regresiones AI-01, AI-05.

### BL-C04 — Formulario de documentos de conocimiento

**Depende de:** BL-C01, BL-A04.  
**Resultado:** administración simple de documentos y su indexación.

- Crear, editar, consultar y activar/desactivar documentos con título, un textarea y estado. No separar descripción y FAQ en formularios adicionales ni importar PDF/Word.
- Vincular los cambios con la actualización del índice y mostrar un resultado comprensible si falla la indexación.

**Aceptación:** un administrador guarda contenido textual y lo recupera mediante el asistente cuando esté indexado; los documentos reemplazados o inactivos dejan de utilizarse y los fallos no se presentan como éxito.  
**RF:** RF-KNO-08.  
**BF:** BF-05. **AI:** AI-11, regresión AI-06.

### BL-C05 — Bandeja ampliada y contactos básicos

**Depende de:** BL-B05, BL-C01.  
**Resultado:** experiencia operativa básica de CRM, sin ampliar el motor ni incorporar analítica avanzada.

- Incorporar búsqueda por nombre o teléfono, filtro por modo y mensajes no leídos.
- Permitir consultar y corregir el nombre del contacto, consultar su teléfono, primera/última interacción e historial asociado.
- No implementar segmentación, importación masiva, campos personalizados, etiquetas, notas ni respuestas rápidas.

**Aceptación:** un operador localiza una conversación y consulta sus mensajes y contacto, actualiza lectura y nombre según permisos, sin leer datos de otros tenants.  
**RF:** RF-CON-12, RF-CON-13, RF-CON-14.  
**BF:** BF-21. **AI:** regresión AI-03.

### BL-C06 — Configuración WhatsApp y ventana de atención

**Depende de:** BL-A08, BL-B01, BL-C01.  
**Resultado:** conexión de Zernio administrable y control definitivo de envíos permitidos.

- Permitir al administrador configurar la conexión de su negocio; proteger secretos, verificar asociación y no utilizar conexiones inválidas.
- Aplicar el control definitivo de la ventana de atención de 24 horas para envíos automáticos y manuales, considerando las condiciones vigentes del canal. Fuera de ella bloquear envíos no permitidos e informar al operador.
- Las etapas A y B ya deben cumplir las condiciones del canal con restricciones de prueba. No implementar SMS, plantillas salientes, campañas, audios, Meta Cloud API directa ni múltiples números.

**Aceptación:** conexión autorizada funciona; conexión inválida o de otro tenant se rechaza. En el límite temporal se permite únicamente lo autorizado y el bloqueo no se registra como envío exitoso.  
**RF:** RF-WA-08, RF-WA-09.  
**BF:** BF-06, BF-19. **AI:** AI-11, AI-12.

### BL-C07 — Notificaciones por correo de tickets

**Depende de:** BL-B02, BL-C01 y proveedor/destinatarios autorizados.  
**Resultado:** correo como complemento de los tickets, no sustituto de la persistencia de una derivación.

- Integrar un transporte real autorizado, conservando los tickets como fuente de seguimiento.
- Registrar envíos, fallos e incertidumbre; evitar duplicados por reintentos y limitar datos sensibles incluidos en el mensaje.

**Aceptación:** una derivación elegible notifica al destinatario autorizado; si el correo falla, el ticket continúa pendiente y el reintento no duplica un correo confirmado ni crea otro ticket.  
**RF:** RF-COM-11.  
**BF:** BF-20, BF-13, BF-12. **AI:** AI-13.

### BL-C08 — Aceptación integral y preparación del piloto

**Depende de:** BL-C01 a BL-C07, puertas A y B, requisitos no funcionales aprobados.  
**Resultado:** MVP funcionalmente completo y evidencia para decidir si puede entrar a piloto.

- Validar alta y configuración de un negocio nuevo sin cambios al motor, con recorrido real de prueba de WhatsApp a Mastra y CRM.
- Ejecutar AI-01 a AI-13, pruebas de aceptación individuales y Golden seleccionadas compatibles con el MVP; no ampliar automáticamente la cobertura a flujos excluidos de pagos o ventas.
- Verificar controles de privacidad, aislamiento, retención/borrado, seguridad de archivos, permisos, secretos, recuperación, costos y operación; revisar fallos y calidad con el usuario.
- Documentar recursos, configuración, despliegue, pruebas, limitaciones y procedimiento de atención humana. Mantener desactivado el tráfico de clientes reales hasta aprobación explícita.

**Aceptación:** todos los RF tienen evidencia de cumplimiento, los 13 escenarios integrales se verifican sin fallos bloqueantes conocidos y los requisitos no funcionales aplicables se satisfacen. Las alertas no bloqueantes se documentan con decisión de aceptación. La aprobación de piloto es independiente de cerrar el backlog.  
**RF:** RF-ENG-12 (C); verificación transversal de todos los RF.  
**BF:** BF-01 a BF-23. **AI:** AI-01 a AI-13.

### Puerta C — MVP completo, revisión de preparación del piloto

- [ ] Formularios administrativos, contactos y bandeja ampliada funcionan según roles.
- [ ] Restricciones definitivas de WhatsApp y correo verificados.
- [ ] Escenarios integrales y regresiones prioritarias ejecutados con evidencia.
- [ ] Requisitos no funcionales y controles de privacidad/seguridad aprobados y verificados.
- [ ] Procedimiento de escalamiento y operación acordado con el negocio; no quedan fallos bloqueantes conocidos.
- [ ] Aprobación explícita antes de incorporar pacientes, clientes o datos reales.

## 7. Trabajo transversal y definición de terminado

Para cada entregable:

1. Revisar RF y BF correspondientes y la arquitectura aprobada; identificar código existente reutilizable antes de implementar.
2. Implementar solamente la capacidad necesaria, con autorización, aislamiento y persistencia según corresponda.
3. Añadir pruebas deterministas y de integración; utilizar Evals con LLM solo para aspectos que requieren evaluación semántica o conversacional. Las pruebas de seguridad no se sustituyen por puntuaciones del juez.
4. Ejecutar pruebas afectadas y registrar comandos, resultados, versiones, configuración, modelos y limitaciones. No presentar simulaciones como evidencia de efectos remotos reales.
5. Documentar y versionar cambios, decisiones, riesgos y próximos pasos; mantener el handoff actualizado. Cada entrega debe quedar reproducible por otro agente de programación.
6. Dar por terminado el entregable solo cuando se cumplan sus criterios de aceptación y no queden fallos bloqueantes conocidos en su alcance. Si falta evidencia, dejar el estado como pendiente de validación o bloqueado.

**Controles continuos:** identidad y permisos, aislamiento por tenant, integridad de estados, idempotencia, guardas de salida, protección de secretos, logs de errores y pruebas de regresión. Se aplican desde la primera funcionalidad pertinente, aunque las interfaces asociadas se construyan después.

**Calidad conversacional:** la revisión de la puerta A es prioritaria. Si el motor falla de forma repetida en memoria, interpretación, recuperación o reglas, investigar esa brecha antes de ampliar pantallas. No implementar Memory Extractors, Observational Memory ni otro motor propio por anticipación si las capacidades reutilizadas cumplen los requisitos.

**Control de costos:** estimar consumo antes de lotes de Evals, comenzar con casos pequeños y repetir los críticos según la estrategia aprobada. Registrar tokens, latencia y costos disponibles como evidencia técnica, sin construir un dashboard para el MVP. El presupuesto del producto se acuerda por separado del presupuesto histórico del laboratorio.

## 8. Resumen operativo del backlog

| ID | Entregable | Prioridad | Dependencias directas para validación | Estado |
|---|---|---|---|---|
| BL-A01 | Fundamentos y acceso multitenant | P0 | Preparación previa (revisión aprobada) | Aceptado |
| BL-A02 | Configuración persistente | P0 | A01 | Pendiente de validación |
| BL-A03 | Catálogo y consulta | P0 | A01 | Pendiente de validación |
| BL-A04 | Conocimiento y RAG | P0 | A01 | Pendiente de validación |
| BL-A05 | Conversation Engine | P0 | A01–A04 | Pendiente de validación |
| BL-A06 | Control Plane básico | P0 | A01, A02, A03, A05 | Pendiente de validación |
| BL-A07 | Historial y bandeja mínima | P0 | A01, A05, A06 | Pendiente de validación |
| BL-A08 | WhatsApp textual | P0 | A01, A05, A06, A07 | En curso |
| BL-A09 | Calidad y diagnóstico | P0 | A01 para iniciar; A02–A08 para cierre | En curso |
| BL-B01 | Control humano y envío manual | P1 | Puerta A | Pendiente |
| BL-B02 | Tickets y derivación | P1 | B01, A06 | Pendiente |
| BL-B03 | Imágenes privadas | P1 | A07, A08 | Pendiente |
| BL-B04 | Escalamiento crítico | P1 | B01, B02, procedimiento aprobado | Pendiente |
| BL-B05 | Estados y aceptación B | P1 | B01–B04 | Pendiente |
| BL-C01 | Negocios y usuarios | P2 | Puerta B, A01 | Pendiente |
| BL-C02 | Formulario del asistente | P2 | C01, A02 | Pendiente |
| BL-C03 | Formularios de catálogo | P2 | C01, A03 | Pendiente |
| BL-C04 | Formulario de conocimiento | P2 | C01, A04 | Pendiente |
| BL-C05 | Bandeja y contactos | P2 | B05, C01 | Pendiente |
| BL-C06 | Conexión y ventana WhatsApp | P2 | A08, B01, C01 | Pendiente |
| BL-C07 | Correos | P2 | B02, C01, autorización | Pendiente |
| BL-VS | Vertical Slice CRM operativo (S0 canal real, S1 comercial/pipeline, S3 atención humana, S2 comprobantes, S4 consolidación) | P0/P1 | A08, A09 y decisiones aprobadas 2026-12-23 | S0 Pendiente de validación E2E (A/C/D/B implementados y probados en local; pendiente despliegue staging y nueva prueba WhatsApp) |
| BL-C08 | Aceptación integral | P2 | C01–C07, puertas A/B, RNF | Pendiente |

Los estados se actualizarán al iniciar la implementación. Las puertas se cierran por evidencia, no por número de tareas completadas.

## 9. Decisiones pendientes para arquitectura y preparación operativa

| Tema | Cuándo resolver | Impacto |
|---|---|---|
| Componentes exactos a reutilizar y límites de módulos | Antes de A01 | No trasladar indiscriminadamente fixtures ni adaptadores experimentales. |
| Modelo de datos, relaciones y fuente de verdad de mensajes y estado | Antes de A01/A05 | Persistencia Mastra y CRM coherente, con evolución a más asistentes/canales sin implementarlos. |
| Configuración por tenant y opciones definitivas de políticas | Antes de A02/A06 | Evitar contradicciones de significado y acciones sin fuente autorizada. |
| Adaptadores PostgreSQL, conexiones, pgvector, indexación y recuperación | Antes de A03/A04/A05 | Validar compatibilidad con versiones instaladas y con infraestructura candidata; no asumir que Knowledge keyword-only cubre RAG semántico. |
| Orden por conversación, idempotencia, concurrencia y reconciliación de envíos | Antes de A06/A08 | Evitar estados incoherentes y duplicados, incluyendo fallos de efectos externos. |
| Autenticación del proveedor y restricciones de canal | Antes de A08; control definitivo C06 | Rechazar eventos y envíos no autorizados incluso en pruebas. |
| Umbrales de calidad, latencia y límites de costo | Antes de cerrar A09 | Basarlos en evidencia y RNF; no declarar métricas arbitrarias como acordadas. |
| Seguimiento y transición de tickets al reactivar/reabrir | Antes de B01/B02 | Mantener independiente el estado de atención y el de seguimiento. |
| Procedimiento de crisis y protección de datos de Senses | Antes de B04 y del piloto | Acordar escalamiento, respuesta segura, permisos y condiciones de atención. |
| Retención, borrado, recuperación y seguridad de datos/archivos | Desde A01 y antes de datos reales | Definir controles en RNF y arquitectura; aplicar protección al incorporar cada recurso. |
| Proveedor de correo y destinatarios | Antes de C07 | Evitar costos y comunicaciones no autorizadas. |

No son nuevos módulos del MVP. Son decisiones de diseño y operación necesarias para satisfacer el alcance existente.

## 10. Fuera del backlog del MVP

Se mantienen las exclusiones de `PRODUCT_SCOPE.md`:

- Registro autónomo de negocios, planes, suscripciones y facturación SaaS.
- Administración de múltiples asistentes, números y canales, Meta Cloud API directa.
- Simulador administrativo, versionado de configuración, detección avanzada de contradicciones y constructor visual de workflows.
- Catálogo dinámico con plantillas, JSONB para atributos personalizados y formularios dinámicos; stock, carrito, pedidos, cobros y embudos de ventas.
- Importación de PDF/Word/web, editor avanzado y versionado de conocimiento.
- Validación automática de comprobantes y confirmación de pagos. **La recepción y visualización privada de imágenes sí forma parte de B.**
- Recordatorios, campañas, plantillas salientes, audio y transcripción.
- Etiquetas, notas internas, segmentación, respuestas rápidas, dashboard de analítica, tokens y costos.

Mantener contratos y responsabilidades que faciliten estas evoluciones sin implementar anticipadamente interfaces, modelos de dominio o automatizaciones que no necesita el MVP.

## 11. Trazabilidad de aceptación integral

| Escenario | Entregables principales | Puerta |
|---|---|---|
| AI-01 — Contexto, precio, duración | A03, A04, A05, A07, A08 | A |
| AI-02 — Corrección, cambio y reinicio | A05, A06 | A |
| AI-03 — Aislamiento | A01–A09; regresiones B03, C01–C06 | A, B, C según componentes |
| AI-04 — Evento duplicado | A07, A08 | A |
| AI-05 — Instrucción contra políticas | A02, A03, A05, A06; regresión C02 | A, C |
| AI-06 — Conocimiento actualizado/inactivo | A04, A05; regresión C04 | A, C |
| AI-07 — Derivación sin operador | B01, B02 | B |
| AI-08 — Control humano durante generación | B01, B05 | B |
| AI-09 — Imagen de comprobante | B03 | B |
| AI-10 — Situación crítica | B02, B04 | B |
| AI-11 — Alta y configuración de negocio | C01, C02, C03, C04, C06 | C |
| AI-12 — Envío fuera de ventana | C06 | C |
| AI-13 — Fallo de correo | C07 | C |

BL-A09, BL-B05 y BL-C08 consolidan las evidencias de sus etapas. BL-C08 verifica nuevamente los escenarios integrales y regresiones pertinentes. Los 82 RF se asignan a entregables en las secciones 4 a 6; RF-ENG-12 y RF-WA-06 se dividen expresamente entre etapas.

## 12. Documentación y siguiente paso

| Documento | Función |
|---|---|
| `PRODUCT_SCOPE.md` | Alcance y exclusiones aprobados. |
| `FUNCTIONAL_REQUIREMENTS.md` | Requisitos identificables y criterios de aceptación. |
| `BUSINESS_FLOWS.md` | Flujos normales, alternativos y fallos. |
| `MVP_BACKLOG.md` | Entregas, prioridades y dependencias (este documento). |
| `NON_FUNCTIONAL_REQUIREMENTS.md` | Requisitos de seguridad, calidad, rendimiento, confiabilidad, privacidad, costos y mantenibilidad. |
| `FINAL_REPORT.md` / `REUSABILITY_MATRIX.md` | Evidencia del laboratorio e inventario de componentes candidatos a reutilización, si están disponibles al cerrar el smoke. |

**Siguiente paso:** consolidar `NON_FUNCTIONAL_REQUIREMENTS.md`. Después revisar los cinco documentos funcionales y comenzar el diseño de arquitectura y modelo de datos. Este backlog no autoriza todavía la creación de recursos remotos, contratación de servicios ni implementación del producto.
