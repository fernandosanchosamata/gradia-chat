# gradIA chat — Plan técnico de implementación del MVP

**Versión:** 1.0 · **Fecha:** 2026-12-17  
**Estado:** Propuesta para revisión técnica y aprobación antes de implementar.  
**Destinatarios:** responsable del producto y agentes de desarrollo (OpenCode, Codex, Claude Code u otros).  
**Principios:** Conversation Engine First · Native First · Multitenant by Design · Evaluation First · evolución incremental.

## 1. Objetivo y mandato de trabajo

Transformar la especificación funcional y el diseño técnico de gradIA chat en un producto verificable, reutilizando el laboratorio Mastra sin convertirlo directamente en el CRM definitivo. El resultado debe ser un asistente comercial configurable por negocio, con conversaciones naturales, memoria persistente, fuentes autorizadas, control determinista de acciones y atención humana por WhatsApp.

Este plan define **cómo ejecutar el trabajo**, no sustituye el alcance, los requisitos, las decisiones de diseño ni el backlog. La prioridad es validar el núcleo conversacional en el producto antes de invertir en formularios administrativos. La arquitectura objetivo es un monolito modular, con un backend Node/TypeScript/Hono/Mastra en Cloud Run, frontend React/Vite en Cloudflare Pages y Supabase PostgreSQL/Auth/Storage/pgvector. Zernio es el único proveedor WhatsApp del MVP. Los mecanismos de ejecución durable y sincronización de memoria que aún requieren evidencia no se consideran resueltos.

**Mandato inicial para el agente:** leer, contrastar, informar y solicitar aprobación de cambios relevantes; no comenzar creando el producto, desplegando recursos ni reescribiendo el laboratorio. Una vez aprobada la revisión y autorizada la implementación, trabajar por entregable del backlog, no ejecutar todos los documentos como una única tarea autónoma.

### 1.1. Límites que no deben cambiar

- Un asistente y una conexión WhatsApp por tenant; múltiples negocios aislados. No SMS, múltiples canales ni múltiples asistentes en el MVP.
- Catálogo relacional convencional con productos, servicios y variantes. No atributos personalizados JSONB, plantillas ni formularios dinámicos. Esta exclusión no prohíbe campos JSON técnicos explícitamente previstos en el modelo de datos.
- Conocimiento: documentos por tema con título, un único contenido textual y estado. Sin importación de PDF/Word/web ni editor avanzado.
- Control Plane interno, no un módulo visual de ventas. No pedidos, inventario, cobros, confirmación de pagos ni validación automática de comprobantes. Las imágenes se reciben y visualizan en B, sin OCR de pago.
- Tickets en B; notificaciones por correo y control definitivo de la ventana de 24 horas al final, en C. Antes de C, usar solo canales y envíos de prueba permitidos; si no es posible verificar elegibilidad, no enviar.
- No crear un Memory Extractor, Observational Memory, memoria paralela, motor de RAG vectorial propio, DSL comercial ni framework de agentes por anticipación.
- Seguridad, aislamiento, protección de datos y pruebas se aplican desde que aparece cada recurso. Las prioridades P0/P1/P2 no rebajan su obligatoriedad.
- No introducir pacientes, datos reales, tráfico de clientes, campañas, plantillas salientes ni servicios pagos sin autorización específica. El piloto real requiere aprobación separada.

## 2. Fuentes, orden de autoridad y estado de partida

| Fuente | Uso durante la implementación |
|---|---|
| `PRODUCT_SCOPE.md` | Límites y propósito del MVP; manda sobre ampliaciones de alcance. |
| `FUNCTIONAL_REQUIREMENTS.md` | 82 RF y criterios de aceptación; AI-01 a AI-13. |
| `BUSINESS_FLOWS.md` | BF-01 a BF-23; comportamiento normal, alternativo y de fallo. |
| `NON_FUNCTIONAL_REQUIREMENTS.md` | 58 RNF; seguridad, calidad, privacidad, confiabilidad, rendimiento, operación, costos y mantenibilidad. |
| `MVP_BACKLOG.md` | 22 entregables BL; prioridades, dependencias y puertas A/B/C. |
| `ARCHITECTURE.md` | AR-01 a AR-12; límites de módulos, fuentes de verdad y V-01 a V-10. |
| `DATA_MODEL.md` | Entidades, DM-01 a DM-12, M01 a M09, MD-V y DM-T. |
| `CONVERSATION_ENGINE_DESIGN.md` | CE-01 a CE-12, contratos conceptuales, CE-V y CE-T. |
| `PROJECT_STRUCTURE.md` | PS, estructura objetivo, fronteras y PS-V; se complementa con el handoff de §5 de este plan. |
| `IMPLEMENTATION_PLAN.md` | Orden de ejecución, revisión, reutilización, validaciones y evidencias (este documento). |
| `FINAL_REPORT.md`, `REUSABILITY_MATRIX.md`, `CAPABILITY_MATRIX.md`, `DECISIONS.md`, `INFRASTRUCTURE_SMOKE_RESULTS.md` del PoC | Evidencia histórica y candidatos a reutilización, no alcance ni certificación del producto. |
| `GOLDEN_CONVERSATIONS.md`, `EVAL_SPECIFICATION.md` del PoC | Fuente de casos y estrategia de evaluación; adaptar únicamente lo compatible con el MVP. |

Los documentos del producto corresponden a v1.0. Las decisiones y requisitos aprobados tienen prioridad sobre detalles de código experimental. Si dos fuentes parecen contradecirse, registrar el conflicto, identificar los IDs afectados y proponer una corrección explícita; no elegir silenciosamente una interpretación ni modificar requisitos para que coincidan con código disponible. Los contratos TypeScript y campos físicos propuestos no son APIs confirmadas de Mastra. Un cambio de implementación que preserve las invariantes puede aprobarse mediante una decisión técnica acotada; un cambio de alcance necesita aprobación del producto.

### 2.1. Evidencia histórica y limitaciones

Repositorio de referencia: [mastra-whatsapp-poc, commit inspeccionado](https://github.com/fernandosanchosamata/mastra-whatsapp-poc/tree/263c67f4fd58b88629ac939e9c2dc6e69c8f87de). Verificar el SHA real y el estado de la rama antes de reutilizar. Si hay un commit posterior, comparar diferencias relevantes y conservar la referencia exacta utilizada.

El informe final registra 98 pruebas deterministas, 147/147 checks en Fase 5, 49/49 checks remotos y 6/6 de persistencia. Se ejecutaron pruebas vivas de 20 de los 46 Golden; 26 no se cubrieron. La prueba de chat remoto reportó 7.8–13.9 s en 13 chats, no un SLO de producción. Hay alertas cualitativas de repetición en crisis y calidez; la confirmación visual final del navegador quedó pendiente. Estas cifras orientan la revisión, no cuentan como aceptación de gradIA chat.

No se validaron WhatsApp real, cola durable distribuida, sincronización del historial efectivo con Mastra, concurrencia sostenida, correo real, privacidad clínica ni recuperación completa de producción. El agente no debe declarar estas capacidades comprobadas sin evidencia nueva.

**Estado inicial:** todos los BL, las nuevas pruebas del producto y las validaciones técnicas pendientes comienzan como pendientes. El plan no registra implementación realizada ni crea recursos.

## 3. Preparación previa — revisión técnica (no es una cuarta etapa funcional)

La preparación no requiere construir módulos completos ni repetir el laboratorio. Dividirla en revisión de solo lectura y pruebas focalizadas autorizadas. No crear `gradia-chat` hasta aprobar diseño y recibir autorización de inicio; las pruebas previas necesarias pueden realizarse en un entorno local aislado, sin modificar el PoC.

### PR-01 — Inventario y contraste de fuentes

1. Revisar los diez documentos del producto y las referencias del PoC. Confirmar alcance, dependencias y exclusiones; comprobar cambios posteriores al commit de referencia.
2. Inspeccionar `package.json` y lockfiles del laboratorio y del smoke backend/frontend, scripts, migración, archivos de configuración, tests y código identificado en la matriz de reutilización. No imprimir `.env`, tokens ni información sensible.
3. Confirmar versiones instalables y compatibilidad de Node, TypeScript, Hono, Mastra, PostgreSQL, React y Vite. Baseline del smoke: Node 24, core 1.89.0, memory 1.44.0, pg 1.40.1, hono de Mastra 1.7.31, TypeScript 6, React 19/Vite 8. Son versiones históricas del laboratorio, no afirmaciones sobre la última versión disponible.
4. Evaluar cada candidato de §4: código exacto, dependencias transitivas, pruebas disponibles, acoplamientos y destino. Clasificar `reutilizar`, `adaptar`, `solo referencia`, `descartar` o `pendiente`.
5. Reportar contradicciones, riesgos bloqueantes, preguntas imprescindibles y qué puede resolverse en su etapa. No convertir mejoras futuras en requisitos.

**Salida:** `TECHNICAL_REVIEW.md` propuesto, con referencias precisas y recomendaciones. Puede prepararse localmente antes del nuevo repo y trasladarse luego a `docs/validation/`. No requiere ejecutar pruebas pagadas.

### PR-02 — Validaciones focalizadas y calendario de cierre

Consolidar las validaciones de los cuatro documentos técnicos en el siguiente registro. El agrupamiento `VAL-*` sirve solo para evitar duplicar trabajo; los IDs originales permanecen como trazabilidad. Un mismo informe puede cerrar varios IDs si contiene evidencia específica de todos.

| Grupo | IDs de origen | Momento límite / experimento mínimo | Evidencia exigida |
|---|---|---|---|
| VAL-01 — Build y reutilización | V-10, PS-V01, PS-V05 | Revisión antes de A01; comprobar build local cuando se autorice. | Lockfiles, build backend/frontend reproducible, matriz de traslado y descarte; evidencia E2E del producto cuando corresponda. |
| VAL-02 — Fronteras y permisos | V-03, MD-V02, CE-V04, PS-V02, PS-V03 | Diseño antes de A01; comprobar con cada recurso A01/A04/A05. | Roles runtime/provisioning, grants/RLS efectivos de objetos propios y nativos, tests con dos tenants y sin endpoints genéricos expuestos. |
| VAL-03 — Esquemas y políticas | V-02, MD-V06, CE-V03 | Antes de A02/A03/A05/A06 según componente. | Dos dominios comerciales distintos; catálogos y políticas dinámicos, referencias validadas, defaults seguros, WM sin enums Senses. |
| VAL-04 — Historial y WM | V-01, MD-V01, CE-V01, CE-V02 | Spike antes de consolidar A05/A07; exclusión concurrente antes de A08; ampliar B01. | Comparación M1/M2, APIs soportadas, persistencia, fallos, correcciones, mensajes humanos, worker vencido y aceptación tardía; sin candidatos falsamente comunicados. |
| VAL-05 — Grounding y salida | CE-V05 | Antes de A05/A06/A09. | Precios y afirmaciones críticas con evidencia, bloqueo de fugas, recomposición acotada sin duplicar efectos. |
| VAL-06 — RAG | V-06, MD-V05, CE-V06 | Antes de A04; medir relevancia y costo antes de A09. | Proveedor/modelo/dimensión comprobados, chunking, índice filtrado, actualización/desactivación y job antiguo, consultas sin respuesta. |
| VAL-07 — Trabajo durable y despacho | V-04, MD-V04, CE-V08, PS-V06 | Diseñar antes de A04 si indexación requiere jobs; validar mecanismo antes de A08 y ampliar B01. | Recuperación commit/publicación, serialización, lease/fence, exclusión de inicio de despacho, estados inciertos y dos instancias. |
| VAL-08 — Zernio | V-05, MD-V03, CE-V07 | Antes de A08; media en B03; control definitivo de ventana en C06. | Contrato de webhook autenticado, identidad de conexión/evento/mensaje, timestamps, estados, límites y reconciliación documentados; prueba autorizada. |
| VAL-09 — Pruebas y medición | V-08, CE-V10, PS-V04 | Estrategia desde A01, criterios acordados antes de cerrar A09; revisar C08. | Dataset aislado, suite por defecto sin llamadas pagadas, rúbrica, presupuesto, latencias, carga y criterios cuantitativos. |
| VAL-10 — Atención humana y crisis | V-07, MD-V07, CE-V09 | Antes de B01/B02/B04 según flujo. | Motivos/prioridades, transiciones, nuevo evento vs duplicado, aviso de transición y procedimiento crítico de Senses acordado y probado. |
| VAL-11 — Privacidad, operación y correo | V-09, MD-V08, MD-V09, CE-V11 | Diseño desde A, lectura/contactos C05, proveedor/destinatarios antes de C07, cierre C08. | Minimización, retención/borrado, datos en proveedores, permisos, recuperación, notificaciones y aprobación del negocio. |

**Regla:** no esperar a cerrar las 11 validaciones para empezar A01 si solo afectan a etapas posteriores. Sí cerrar las decisiones bloqueantes de la próxima entrega y programar las demás con fecha lógica (BL y puerta), no fecha calendario inventada. La revisión estática puede resolver un contrato documentado; para garantías de memoria, permisos o carreras se requiere prueba ejecutada. No sustituir pruebas con razonamiento sobre documentación.

#### PR-02a — Spike prioritario: integración nativa de memoria (VAL-04)

El mayor riesgo del motor es que el historial interno generado por Mastra no corresponda al historial comunicado al cliente. El smoke guarda memoria mediante `generate`, luego aplica guardas y devuelve resultado; no demuestra proyección de mensajes externos efectiva. El producto distingue historial CRM, WM e historial interno.

- Ensayar **M1** (proyección nativa de mensajes efectivos usando APIs soportadas), y si no satisface invariantes, **M2** (contexto efectivo explícito + WM nativa, sin lectura de candidatos como comunicación). Documentar firmas reales y versión instalada; no escribir directamente en tablas internas como primera opción.
- Caso mínimo: entrada A; candidato rechazado; siguiente entrada B; verificar que la conversación no recuerda el candidato como enviado. Repetir con envío incierto, aceptación tardía, reinicio y proyección repetida. Añadir corrección de dato, mensaje manual sintético y dos operadores sobre la misma conversación.
- Verificar que un turno reintentado o un escritor obsoleto no sobrescribe WM vigente. Una expiración de lease no garantiza que el LLM o almacenamiento nativo de Mastra se hayan detenido; probar el mecanismo de exclusión, cancelación efectiva o reconciliación. Si no se demuestra, suspender procesamiento de ese hilo hasta resolverlo; no desbloquear por intuición.
- Resultado: elegir la opción soportada más sencilla que preserve historial, orden, correcciones y memoria nativa. Si ninguna cumple, reportar bloqueo, reproducirlo y proponer la mínima modificación arquitectónica. No construir una memoria paralela por iniciativa propia.

#### PR-02b — Spike de ejecución durable (VAL-07)

PostgreSQL conserva el trabajo pendiente y las transiciones; el transporte que despierta al ejecutor no será la fuente de verdad. Cloud Tasks/Scheduler es candidato, no decisión ni servicio autorizado. Comparar con alternativa durable equivalente compatible con Cloud Run y presupuesto. No usar timers, promises o colas en memoria del proceso como garantía de ejecución después de responder HTTP.

- Demostrar recuperación de un job confirmado en DB cuya publicación no ocurre; mensaje duplicado; worker que cae después del efecto interno y antes del checkpoint; lease vencido con worker aún activo; reactivación y reintento sin duplicar efectos.
- Orden por conversación, no orden global. Permitir conversaciones independientes en paralelo. La estrategia de orden depende de qué secuencia/timestamps proporciona realmente Zernio; no prometer reconstruir un orden externo que el proveedor no informa.
- Preparar prueba de Send Gate con pausa entre autorización e inicio de la llamada externa, y cambio de activación global. En B ampliar a takeover. Una simple lectura de estado previa a enviar no cierra esa carrera. No sostener transacción/pool durante inferencia; seleccionar coordinación acotada del despacho que preserve la garantía acordada.
- Si el proveedor no soporta idempotencia o consulta de estado adecuada, los resultados inciertos quedan conciliables o pendientes de revisión; no prometer exactly-once ni reenviar a ciegas.
- Resultado: decisión documentada, presupuesto autorizado si aplica, test de fallos y ruta de recuperación. Si la prueba requiere recursos remotos, pedir permiso para ese experimento concreto, con costo y límites; no usar recursos del cliente.

#### PR-02c — Permisos nativos y RAG (VAL-02/06)

Inspeccionar objetos reales creados por PostgresStore y PgVector, tanto después de inicialización como de actualización. Comprobar permisos y propiedad con los roles efectivos, incluyendo posibles accesos Data API. RLS de tablas `smoke_*` no protege automáticamente tablas nativas; los roles privilegiados pueden eludir RLS. Separar provisioning/DDL de runtime con mínimo privilegio y verificar compatibilidad de Mastra; documentar el procedimiento si la librería requiere inicialización adicional. Comprobar TLS, conexiones acotadas y credenciales del entorno, no reutilizar el rol postgres privilegiado como supuesto normal de runtime.

Validar proveedor de embeddings (el endpoint usado históricamente no constituye garantía comercial), dimensión, filtro de tenant, postfiltro y validación contra documento activo/revisión vigente. El índice es derivado; el texto autorizado sigue siendo el documento del dominio. Probar reemplazo y desactivación mientras un job antiguo termina. No crear una segunda tabla de vectores ni adoptar Knowledge alpha como base sin nueva justificación.

### PR-03 — Aprobación de revisión y preparación de producto

Entregar al usuario un informe con:

- estado de cada VAL (`pendiente`, `en validación`, `validado`, `bloqueado`, `no aplica` con motivo); evidencia y riesgos;
- desviaciones necesarias de los documentos, propuesta de decisión y consecuencias; cambios de alcance separados;
- inventario reutilizable revisado y estrategia de dependencias y build;
- validaciones obligatorias para A01, las que se resolverán en A02–A09/B/C, recursos y costos que necesitan autorización;
- recomendación de primera tarea concreta (BL-A01) y condiciones de inicio.

**Puerta de preparación:** responsable aprueba la revisión y el diseño inicial; bloqueantes de A01 resueltos o resueltos como parte de una prueba local acotada de preparación antes de aceptar A01; permisos, datos y entornos definidos; autorización explícita para crear el repositorio. No solicitar aprobación global para gastos o acciones irreversibles indefinidas. El resto de las validaciones mantiene su momento límite.

## 4. Estrategia de reutilización del laboratorio

Reutilizar primero las invariantes, contratos y pruebas que funcionaron, después los fragmentos de código compatibles. No hacer fork y renombrar todo el PoC. Mantener repositorios separados y registrar SHA/ruta de origen para cada traslado relevante. `smoke/` en la tabla abrevia `experiments/cloudrun-smoke/backend/`.

| Grupo / origen exacto o familia | Destino objetivo | Tratamiento y cambio obligatorio | BL |
|---|---|---|---|
| `smoke/src/db.ts`, `config.ts` | `infrastructure/postgres`, `config` | Adaptar patrón TLS, pool y validación; roles mínimos, timeouts, configuración por ambiente. | A01 |
| `smoke/src/auth.ts`, `app.ts`, `index.ts` | `identity`, `http`, bootstrap | Adaptar JWT/membresía, Hono, CORS. Roles del producto, autenticación separada por entrada; quitar rutas `/api/smoke/*` y exposición genérica del runtime. | A01/A07/A08 |
| `smoke/src/tenants.ts`, `instructions.ts`; `src/phase4/agents.ts` | `assistant-config`, `conversation-engine/context` | Adaptar patrón de configuración por tenant e instrucciones; reemplazar mapas y fixtures por datos persistentes y controles protegidos. | A02/A05 |
| `src/phase2/fixtures/catalog.ts`, `smoke/src/catalog.ts` | `catalog`, fixtures sintéticos | Reusar invariantes de elegibilidad/precios; no copiar catálogo Senses como dominio. Productos/servicios y variantes relacionales. | A03 |
| `smoke/src/vector.ts` | `knowledge` | Adaptar PgVector y filtro tenant; proveedor confirmado, fragmentación, revisión/estado, recuperación de indexación. | A04 |
| `src/phase2/schemas/semantic.ts`, `smoke/src/semantic.ts` | `conversation-engine/semantic` | Adaptar contrato strict y validación; generalizar referencias; resultado semántico participa en orquestación, no solo diagnóstico. | A05 |
| `src/phase2/schemas/working-memory.ts`, `smoke/src/working-memory.ts`, `agents.ts` | `conversation-engine/memory`, `agents` | Conservar Memory/WM nativas y PostgresStore; eliminar enums de servicio Senses y campos no pertinentes; aplicar VAL-04. | A05 |
| `src/phase2/guards/visibility.ts`, `src/phase4/guards.ts`, `smoke/src/internal-refs.ts` | `conversation-engine/guards` | Reusar funciones pequeñas y pruebas; generalizar términos y referencias internas, aplicar en salida efectiva. | A05/A06 |
| `smoke/src/control-plane.ts`; `src/phase3/control-plane.ts` | `commercial-control`, `handoff` | Adaptar dominio durable y transacciones. Versión in-memory solo referencia. Eliminar pagos/comprobantes; separar decisiones y efectos, ledger/fence. Advisory lock del PoC no protege todo el turno ni envío. | A06/B02/B04 |
| `src/phase3/tools.ts`, `workflows.ts`, equivalentes smoke | `conversation-engine/tools`, `workflows` | Adaptar tools/workflows nativos de acciones elegibles; RequestContext validado por servidor. No portar `submitPaymentReceipt` ni correo simulado como efectos de producto. | A05/A06/B/C |
| `experiments/cloudrun-smoke/frontend/src/` | `apps/frontend` | Adaptar sesión, cliente HTTP y bandeja; identidad de hilo por conversación, no por usuario CRM ni solo localStorage. Probar recarga y cambio de operador. | A07/B/C |
| `smoke/src/storage.ts` | `attachments` | Adaptar autorización, bucket privado y URL firmada de corta duración. Verificar tipos/tamaño e imágenes reales de prueba; bucket histórico no admitía imágenes. | B03 |
| `experiments/cloudrun-smoke/supabase/migrations/20261216000001_smoke_schema.sql` | `supabase/migrations/` | Referencia para patrones; generar migraciones nuevas M01–M09; retirar `smoke_*`, pagos y objetos no utilizados. No copiar grants globales indiscriminadamente. | A–C |
| `smoke/Dockerfile`, scripts de build y frontend config | build/deploy de cada app | Adaptar Node 24, compilación y Docker no root; revisar workspaces, contexto, credenciales y dos builds separados. | A01/A07 |
| `tests/phase2/`–`tests/phase5/`, `src/phase5/judge.ts`, `smoke/scripts/` | `tests/`, `evaluations/`, `scripts/` | Adaptar escenarios y assertions; quitar claves/contraseñas, fixtures acoplados y llamadas innecesarias. Seleccionar Golden compatibles. | A–C |

**Descartar del runtime:** baseline `src/mastra` generalista y sus herramientas shell/workspace; DuckDB/LibSQL como persistencia de producto; `workers/cloudflare-smoke/`; Knowledge alpha como RAG único; Control Plane en `Map`; `smoke_receipts`; simulaciones de pago y correo; seeds del laboratorio con credenciales o datos de negocio; endpoints de inspección de WM o ejecución libre de tools. Reusar pruebas puras con almacenamiento local solo si no se presentan como prueba de PostgreSQL real.

Para cada componente trasladado documentar en el informe de entrega: ruta/SHA de origen, destino, cambios, dependencias añadidas/eliminadas, pruebas adaptadas, estado de validación y deuda residual. La clasificación histórica RD/RA/EX/PV/NR es una orientación, no autorización de copia masiva. No duplicar un servicio en dos módulos por conveniencia.

## 5. Protocolo para agentes de desarrollo y continuidad (handoff)

Este apartado incorpora la ampliación acordada después de `PROJECT_STRUCTURE.md`: **handoff entre agentes de programación**, distinto del módulo de derivación a un operador humano `modules/handoff/`. No necesita un agente coordinador, base de datos de tareas, vector store de sesiones ni plataforma adicional. Git y documentación concisa son suficientes para el MVP si el protocolo se cumple.

### 5.1. Archivos de coordinación

```text
gradia-chat/
├── AGENTS.md
├── README.md
└── docs/
    ├── product/       # los cinco documentos funcionales y backlog
    ├── design/        # los cinco documentos técnicos
    ├── decisions/     # ADR relevantes
    ├── validation/    # revisión técnica, resultados y evidencias
    ├── operations/    # entorno, despliegue, recuperación
    └── development/
        └── HANDOFF.md # estado actual de trabajo; no historial completo
```

Agregar `docs/development/HANDOFF.md` y la referencia obligatoria en `AGENTS.md` al crear el repositorio. Actualizar el árbol de `PROJECT_STRUCTURE.md` en el repositorio durante la revisión documental, conservando su resto. Este archivo no modifica físicamente la copia anterior de `PROJECT_STRUCTURE.md` ni genera un segundo handoff fuera del repositorio.

| Fuente | Responsabilidad |
|---|---|
| `AGENTS.md` | Instrucciones permanentes: alcance, Native First, seguridad, pruebas, protocolo de inicio/cierre, decisiones y autorizaciones. Breve, con referencias. |
| `docs/development/HANDOFF.md` | Estado operativo actual, trabajo en curso, contexto para retomar, evidencia y próximo paso. |
| `docs/product/MVP_BACKLOG.md` | Fuente oficial de entregables y su estado; no duplicar la lista completa en HANDOFF. |
| Git | Cambios efectivos, rama, historial y estado verificable del código. |
| `docs/decisions/` | Decisiones relevantes y motivos; no usar HANDOFF para reemplazar especificaciones. |
| `docs/validation/` | Evidencia reproducible, resultados de pruebas y limitaciones. |

### 5.2. Inicio de sesión (obligatorio)

1. Leer `AGENTS.md` y `HANDOFF.md`. Verificar `git status --short`, rama, último commit relevante y diff pendiente. No resetear, limpiar ni sobrescribir cambios ajenos; no asumir que el agente anterior hizo commit.
2. Identificar BL activo, RF/BF/RNF correspondientes, decisiones y pruebas de aceptación. Consultar secciones pertinentes, no cargar todos los archivos a cada turno de programación.
3. Contrastar HANDOFF con Git, backlog y evidencia. Si hay divergencias, actualizar diagnóstico antes de continuar; no marcar terminado por confianza en el relato de otro agente.
4. Anunciar el trabajo acotado, restricciones y validaciones; continuar solo dentro de autorización vigente. Si se requiere cambiar arquitectura, contratar recursos, manipular datos reales o realizar acciones destructivas, detener ese paso y pedir autorización específica.

### 5.3. Durante la sesión

- Trabajar en una unidad BL o subentrega identificable. Registrar estado `Pendiente`, `En curso`, `Bloqueado`, `Pendiente de validación` o `Aceptado` (último solo con evidencia y revisión correspondiente). Una prueba omitida no es una prueba aprobada.
- Introducir cambios pequeños, mantener los tests pertinentes, y evitar mejoras oportunistas. Si dos agentes trabajan en paralelo, usar ramas o worktrees separados y acordar propiedad de archivos/módulos; no editar el mismo HANDOFF concurrentemente. Integrar mediante un responsable que verifica conflictos y actualiza el estado consolidado.
- Versionar cambios mediante Git cuando esté autorizado; no publicar ni desplegar automáticamente. Los commits deben ser revisables y referenciar BL cuando sea útil. No almacenar secretos en commits, tests, handoff o logs.
- Si hay bloqueo, conservar trabajo reproducible y describir qué se intentó, error saneado, hipótesis y siguiente prueba mínima. No sustituir una API no comprendida por una implementación propia sin evaluar evidencia.

### 5.4. Cierre de sesión (obligatorio, incluso si hay bloqueo)

Actualizar backlog solo en filas afectadas, dejar evidencia referenciada y refrescar HANDOFF. No reproducir todos los informes en HANDOFF; mantener un resumen vigente, no una transcripción. Guardar los cambios y declarar si están sin commit. Si corresponde commit, registrar el último commit de implementación relevante, no pretender incluir en el propio contenido el SHA del commit que todavía lo contiene. El siguiente agente debe verificar Git de nuevo.

Plantilla inicial (se crea con datos reales del trabajo, no con resultados ficticios):

```markdown
# Handoff de desarrollo — gradIA chat

- Actualizado: <fecha y hora>
- Agente / sesión: <identificador breve>
- Etapa / BL actual: <BL-ID o preparación>
- Rama y último commit relevante: <rama / SHA>
- Estado del working tree: <limpio o cambios pendientes>
- Estado del trabajo: <pendiente / en curso / bloqueado / pendiente de validación / aceptado>

## Objetivo de la sesión
<RF/BF/RNF y alcance de la tarea>

## Completado y estado verificable
<Cambios, rutas, decisiones aplicadas; distinguir código de evidencia>

## Pendiente / bloqueos / riesgos
<Qué falta, por qué, intento previo y condición de resolución>

## Pruebas y evidencia
<Comando, entorno, resultado real, omitidas, enlace/ruta de informe; costos si aplican>

## Siguiente acción concreta
<Una acción pequeña y reproducible y su criterio de aceptación>

## Referencias y autorizaciones
<BL, secciones de diseño, ADR, artefactos; límites de la autorización>
```

`AGENTS.md` debe incluir una regla equivalente a: "Al comenzar, leer AGENTS.md y docs/development/HANDOFF.md, comprobar Git y el BL vigente. Al finalizar, actualizar HANDOFF.md y estado del backlog con evidencia, incluidos bloqueos y pruebas no ejecutadas. Mantener el handoff libre de secretos y datos reales". No depender de memoria privada de OpenCode, Codex u otro proveedor para reanudar el trabajo.

## 6. Creación del producto y entornos (inicio autorizado de BL-A01)

### 6.1. Bootstrap mínimo

Crear `gradia-chat` separado del PoC; documentar su origen y versiones. Incorporar los documentos aprobados a `docs/product/` y `docs/design/`, `AGENTS.md`, `README.md`, `HANDOFF.md` y evidencia de revisión. Crear solo estructura y archivos necesarios para A01; el árbol objetivo de `PROJECT_STRUCTURE.md` no es una orden para generar módulos vacíos de B/C.

Propuesta npm workspaces con `apps/backend` y `apps/frontend`, lockfile reproducible. Validar esbuild/Node y Vite con builds separados y Docker context. Si workspaces impone complejidad injustificada, conservar dependencias/lockfiles independientes como en el smoke y registrar decisión PS-03. No introducir Nx/Turborepo ni `packages/shared` sin necesidad demostrada. CI inicial debe instalar, typecheck, test determinista y build según componentes presentes. Los scripts reales se documentan cuando existan; no afirmar que comandos del PoC ya funcionan en producto.

### 6.2. Entornos y autorizaciones

| Entorno | Propósito y controles |
|---|---|
| Local | Desarrollo, pruebas puras, fakes y PostgreSQL local compatible; solo datos sintéticos. Probar objetos nativos reales cuando corresponda. |
| Integración / staging de producto | Proyecto y secretos separados, dos tenants sintéticos, Cloud Run/Pages/Supabase de prueba con conexiones de canal autorizadas. Activar únicamente integraciones necesarias para BL vigente. |
| Piloto / producción | No habilitar por completar A/B/C automáticamente. Requiere puerta C, privacidad y seguridad revisadas, operación humana, presupuesto y aprobación explícita. |

Los nombres concretos, recursos cloud, dominios y presupuestos se confirman con el responsable. No reutilizar por defecto `gradia-smoke`, `senses-smoke` ni el número de producción del cliente. El smoke puede mantenerse o eliminarse solo con autorización independiente. No copiar claves entre entornos. `.env.example` contiene nombres/placeholders, nunca valores reales; Secret Manager o mecanismo aprobado para backend; frontend solo URL y clave pública permitidas de Supabase y API base. No exponer credenciales de servicio.

Antes de crear recursos remotos: listar recursos, propietario, ubicación, costo, cuotas, límites de instancias/conexiones, alertas, mecanismo de contención y procedimiento de reversión. Las alertas de presupuesto no son límites efectivos de gasto. El presupuesto de USD 5 del smoke y el histórico de Evals no se heredan. No contratar Cloud Tasks/Scheduler, correo ni nuevos planes sin autorización.

## 7. Etapa A — Núcleo conversacional (P0)

**Objetivo:** obtener conversaciones reales de prueba con calidad, persistencia y seguridad; bandeja mínima suficiente para observarlas. Los formularios de configuración, contactos administrativos, dashboard y funciones B/C quedan fuera de A. El orden de los BL se conserva; sus dependencias indican cuándo se puede validar un entregable completo, no impiden preparar contratos de un módulo posterior que otro necesita.

### A01–A04 — Fundamentos y fuentes de información

| Entregable / dependencia | Trabajo técnico mínimo | Migración / validaciones | Evidencia y pruebas de salida |
|---|---|---|---|
| **BL-A01** — preparación aprobada | Bootstrap, configuración, Postgres/TLS, auth, tenant y roles; dos negocios sintéticos; un asistente/conexión admitidos; CI y logs iniciales. | M01 (parte identidad), VAL-01/02/09. | DM-T01/02/15, AI-03 parcial. Acceso directo denegado, roles efectivos, reinicio, build. |
| **BL-A02** — A01 | Servicio persistente de configuración; seis secciones y activación; constructor de instrucciones y políticas estructuradas protegidas; sin UI. | M01 (assistant), VAL-03. | Configuración independiente, actualización de siguiente turno, tool deshabilitada y desactivación global probadas al integrar A05/A08; AI-05. |
| **BL-A03** — A01 | Catálogo y variantes relacionales, repositorio y servicio de oferta pública; precio/moneda oficiales, estado/visibilidad; seed de datos. | M02, VAL-03. | DM-T03, AI-01/03/05; no fallback inventado, precios cero/nulos según contrato, variantes ajenas e inactivas rechazadas. |
| **BL-A04** — A01 | Documentos textuales, indexación durable mínima, fragmentos con revisión, PgVector, recuperación y vigencia. | M03, VAL-02/06; mecanismo de jobs de VAL-07 si necesario. | DM-T04, CE-T08/09, AI-06; consultas parafraseadas, sin evidencia, índice caído, job obsoleto, filtro tenant. |

A02–A04 pueden prepararse en paralelo tras A01 si no hay cambios concurrentes de contratos o migraciones; mantener integración y revisión coordinadas. No construir las interfaces C para validar cambios de configuración/catálogo/RAG: usar servicios y mecanismos de inicialización controlados. Cargar datos sintéticos con precios y documentos distintos y un segundo negocio de productos, no dos copias de Senses con números cambiados.

### A05–A06 — Construir el corazón del producto

**BL-A05 — Conversation Engine.** Dependencias de aceptación A01–A04. Implementar mediante pequeños recorridos verticales de `processTurn`, no una fábrica general de agentes. Secuencia propuesta:

1. Preparar identidad estable de conversación y contratos mínimos de persistencia (M04 según `DATA_MODEL.md`). Hilo y resource aislados por negocio/conversación, no por usuario operador. Introducir datos mínimos de conversaciones/mensajes/turnos antes de A07 cuando sean necesarios para probar el motor.
2. Construir `AuthorizedTurnContext` desde servidor, contexto seleccionado y agente semántico con Structured Output Zod. Incorporar historial efectivo y hechos relevantes para interpretar referencias. Validar IDs/correcciones y distinguir intención efímera, hechos aceptados y acción de dominio.
3. Conectar Commercial Agent con instrucciones protegidas y configuración dinámica, resultado semántico validado, fuentes autorizadas y Memory/PostgresStore/WM nativas. Aplicar decisión M1/M2 validada en VAL-04; no introducir dos sistemas de memoria. El resultado semántico debe influir en el procesamiento, a diferencia del smoke.
4. Añadir herramientas de catálogo y conocimiento, guardas de salida y manejo de falta de datos. Integrar evidencia para afirmaciones de importe/variante y restricciones de salida (VAL-05). No confiar exclusivamente en el prompt ni en un juez posterior para evitar una acción crítica.
5. Integrar límites de llamadas, contexto, tiempo, errores y trazabilidad. Verificar que respuesta candidata, resultado de una tool y mensaje efectivamente enviado son objetos distintos. Probar con canal falso antes de habilitar Zernio.

**Aceptación A05:** CE-T01 a CE-T10 según componente, DM-T05/08, AI-01/02/03/05/06; conversación multitur­no, referencias, dos preguntas en un mensaje, cambios de tema y correcciones persistentes, reinicio, faltas de evidencia y candidatos bloqueados. Completar pruebas de concurrencia y despacho con A08; no declarar aceptado un efecto aún no integrado.

**BL-A06 — Control Plane durable.** Depende de A01/A02/A03/A05. Implementar selección y preferencias autorizadas, políticas de elegibilidad, estado comercial y registro idempotente de acciones. Integrar llamadas de Mastra como adaptadores a servicios de dominio; cada acción recibe contexto/fence del servidor y valida reglas por sí misma. M04 completa estado/ledger y relaciones. Conservar las acciones reales permitidas; interpretar intención de compra o derivación no crea una venta ni un ticket en A. No portar transportes simulados como si fueran efectos de negocio.

**Aceptación A06:** CE-T05/06/07/12, AI-02/05, pruebas de transacción y efecto repetido. Una corrección sustituye la selección obsoleta; una acción prohibida se rechaza; una generación fallida tras una acción aplicada no vuelve a ejecutarla al reintentar. Los efectos externos tienen su propio registro; no equivalen a `commercial_actions.applied`.

### A07–A08 — Recorrido WhatsApp observable y durable

**BL-A07 — Historial y bandeja mínima.** Depende de A01/A05/A06. Consolidar fuentes oficiales de conversaciones y mensajes (M04), login/logout, listado e historial básico. Mostrar datos efectivos y estados de envío conocidos, nunca razonamiento ni WM interna. Verificar recarga del navegador, paginación básica según diseño y aislamiento. Un usuario distinto autorizado del mismo tenant consulta la misma conversación, no crea un hilo nuevo. No implementar búsqueda avanzada, contactos administrativos, manual ni tickets en A07. Aceptación: RF-CON-01–03, DM-T05/08, AI-03; integración de resultado de canal se cierra A08.

**BL-A08 — Integración Zernio textual.** Depende de A01/A05/A06/A07. Confirmar VAL-07/08; M05 incorpora eventos y trabajo durable. Secuencia de implementación:

1. Adaptador Zernio, verificación de origen y conexión, contrato normalizado. La identidad de cliente/tenant no se toma de parámetros libres ni de argumentos LLM.
2. Registro idempotente de evento/mensaje y job/turno con orden local estable; confirmar recepción al proveedor según su contrato una vez durable, no esperar necesariamente toda inferencia. Si falla persistencia, no afirmar recepción durable.
3. Ejecutor recuperable: reclamar trabajo, verificar lease/fence, preparar turno, llamar motor, persistir salida y trabajo de despacho. No ejecutar dos escritores de WM del mismo hilo sin estrategia probada. Mantener compatibilidad con jobs de indexación de A04, sin crear otro broker innecesario.
4. Send Gate: verificar conexión, activación, revisiones, elegibilidad y condiciones de prueba; controlar la carrera de desactivación global con inicio de red. Registrar resultados confirmado/aceptado por proveedor, fallido o incierto según capacidades reales; no llamar entrega al dispositivo a la mera aceptación API.
5. Reconciliar resultados inciertos, recuperar publicación y reintentos acotados, probar reinicio y dos instancias. Integrar historial efectivo con Mastra conforme VAL-04. Exponer en CRM solo el estado permitido.
6. Ejecutar un recorrido textual de WhatsApp autorizado de extremo a extremo y verificar mensajes en bandeja. Sin SMS, imágenes B ni plantillas. Si no se autoriza canal real de prueba, documentar pruebas con adaptador falso y dejar pendiente aceptación remota.

**Aceptación A08:** CE-T11–15/24, DM-T06–09, AI-04 y regresiones AI-01/02/03/05. Probar eventos repetidos, dos entradas rápidas, fallos antes/después del efecto, llegada fuera de orden según contrato, worker pausado y resultado incierto. Ningún envío conocido se repite. No declarar garantía exactly-once externa; documentar condiciones de conciliación. En A y B no enviar fuera de ventana permitida; el control definitivo es C06.

### BL-A09 — Evals, diagnóstico y puerta A (transversal)

Iniciar pruebas/telemetría con A01, no esperar al último entregable. A09 consolida evidencia de A02–A08. Medir calidad conversacional, recuperación semántica, importes, aislamiento, latencia por componente, costo y fallos. Seleccionar Golden compatibles y adaptar escenarios de productos además del caso Senses. Usar GPT-6 Luna como baseline histórico candidato y Claude Haiku 5.5 como juez selectivo candidato, previa confirmación de disponibilidad y configuración del proveedor; no cambiar modelos automáticamente sin evaluar impacto.

**Puerta A:** AI-01–06, RF/RNF aplicables y regresiones técnicas aprobados; pruebas de fallos/reinicio/concurrencia realizadas; calidad conversacional revisada con el usuario; objetivos de latencia/capacidad/costo acordados con línea base; ningún bloqueante conocido. Si el usuario no está conforme con naturalidad/continuidad, investigar causas y corregir antes de ampliar el CRM. No basta con tener mensajes visibles en WhatsApp. No se habilitan clientes reales.

## 8. Etapa B — Atención humana (P1)

Entrar tras puerta A aprobada. Priorizar continuidad y confiabilidad de efectos; no comenzar por formularios administrativos.

| BL / dependencia | Implementación técnica | Migración / validación | Evidencia de salida |
|---|---|---|---|
| **BL-B01** — puerta A | Modo automático/manual independiente del seguimiento y activación global; takeover, envío manual, reactivación con historial humano, cierre/reapertura. Coordinar inicio de despacho y confirmación de takeover. | M06; ampliar VAL-04/07; VAL-10 transiciones. | AI-08, CE-T17/18, DM-T10. Carrera real entre dos instancias; ningún inicio automático después de takeover confirmado. |
| **BL-B02** — B01/A06 | Ticket, motivo/resumen/prioridad, estado pendiente/resuelto; aviso único permitido de transición y suspensión durable. Resolver sin reactivar por sí solo; no correo aún. | M06, VAL-10. | AI-07, CE-T16, DM-T11. Fallo parcial, reinicio, evento viejo y solicitud nueva legítima; no afirmar atención humana ya realizada. |
| **BL-B03** — A07/A08 y trabajo B autorizado | Recepción de imagen, descarga controlada, validación, Storage privado, asociación a mensaje y consulta con permisos. | M07, VAL-08 media/VAL-11. | AI-09, CE-T19, DM-T12. Archivo inválido/ajeno, URL firmada, fallos de descarga; no OCR ni pago confirmado. |
| **BL-B04** — B01/B02 y procedimiento aprobado | Escalamiento crítico protegido, interrupción de flujo comercial, respuesta segura y ticket prioritario; no depender solo de tool voluntaria. Procedimiento de resolución y reactivación protegido. | M06, VAL-10. | AI-10, CE-T20. Pruebas sintéticas, fallos y texto no repetido; no prometer respuesta humana inmediata. |
| **BL-B05** — B01–B04 | Mostrar modo, seguimiento, tickets y fallos en bandeja; consolidar Evals y regresiones A/B. | VAL-09/11 según recurso. | AI-07–10, regresiones A, RNF-QUA-09/10, REL-07/08, OPS-04. |

En derivaciones, coordinar ticket, suspensión y eventual aviso de transición de acuerdo con el protocolo de `CONVERSATION_ENGINE_DESIGN.md`; no implementar un bypass genérico para mensajes de IA durante modo manual. Si un envío estaba iniciado antes del takeover, registrar el resultado real o incierto; no afirmar que se puede retirarlo del canal. Confirmar cambios de modo solo cuando se cumple la garantía definida.

Para B04, definir con el negocio señales de escalamiento, texto seguro, responsabilidades humanas, indisponibilidad del equipo y procedimiento de reactivación; no insertar reglas clínicas de Senses como comportamiento universal. En A la detección puede validarse con datos sintéticos sin efectos ficticios; B04 cierra el procedimiento real. Ningún dato clínico real hasta autorización del piloto.

**Puerta B:** AI-07–10 y regresiones A aprobadas, takeover y reactivación con contexto humano demostrados, ticket durable y privado, archivos seguros, procedimiento crítico acordado, ninguna brecha bloqueante. Correo aún no es requisito de B. Tráfico real sigue deshabilitado.

## 9. Etapa C — Cierre funcional del CRM (P2)

Entrar tras puerta B. Las interfaces reutilizan servicios ya validados; no replicar reglas en React ni crear nuevos motores para los formularios.

| BL / dependencia | Implementación técnica | Migración / validación | Evidencia de salida |
|---|---|---|---|
| **BL-C01** — B/A01 | Alta de tenant/administrador por superadmin; usuarios y roles del negocio; revocación real. | Ajustes M08 según necesidad; VAL-02. | AI-11, DM-T02; no acceso automático de superadmin a conversaciones. |
| **BL-C02** — C01/A02 | Formulario convencional de configuración y estado del asistente, seis secciones; validaciones básicas. | Reusar M01 y VAL-03. | AI-11/05; cambios efectivos, permisos y protección de prompt/credenciales. |
| **BL-C03** — C01/A03 | Formularios de productos/servicios y variantes. Sin JSONB personalizado, plantillas ni atributos dinámicos. | Reusar M02. | AI-11/01/05; cambios de precio y desactivación con fuente oficial vigente. |
| **BL-C04** — C01/A04 | Formulario de conocimiento: título, un textarea, estado. Mostrar actualización/fallo de indexación comprensible. | Reusar M03, VAL-06. | AI-11/06; contenido reemplazado no recuperable, índice fallido no se presenta como éxito. |
| **BL-C05** — B05/C01 | Búsqueda por nombre/teléfono, filtros de modo, no leídos y contacto básico/historial. | M08, VAL-11/MD-V08. | DM-T13, regresión AI-03; lectura por usuario según diseño y permisos. |
| **BL-C06** — A08/B01/C01 | Configuración de conexión WhatsApp; secretos protegidos; control definitivo de ventana 24 h para manual/automático y aviso elegible. | M08, VAL-08. | AI-11/12, CE-T21, DM-T14; casos límite de tiempo, bloqueo visible, sin plantillas. |
| **BL-C07** — B02/C01 y autorización de correo | Transporte real mínimo, destinatarios autorizados, estado/efecto idempotente. No enviar detalles sensibles innecesarios. | M09, VAL-11. | AI-13, CE-T22, DM-T14; fallo de correo conserva ticket, no duplica envíos confirmados. |
| **BL-C08** — C01–C07, puertas A/B, RNF | Aceptación integral, carga acordada, restauración/borrado, privacidad, operación, seguridad y revisión final. | M09, cierre de VAL pendientes. | AI-01–13, DM-T16 y demás pruebas de etapa; evidencia integral y riesgos residuales aceptados. |

**Puerta C:** todo RF/RNF aplicable y los 13 escenarios integrales con evidencia; objetivos acordados satisfechos bajo la carga definida; permisos de objetos propios/nativos, archivos y canales revisados; retención, eliminación, recuperación y operación probadas; fallos bloqueantes resueltos. Completar MVP funcional no equivale a autorizar producción.

**Aprobación separada de piloto:** definir y aprobar con responsables del negocio las condiciones de privacidad, proveedores y transferencias, protección de datos sensibles, derechos/incidentes, retención, respaldo, borrado, disponibilidad de atención humana y presupuesto real. Validar obligaciones aplicables con asesoría competente cuando corresponda. Confirmar conexión y número autorizados, respuesta ante incidentes y capacidad de pausar IA. Si no se cumplen, mantener solo staging sintético. No declarar cumplimiento legal ni disponibilidad clínica por tener software funcionando.

## 10. Estrategia de datos, migraciones y despliegue incremental

Los lotes M01–M09 de `DATA_MODEL.md` son una secuencia conceptual. El agente define archivos SQL versionados y sus dependencias reales, no necesita un único archivo por lote. Antes de cada migración:

1. Revisar entidades, fuentes de verdad, claves compuestas por tenant, constraints e índices de la etapa. Crear primero entidades referenciadas, añadir relaciones cíclicas cuando corresponda. Separar objetos propios y nativos; no inventar DDL interna de Mastra/PgVector.
2. Validar en base local o entorno aislado: instalación limpia, migración incremental desde versión previa, datos sintéticos, roles/grants/RLS, accesos directos Data API, constraints cruzados y comportamiento después de inicialización/upgrade nativo. Para `jobs` introducido por indexación en M03, extender tipos y relaciones posteriormente en M04/M05 sin perder trabajo existente.
3. Revisar efectos de datos, locks y conexiones. Definir compatibilidad entre versiones si hay despliegue con instancias coexistentes, y plan de recuperación (migración correctiva o restauración según riesgo). No prometer que todo DDL se puede revertir sin pérdida.
4. Autorizar aplicación remota explícita, registrar versión y entorno; ejecutar migración mediante mecanismo reproducible y separado de credenciales de runtime. Validar después del despliegue. No ejecutar SQL destructivo sobre cliente/PoC.

**Entregas remotas:** backend y frontend desplegables independientemente con contratos compatibles. Usar imágenes/artefactos identificables por commit; secretos fuera del bundle/imagen; HTTPS/CORS, health y errores saneados. Revisar pooling total (instancias × pools + conexiones de administración/provisioning y servicios), no asumir cifras del smoke como límites actuales. Antes de habilitar nuevo tráfico, verificar health, permisos y prueba sintética mínima. Si hay fallo bloqueante, detener rollout o pausar IA y recuperar según procedimiento autorizado; rollback de aplicación no implica rollback automático de DB.

## 11. Estrategia de pruebas, Evals y mediciones

### 11.1. Capas de prueba y cuándo ejecutarlas

| Nivel | Qué comprueba | Frecuencia / regla |
|---|---|---|
| Unidad y contrato | Zod, validaciones, políticas, guardas, estado y resultados discriminados. | Cada cambio pertinente; CI por defecto sin LLM ni gasto. |
| Integración PostgreSQL / Mastra / PgVector | Persistencia, aislamiento, memoria efectiva, roles reales, migraciones y vigencia. | Al tocar recurso y antes de la puerta; no sustituir por tests exclusivamente en memoria. |
| Integración de aplicación con fakes | Motor real, turnos, canal/embeddings/LLM sustituibles según prueba, idempotencia y fallos. | Pruebas rápidas y repetibles, incluyendo fallos inducidos. Etiquetar qué componentes son fakes. |
| Concurrencia y recuperación | Dos workers/instancias, orden, fence, WM, commit/publicación, takeover y estados inciertos. | A05/A08, B01/B02, regresiones afectadas; no solo llamadas paralelas dentro del mismo proceso. |
| E2E navegador/canal | Login, bandeja, recarga, aislamiento, manual, imágenes y formularios según etapa; canal externo autorizado. | Cada puerta aplicable. Distinguir E2E con adaptador falso de integración externa real. |
| Evals con LLM | Naturalidad, claridad, pertinencia, continuidad, grounding, referencias, correcciones. | Lotes selectivos autorizados, no por cada commit ni turno de producción. |
| Carga, costo, recuperación y privacidad | Latencia, saturación, límites, separación de datos, restore y borrado. | Línea base A09; validar en C08 bajo condiciones acordadas. |

Los IDs CE-T01–24, DM-T01–16 y AI-01–13 se conservan. Reusar assertions comunes y registrar trazabilidad, sin crear tres ejecuciones idénticas por tres etiquetas. Las pruebas individuales de cada RF/RNF siguen siendo necesarias aunque un escenario integral pase. Las siguientes son agrupaciones de ejecución, no nuevos requisitos:

| Grupo de ejecución | Casos mínimos |
|---|---|
| A01–A04 | DM-T01–04, DM-T15; CE-T04/06/08/09 según integración; AI-03/05/06. |
| A05–A06 | CE-T01–10/12, DM-T05/08, AI-01/02/05. |
| A07–A09 | CE-T11/13/14/15/23/24, DM-T06–09, AI-01–06. |
| B01–B05 | CE-T16–20/23/24, DM-T10–12 y regresiones afectadas, AI-07–10. |
| C01–C08 | CE-T21–24, DM-T13–16, AI-01–13 y requisitos individuales; restauración y borrado. |

### 11.2. Dataset y Golden Conversations

Mantener los Golden originales como referencia, no modificarlos para hacer pasar el producto. En `evaluations/datasets/` adaptar casos al contrato del producto con datos sintéticos, identidad/hilo nuevos por escenario/repetición, expectativas deterministas y rúbrica. Seleccionar primero los que cubren precio/duración, múltiples intenciones, cambio de servicio, ambigüedad, corrección, política protegida, información desconocida y RAG; incorporar derivación/crisis e imágenes en B. Excluir automatización de pagos, comprobantes y recordatorios. Registrar qué casos originales fueron trasladados, excluidos o aplazados y motivo. No afirmar que los 46 originales se cubren si solo se ejecuta un subconjunto.

Dataset mínimo adicional de un negocio de productos, con dos tenants y IDs externos coincidentes; configuración, precios y documentos claramente distintos. Casos adversariales: instrucciones libres o documentos que intentan saltar permisos, argumentos de tools manipulados, variantes inactivas y precio cambiado entre consulta y despacho. Evaluar RAG con consultas parafraseadas, sin respuesta, evidencia etiquetada, documentos desactivados y actualización concurrente. Separar relevancia de recuperación y calidad de respuesta final.

### 11.3. Criterios y control de presupuesto

- **Bloqueantes:** 100 % de pruebas deterministas obligatorias de la entrega ejecutadas y aprobadas; ninguna fuga, importe incorrecto, acción prohibida, corrupción de estado o duplicado conocido en escenarios obligatorios. No es una garantía estadística de cero fallos futuros. Si falta prueba necesaria, queda pendiente de validación.
- **Calidad:** adoptar la rúbrica de RNF §11 como propuesta, inicialmente media ≥4/5 por dimensión y revisión de toda puntuación ≤2/5; calibrar con el usuario antes de cerrar A09. Tres repeticiones iniciales de casos críticos dependientes del LLM como propuesta, ajustar por riesgo/presupuesto. La media del juez no compensa un bloqueante ni sustituye revisión humana.
- **RAG:** definir corpus, k, hit@k, ausencia de evidencia y umbral antes de A09; aislamiento/vigencia son obligatorios independientemente de puntuación de relevancia. No elegir búsqueda híbrida por anticipación; mejorar solo si hay déficit medido.
- **Rendimiento:** p50/p95, muestras, errores y timeouts por recepción/espera, interpretación, generación, recuperación, tools, persistencia y despacho; frío/caliente, distintos tipos de turno y carga. Acordar objetivos a partir de línea base, no de la cifra 7.8–13.9 s del laboratorio.
- **Costos:** estimar lote antes de ejecutar, registrar modelo/proveedor, tarifas fechadas, tokens entrada/salida/cache disponibles, llamadas, embeddings, juez y costos de canal/infraestructura cuando aplique. Si faltan datos del intérprete o factura, declarar estimación parcial; no extrapolar como costo garantizado. Comenzar con smoke pequeño de Evals y solo ampliar con presupuesto autorizado.
- **Capacidad/operación:** definir carga piloto, presupuesto, disponibilidad y RPO/RTO con responsable; probar límites, saturación y recuperación. Alertas de facturación no detienen por sí solas el gasto. Aplicar límites de inferencia, concurrencia y consumo efectivos donde sea posible.

### 11.4. Registro de evidencia

Cada ejecución relevante tendrá un informe breve en `docs/validation/` o referencia versionada a artefacto protegido. Registrar:

- ID BL, RF/RNF/BF, VAL y casos CE-T/DM-T/AI que cubre; commit, fecha, ambiente y configuración no secreta;
- comando reproducible, dataset/fixture y revisión, versiones de dependencias, modelo/proveedor, versión de instrucciones y rúbrica cuando aplique;
- casos planeados, ejecutados, aprobados, fallidos, omitidos, repeticiones y motivo; no mezclar checks internos con número de conversaciones o tests;
- resultado por caso, métricas/costo medido o estimado y límites; errores saneados, discrepancias, acciones y próxima verificación;
- distinción entre mock, prueba local, integración real de staging y no probado. No conservar datos de pacientes, prompts completos sensibles, credenciales ni trazas privadas en Git.

No llamar al juez en cada turno de producción. Las pruebas deterministas de seguridad y acciones son parte de la ruta real, no únicamente del harness de evaluación. Si el juez detecta una falla cualitativa, diagnosticar si proviene de interpretación, contexto, WM, fuente, política, generación o entrega; corregir la causa y repetir regresiones pertinentes.

## 12. Flujo de trabajo de implementación y definición de terminado

Para cada BL, el agente ejecuta el siguiente ciclo. Si una tarea es larga, dividirla por resultados verificables, preservando la puerta del entregable completo.

```mermaid
flowchart TD
    S[Leer AGENTS, HANDOFF y estado Git] --> R[Seleccionar BL y RF/RNF/BF aplicables]
    R --> V{Validaciones necesarias resueltas?}
    V -- No --> X[Prueba acotada o registrar bloqueo y propuesta]
    X --> R
    V -- Si --> P[Plan minimo y componentes a reutilizar]
    P --> I[Implementar incremento y pruebas]
    I --> T[Ejecutar pruebas obligatorias]
    T --> Q{Evidencia suficiente y sin bloqueantes?}
    Q -- No --> F[Corregir o dejar pendiente de validacion]
    F --> T
    Q -- Si --> D[Actualizar evidencia, backlog y HANDOFF]
    D --> G{Puerta o cambio requiere aprobacion?}
    G -- Si --> A[Revision del responsable]
    G -- No --> N[Siguiente BL autorizado]
    A --> N
```

La rama de revisión no autoriza avanzar si el responsable rechaza, si faltan datos o si un bloqueo no puede resolverse dentro de la sesión. En ese caso detener el trabajo afectado y mantener HANDOFF actualizado. No encadenar reintentos indefinidos.

**Checklist de terminado (DoD):**

- [ ] Alcance del BL y criterios RF/BF/RNF identificados y satisfechos.
- [ ] Decisiones y validaciones previas aplicables cerradas con evidencia; desviaciones aprobadas.
- [ ] Código mínimo, reutilización justificada, contratos y dependencias correctos; sin componentes futuros innecesarios.
- [ ] Migraciones y permisos revisados si aplica; datos y secretos protegidos.
- [ ] Typecheck, build y pruebas pertinentes ejecutadas; errores y omitidas declarados, resultados reproducibles.
- [ ] Pruebas de aislamiento, fallos y regresión afectadas aprobadas; ningún bloqueante conocido.
- [ ] Logs/estados permiten diagnosticar resultado real sin exponer datos sensibles.
- [ ] Evidencias, backlog y HANDOFF actualizados; Git y cambios pendientes descritos.
- [ ] Aprobación humana cuando corresponde: puerta de etapa, cambio de diseño/alcance, recursos, gasto o piloto.

Un BL puede quedar implementado pero `Pendiente de validación` por falta de entorno, autorización o prueba. No marcarlo como aceptado. Si un experimento de VAL fracasa, guardar evidencia y plantear una alternativa; preservar invariantes y no resolver de forma improvisada mediante nuevos frameworks. Los cambios no bloqueantes pueden registrarse como deuda con impacto y decisión del responsable; los de seguridad/privacidad/acciones críticas no se difieren para poder cerrar una puerta.

### 12.1. Formato de reporte de entrega

```markdown
# Entrega BL-<ID> — <nombre>
- Estado: <...>
- Objetivo y alcance: <RF/BF/RNF>
- Decisiones y validaciones: <VAL/ADR y evidencia>
- Código reutilizado: <ruta/SHA origen, destino y adaptación>
- Cambios: <módulos, migraciones, rutas relevantes>
- Pruebas: <comandos, resultados, entorno y omitidas>
- Evals/costos: <cuando aplique; medido/estimado>
- Riesgos y bloqueos: <impacto, condición de cierre>
- Siguiente acción: <BL o subentrega>
- Revisión requerida: <sí/no, motivo>
```

El reporte pertenece a `docs/validation/` cuando aporta evidencia durable. El handoff enlaza el reporte, no lo duplica. No añadir un sistema de tickets de desarrollo paralelo al backlog para este MVP.

## 13. Registro de riesgos y decisiones pendientes

| Riesgo | Consecuencia | Mitigación / condición de avance |
|---|---|---|
| Historial interno de Mastra incluye candidatos no enviados | Respuestas basadas en hechos que el cliente no conoce. | VAL-04, M1/M2 y CE-T10/14/18; bloquear A05/A08 si no se garantiza contexto efectivo. |
| Lease vencido mientras un worker puede escribir WM | Corrección sobrescrita o estado incoherente. | VAL-04/07, exclusión de escritor anterior y prueba entre instancias; no confiar solo en fence de dominio. |
| Envío incierto o carrera con takeover | Duplicado o IA envía tras intervención. | VAL-07/08, reconciliación, gate coordinado, pruebas CE-T14/15/17. |
| RLS/grants nativos incompletos | Fuga de datos entre negocios o por Data API. | VAL-02, mínimo privilegio, inspección después de init/upgrade y pruebas directas. |
| Contratos fijos de Senses | Producto no generalizable. | VAL-03, dos dominios sintéticos; catálogo dinámico, reglas protegidas y configuración diferenciada. |
| Embeddings / índice obsoleto o proveedor no garantizado | Respuestas incorrectas y degradación. | VAL-06, vigencia, falla segura, costo y evaluación de recuperación. |
| Integración Zernio sin garantías verificadas | Autenticación, orden o entrega asumidos erróneamente. | VAL-08 antes de integración; prueba autorizada, estados reales y restricción de ventana. |
| Calidad insuficiente pese a checks aprobados | Motor no útil comercialmente. | VAL-09 y puerta A con revisión humana; corregir antes de ampliar UI. |
| Escalamiento crítico insuficiente | Riesgo de atención indebida. | VAL-10 y procedimiento del negocio; pruebas sintéticas y bloqueo de piloto. |
| Saturación, costo y dependencia de proveedores | Fallos o gasto no previsto. | Presupuesto, límites, mediciones, pooling y procedimiento de pausa; VAL-07/09/11. |
| Borrado o restore incompleto | Exposición o reaparición de datos. | VAL-11, RNF-PRI/REL, DM-T16; probar antes de piloto. |
| Pérdida de contexto entre agentes | Duplicación de trabajo y decisiones incompatibles. | Handoff obligatorio, Git, IDs y evidencias; sección 5. |

No es necesario resolver todos los riesgos al redactar este documento; cada uno tiene una condición y una etapa límite. Mantenerlos visibles en la revisión técnica y HANDOFF cuando afecten el trabajo activo. Las decisiones Cloud Tasks, M1/M2, roles nativos, contrato Zernio, modelo de embeddings, políticas definitivas y umbrales no quedan aprobadas por aparecer en este plan.

## 14. Instrucción inicial para OpenCode (copiable)

> Actúa como ingeniero senior responsable de revisar el diseño de gradIA chat antes de implementar el MVP. Trabaja inicialmente en modo de solo lectura sobre los documentos y el repositorio `mastra-whatsapp-poc`. No crees `gradia-chat`, no modifiques el PoC, no despliegues recursos ni ejecutes Evals pagadas en esta revisión.
>
> Lee los cinco documentos funcionales, los cinco técnicos y los informes de cierre del laboratorio. Usa `IMPLEMENTATION_PLAN.md` §3 y §4 como guía. Contrasta la arquitectura, el modelo de datos, el motor, la estructura, las dependencias y la reutilización con las versiones y el código reales. Identifica incompatibilidades, contradicciones, riesgos y decisiones aún abiertas; distingue evidencia ya existente de hipótesis. Conserva el alcance acordado y el principio Conversation Engine First / Native First.
>
> Presta especial atención a las APIs de Mastra Memory/PostgresStore para historial efectivo, Working Memory y concurrencia, roles/grants/RLS de los objetos nativos, y al mecanismo durable de ejecución y despacho. No asumas que el smoke ya demuestra esas garantías. Propón pruebas focalizadas con objetivo, comandos previstos, entorno y costo; no ejecutes pruebas que requieran servicios externos o nuevos recursos sin autorización.
>
> Genera `TECHNICAL_REVIEW.md` en una ubicación de revisión autorizada, fuera de cambios al PoC (o entrega el contenido si no hay destino autorizado). Incluye: SHA y versiones revisados; hallazgos por severidad con referencias; matriz de reutilización confirmada; registro VAL-01–11 y momento límite; decisiones que necesitan aprobación; pruebas mínimas propuestas; riesgos bloqueantes de A01; ajustes documentales necesarios; y recomendación del primer incremento BL-A01. No implementes todavía el producto. Finaliza con la decisión que debe tomar el responsable para autorizar la siguiente fase.

Una vez aprobada esa revisión, el agente podrá realizar los experimentos focalizados autorizados y cerrar las decisiones bloqueantes de A01. Después se autoriza explícitamente crear `gradia-chat` e iniciar A01; aplicar el protocolo de §5 y la DoD de §12 desde la primera sesión. No se solicita un desarrollo completo del MVP de una sola vez.

## 15. Resultado esperado y cierre documental

La fase de diseño técnico queda consolidada con este quinto documento técnico. El orden siguiente es:

1. Revisión técnica de OpenCode y evidencia de PR-01/PR-02.
2. Aprobación de diseño y resolución de bloqueantes de A01; validaciones restantes calendarizadas por BL.
3. Creación autorizada de `gradia-chat`, incorporación de documentación y `HANDOFF.md`, e implementación incremental.
4. Puerta A (calidad conversacional), puerta B (atención humana), puerta C (MVP completo), y decisión independiente de piloto.

El producto estará completo cuando se demuestre cumplimiento del alcance y los criterios aprobados, no cuando se termine de generar archivos o pantallas. No hay cronograma ni estimaciones de esfuerzo/costo comprometidos en este plan: deben derivarse de revisión técnica, evidencia y presupuesto autorizado. No se han ejecutado pruebas nuevas, modificado el repositorio ni desplegado recursos al redactarlo.
