# D-01 — Historial efectivo del motor: M2 aprobada

- **Fecha:** 2026-12-17
- **Estado:** Aprobada por el responsable del producto
- **Ámbito:** Conversation Engine / Mastra Memory (A05/A07/A08), derivada del spike VAL-04/T03
- **Evidencia:** `docs/validation/VAL-04_MEMORY_SPIKE.md`, `apps/backend/src/tests/integration/memory-effective-history.integration.test.ts`

## Decisión

Se aprueba **M2: contexto efectivo explícito + Working Memory nativa**.

1. El historial efectivo se construye desde los mensajes de dominio del tenant y la conversación (`received` y `accepted`), con orden por secuencia/`createdAt` y corte causal. Los candidatos `blocked`, `failed` o `uncertain` no forman parte del contexto comunicado.
2. La aplicación pasa ese historial explícitamente al agente en cada generación.
3. Toda generación debe usar `lastMessages: false` y `readOnly: true` para no releer el historial nativo contaminado ni autopersistir la entrada o el candidato antes de las guardas.
4. La Working Memory sigue siendo la nativa de Mastra (`scope: thread`, `PostgresStore`, `agentManaged: false`), validada por la aplicación con Zod antes de invocar `updateWorkingMemory`.
5. No se construye un sistema de memoria paralelo ni se usa M1 (`saveMessages` + `lastMessages`) como fuente del historial efectivo.

## Motivo

El spike VAL-04 mostró que `Agent.generate` persiste por defecto entrada y candidato antes de que la aplicación aplique guardas. M1 puede reintroducir candidatos contaminados si el almacenamiento nativo ya los contiene y puede duplicar el mensaje actual en replay. M2 superó las invariantes probadas: exclusión de candidatos no comunicados y de contaminación nativa, mensaje actual una sola vez, orden y aceptación tardía, autoría de operadores humanos, replay determinista, reinicio y aislamiento entre tenants.

## Obligaciones y pendientes

- La coordinación concurrente de Working Memory no la resuelve Mastra de forma nativa en scope `thread`: no hay CAS/fencing. Antes de A05/A08 debe definirse e implementarse la exclusión por conversación o mecanismo equivalente y probar un escritor obsoleto y dos instancias. El advisory lock del spike es solo evidencia de viabilidad.
- En A05 debe verificarse con el proveedor real el renderizado de mensajes `assistant` consecutivos y la separación de autoría humana.
- VAL-04 permanece `Pendiente` hasta cerrar la exclusión concurrente de WM y la comprobación con proveedor real; esta decisión no implica aceptación completa de VAL-04.

## Nota de implementación local (BL-A05, 2026-12-17)

- El motor local usa M2: el historial efectivo se pasa explícitamente al agente y cada generación comercial usa `Agent.generate` con `lastMessages: false` y `readOnly: true`; la Working Memory se conserva en Mastra Memory/PostgresStore en scope `thread`.
- La actualización de Working Memory se valida con Zod y se aplica bajo advisory lock por conversación con relectura para no perder correcciones concurrentes; la prueba entre procesos desplegados y el fencing completo siguen pendientes antes de A08.
- Las pruebas locales usan modelos deterministas de Mastra (sin red ni costo); la calidad y verificación con proveedor real quedan pendientes de autorización/Evals.
