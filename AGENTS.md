# AGENTS.md — Instrucciones permanentes para agentes de desarrollo

**Proyecto:** gradIA chat · Gradia Labs  
**Alcance de este archivo:** reglas operativas permanentes para cualquier agente (OpenCode, Codex, Claude Code u otros). No sustituye los documentos de producto ni de diseño.

## 1. Contexto y estado

gradIA chat es un CRM conversacional multitenant con un asistente de IA para WhatsApp. El repositorio de producto es independiente del laboratorio `mastra-whatsapp-poc`, que está **cerrado** y se conserva en `D:\git\ai\mine\mastra-test\mastra-whatsapp-poc` únicamente como referencia de lectura y reutilización autorizada.

Estado vigente (2026-12-18): revisión técnica aprobada; **BL-A01 Aceptado** por el responsable (implementación local, pruebas sintéticas y staging remoto verificado). **D-01 aprobada como M2** para el historial efectivo e implementada en A05 (`docs/decisions/D-01-historial-efectivo-m2.md`). **BL-A02**, **BL-A03** y **BL-A04** están implementados en local y sus backends desplegados/verificados en staging (sin UI nueva, el frontend mantiene la vista mínima de A01), pendientes de validar sus efectos con A05/A06/A08 y de revisión. **BL-A04** usa embeddings deterministas locales autorizados sin costo; D-05 real de proveedor/modelo/dimensión sigue pendiente antes de A09/piloto. **BL-A05** está implementado y versionado (`e172508`) con Mastra Agent/Structured Output/Memory/PostgresStore, M2, M04, integración con configuración/catálogo/conocimiento y guardas, usando modelos deterministas locales sin costo; backend desplegado y verificado en staging con imagen `v7` y PostgresStore nativo; sigue **Pendiente de validación** por revisión, LLM real y Evals. **BL-A06** (Control Plane comercial básico y durable: `commercial_state`, `commercial_actions`, selección/preferencia autorizadas, tools Mastra y guardas) está implementado con pruebas deterministas y migración `20261217000007_m04_commercial_control.sql` aplicada en local y staging; imagen `v7` desplegada y verificada (RLS/grants, health, regresión API); sigue **Pendiente de validación** por revisión, LLM real y Evals. La sesión correctiva del 2026-12-18 corrigió `readOnly` en Mastra Memory, el historial efectivo de 50 recientes, la revalidación de turno/fence/lease antes de escribir Working Memory, `recentOfferRefs` solo con ofertas comunicadas y la correspondencia oferta–importe–moneda (incluida moneda pospuesta y notación `S/.`); esas correcciones están publicadas en `origin/main` y desplegadas en staging `v7`; el fencing completo/aislamiento nativo quedan como condiciones de cierre de A08 documentadas en `docs/development/HANDOFF.md`. **BL-A07** (historial y bandeja mínima: API de conversaciones/historial con DTO público, aislamiento por tenant y paginación, y UI mínima en `features/inbox`) está versionado en `origin/main` (`49e783b` backend, `5631e40` frontend), su backend desplegado en staging `v8` y su frontend publicado en Cloudflare Pages; falta E2E de navegador, por lo que continúa **Pendiente de validación**. **BL-A08** está **En curso**: primera fase de recepción Zernio publicada (`e3435f9`), migración `20261218000001_m05_channel_events_jobs.sql` aplicada en local y staging, y backend `v9` desplegado con `/webhooks/zernio` verificado; faltan ejecutor de turnos/Send Gate/envío real, secretos Zernio y condiciones de cierre A08. No se han ejecutado Evals pagadas ni usado datos reales; los recursos remotos de staging son propios del producto, documentados en `docs/operations/STAGING_A01.md`, y el laboratorio no se modificó. El estado operativo y la evidencia se mantienen en `docs/development/HANDOFF.md`.

## 2. Documentación de referencia

| Documento | Uso |
|---|---|
| `docs/product/PRODUCT_SCOPE.md` | Alcance, exclusiones y principios del MVP. Manda sobre ampliaciones. |
| `docs/product/FUNCTIONAL_REQUIREMENTS.md` | 82 RF, criterios de aceptación y escenarios AI-01 a AI-13. |
| `docs/product/BUSINESS_FLOWS.md` | BF-01 a BF-23: flujos normales, alternativos y de fallo. |
| `docs/product/MVP_BACKLOG.md` | 22 entregables BL, prioridades, dependencias y puertas A/B/C. |
| `docs/product/NON_FUNCTIONAL_REQUIREMENTS.md` | 58 RNF: seguridad, privacidad, calidad, rendimiento, operación y costos. |
| `docs/design/ARCHITECTURE.md` | AR-01 a AR-12 y validaciones V-01 a V-10. |
| `docs/design/DATA_MODEL.md` | Entidades, DM-01 a DM-12, migraciones M01 a M09 y MD-V. |
| `docs/design/CONVERSATION_ENGINE_DESIGN.md` | CE-01 a CE-12, contratos del turno, memoria, guardas y CE-V. |
| `docs/design/PROJECT_STRUCTURE.md` | PS, árbol objetivo, fronteras de módulos y PS-V. |
| `docs/design/IMPLEMENTATION_PLAN.md` | Orden técnico, reutilización, validaciones y protocolo de handoff. |

Consultar solo las secciones pertinentes a la tarea; no es necesario cargar todos los documentos en cada turno. Si dos fuentes parecen contradecirse, registrar el conflicto con sus IDs y proponer una corrección explícita; no elegir una interpretación en silencio ni modificar requisitos para ajustarlos al código disponible.

## 3. Principios que no se negocian

1. **Conversation Engine First:** validar la calidad del motor antes de ampliar interfaces administrativas.
2. **Native First:** reutilizar capacidades verificadas de Mastra antes de construir equivalentes.
3. **Multitenant by Design:** resolver tenant y permisos en servidor; garantizar aislamiento de datos, memoria, conocimiento, archivos y acciones.
4. **Configuration First:** adaptar cada negocio por configuración y datos; no incorporar reglas particulares de Senses al núcleo.
5. **Human in the Loop:** respetar modo manual, suspensión protegida y toma de control.
6. **Security by Design:** proteger secretos, permisos y reglas críticas desde la primera funcionalidad.
7. **Evaluation First:** pruebas deterministas bloqueantes y Evals selectivas; un juez LLM no sustituye controles verificables.

No ampliar el alcance del MVP, no adelantar funcionalidades B/C y no introducir microservicios, Kubernetes, Kafka, Redis, bus de eventos, motor propio de memoria, RAG propio, DSL comercial, framework de agentes ni constructor de workflows sin evidencia y aprobación.

## 4. Protocolo obligatorio de inicio de sesión

1. Leer `AGENTS.md` y `docs/development/HANDOFF.md`. Verificar `git status --short`, rama, último commit relevante y diff pendiente. No resetear, limpiar ni sobrescribir cambios ajenos; no asumir que el agente anterior hizo commit.
2. Identificar el BL activo, los RF/BF/RNF correspondientes, las decisiones aplicables y las pruebas de aceptación. Consultar las secciones pertinentes del diseño.
3. Contrastar el HANDOFF con Git, el backlog y la evidencia disponible. Si hay divergencias, actualizar el diagnóstico antes de continuar; no marcar algo como terminado por confiar en el relato de otro agente.
4. Anunciar el trabajo acotado, las restricciones y las validaciones previstas. Continuar solo dentro de la autorización vigente.

> Regla permanente: al comenzar, leer `AGENTS.md` y `docs/development/HANDOFF.md`, comprobar Git y el BL vigente. Al finalizar, actualizar `HANDOFF.md` y el estado del backlog con evidencia, incluidos bloqueos y pruebas no ejecutadas. Mantener el handoff libre de secretos y datos reales.

## 5. Reglas durante la sesión

- Trabajar en una unidad BL o subentrega identificable. Registrar el estado como `Pendiente`, `En curso`, `Bloqueado`, `Pendiente de validación` o `Aceptado`; este último solo con evidencia y revisión correspondiente. Una prueba omitida no es una prueba aprobada.
- Introducir cambios pequeños y revisables. Mantener las pruebas pertinentes y evitar mejoras oportunistas o refactors no solicitados.
- Respetar las fronteras de módulos de `PROJECT_STRUCTURE.md`. Cada regla de negocio vive una sola vez en su módulo propietario; las rutas HTTP traducen y delegan; los repositorios no leen contexto HTTP ni LLM.
- Reutilizar código del laboratorio solo mediante el inventario y la adaptación previstos en `IMPLEMENTATION_PLAN.md` §4. Documentar ruta/SHA de origen, destino, cambios, dependencias y pruebas adaptadas.
- No modificar el repositorio `mastra-whatsapp-poc`. Es evidencia cerrada y solo referencia.
- No usar datos reales, pacientes, conversaciones de clientes ni secretos en código, pruebas, fixtures, logs, commits o handoff. Usar datos sintéticos y entornos autorizados.
- No instalar dependencias, crear recursos remotos, provisionar infraestructura, desplegar, ejecutar Evals pagadas ni contratar servicios sin autorización específica.
- No implementar funcionalidades, migraciones ni estructura de código fuera del BL autorizado.
- Si el diseño contradice una API real, reproducir el problema, conservar evidencia saneada y proponer el ajuste mínimo antes de sustituir una capacidad nativa. No inventar resultados ni declarar una validación realizada solo por revisar documentación.
- Versionar mediante Git solo cuando esté autorizado. Los commits deben ser revisables y referenciar el BL cuando aporte trazabilidad. No publicar ni desplegar automáticamente.
- Si dos agentes trabajan en paralelo, usar ramas o worktrees separados y acordar la propiedad de archivos/módulos. No editar `HANDOFF.md` concurrentemente; consolidar mediante un responsable.

## 6. Pruebas y evidencia

- La suite determinista es la opción por defecto y no debe realizar llamadas facturables.
- Ejecutar las pruebas afectadas por el cambio; distinguir unidad, contrato, integración, concurrencia, E2E y Evals con LLM.
- No presentar mocks, fakes o simulaciones como integración real. Etiquetar qué componentes son sustituidos.
- Registrar comando, entorno, versiones, dataset, resultados, casos omitidos y límites. No marcar un BL como aceptado si falta evidencia o existe un fallo bloqueante conocido.
- Aplicar la definición de terminado (DoD) de `IMPLEMENTATION_PLAN.md` §12 y no confundir compilar con terminar.

## 7. Protocolo obligatorio de cierre de sesión

1. Actualizar el estado del backlog solo en las filas afectadas.
2. Dejar evidencia referenciada (ruta o artefacto protegido), sin duplicar informes completos en el handoff.
3. Refrescar `docs/development/HANDOFF.md` con: fecha, agente/sesión, BL o etapa, rama y último commit relevante, estado del working tree, objetivo, completado verificable, pendientes/bloqueos/riesgos, pruebas y evidencia, siguiente acción concreta y referencias/autorizaciones.
4. Declarar si los cambios quedaron sin commit. No incluir en el propio handoff el SHA del commit que todavía lo contiene.
5. Mantener el handoff libre de secretos y datos reales.

## 8. Cuándo detenerse y pedir autorización

Detener el paso afectado y solicitar autorización específica antes de:

- cambiar arquitectura, alcance, modelo de datos o una decisión aprobada;
- crear o contratar recursos, generar costos o ejecutar pruebas pagadas;
- manipular datos reales, de pacientes o de clientes;
- realizar acciones destructivas, borrados, migraciones remotas o despliegues;
- modificar el repositorio del laboratorio;
- introducir una dependencia o un componente no previsto.

Un bloqueo no autoriza a improvisar una solución alternativa: conservar el trabajo reproducible, describir qué se intentó, el error saneado, la hipótesis y la siguiente prueba mínima.

## 9. Referencias operativas

- Protocolo de agentes y handoff: `docs/design/IMPLEMENTATION_PLAN.md` §5.
- Ciclo de implementación y DoD: `docs/design/IMPLEMENTATION_PLAN.md` §12.
- Convenciones y guía para agentes: `docs/design/PROJECT_STRUCTURE.md` §12.
- Estado actual del trabajo: `docs/development/HANDOFF.md`.
