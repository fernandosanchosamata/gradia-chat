# Validación VAL-04 / T03 — Spike de historial efectivo y Working Memory

- **Fecha:** 2026-12-17
- **Agente / sesión:** OpenCode — implementación local de BL-A01 y spike focalizado VAL-04
- **Alcance:** reproducir el riesgo RT-01 del smoke, comparar M1 y M2 con Mastra Memory/PostgresStore reales y modelo/canal falsos, y evaluar Working Memory nativa (validación, correcciones, concurrencia y escritor obsoleto).
- **Estado de la validación:** evidencia local parcial. El historial efectivo queda recomendado con **M2**; la exclusión de escritores obsoletos de Working Memory requiere coordinación de aplicación y no se declara cerrada aquí. No se construyó un sistema de memoria paralelo.

## 1. Entorno, componentes y costo

| Elemento | Detalle |
|---|---|
| Node / npm | `v24.22.1` / `11.19.1` |
| PostgreSQL local | `17.12` (Supabase local autorizado) |
| Esquema del spike | `gradia_val04_spike`, creado y eliminado por la prueba; verificado sin remanentes al finalizar |
| Rol runtime del spike | Rol no propietario de `gradia_runtime`: `rolsuper=false`, `rolbypassrls=false`, con `USAGE` del esquema y DML sobre tablas/secuencias del spike |
| Mastra fijado | `@mastra/core@1.89.0`, `@mastra/memory@1.44.0`, `@mastra/pg@1.40.1` |
| Componentes reales | PostgreSQL local, `Memory`, `Agent`, `PostgresStore`, `saveMessages`, `recall`, `updateWorkingMemory`, `mergeWorkingMemory`, Working Memory en scope `thread` y `resource` |
| Componentes sustituidos (etiquetados) | Modelo LLM con `MastraLanguageModelV2Mock` (sin red); canal de mensajería con funciones sintéticas de dominio y estados `received`/`accepted`/`blocked`/`failed`/`uncertain` |
| Costo | 0 APIs pagadas; solo cómputo local |

Comando ejecutado:

```bash
npm run test:val04
```

Resultado: **11/11 tests aprobados** (~7 s), archivo `apps/backend/src/tests/integration/memory-effective-history.integration.test.ts`. El esquema aislado se elimina en `afterAll`; no se tocó el esquema de producto `app` ni el repositorio `mastra-whatsapp-poc`. Tras la ejecución se verificó que no quedaran los esquemas `gradia_val04_spike` ni `spike_val04` (este último, residuo sintético de probes exploratorios previos, fue eliminado).

## 2. APIs nativas observadas en las versiones fijadas

| API / opción | Comportamiento verificado |
|---|---|
| `Agent.generate(input, { memory: { thread, resource, options } })` | Con la configuración por defecto persiste entrada y respuesta generada en `mastra_messages` antes de que la aplicación aplique guardas. Reproduce RT-01. |
| `options.readOnly: true` | Evita que `generate()` persista mensajes nuevos; no impide leer historial nativo existente ni borra filas ya guardadas. |
| `options.lastMessages: false` | Desactiva la lectura del historial nativo para el prompt. Con `lastMessages: 20` se releen mensajes nativos almacenados, incluso contaminados. |
| `Memory.saveMessages({ messages })` | Upsert transaccional por `id` en PostgreSQL; admite IDs de dominio estables, conserva `createdAt` en conflicto, reemplaza contenido/rol sin duplicar y ordena por `createdAt` en `recall`. |
| `Memory.recall({ threadId, resourceId, perPage })` | Devuelve los mensajes persistidos del hilo; conserva `content.metadata` (autoría, operador, secuencia). |
| `Memory.updateWorkingMemory(...)` | Escribe el valor **sin validar el schema Zod**; almacena incluso JSON inválido. La validación debe hacerla la aplicación antes de invocar la API. |
| `Memory.mergeWorkingMemory(...)` | Solo disponible en Working Memory con scope `resource` y `schema`; en scope `thread` lanza error. En `resource` fusiona atómicamente campos distintos, pero un valor obsoleto del mismo campo gana por último escritor (no hay CAS). |
| `Memory.supportsAtomicWorkingMemoryMerge()` | Devuelve `true` con `PostgresStore`; no implica control de versión para un mismo campo ni scope `thread`. |
| Prompt de Working Memory | Con `agentManaged: false` y `readOnly: true` se inyecta `<working_memory_data>` con instrucción `READ-ONLY`. |
| Renderizado de mensajes | Mastra fusiona mensajes consecutivos con rol `assistant` (incluidos operadores humanos proyectados) en una misma entrada del prompt con varias partes de texto; el orden de las partes se conserva y la etiqueta de autoría debe hacerla explícita la aplicación. |

## 3. Casos ejecutados y resultado

| Caso requerido | Evidencia en la prueba | Resultado |
|---|---|---|
| Candidato bloqueado tras `generate` | Test 1: `generate` por defecto persiste `CANDIDATO-BLOQUEADO-NO-ENVIAR`; `recall` lo muestra. | Riesgo RT-01 reproducido. |
| M1 con `readOnly` y proyección explícita | Test 2: `generate` con `readOnly: true` no deja mensajes; `saveMessages` con IDs estables, replay repetido, actualización por ID, orden de aceptación tardía y recuperación con nuevo pool/store/Memory tras reinicio. | La proyección nativa funciona, pero depende de disciplina estricta y no aísla contaminación previa. |
| Contaminación nativa y M1 `lastMessages` | Test 1: tras persistir un candidato bloqueado, un turno posterior M1 con `lastMessages: 20` lo vuelve a incluir en el prompt. | M1 no satisface por sí solo «evitar/aislar candidatos automáticos». |
| Duplicación del mensaje actual en M1 | Test 3: si el inbound ya fue proyectado y se pasa como input con `lastMessages`, aparece dos veces en el prompt. | Riesgo de replay/partial commit en M1. |
| M2 con contexto explícito | Test 4: `lastMessages: false`, `readOnly: true`, historial efectivo explícito + Working Memory nativa. Excluye candidato bloqueado, envío fallido, envío incierto, candidato nuevo no aceptado y contaminante nativo almacenado. | M2 cumple las invariantes de historial probadas. |
| Mensaje humano y dos operadores | Test 5: mensajes de `human_operator` con `operatorId` se proyectan como rol `assistant` con etiqueta `[Operador humano op-N]`, nunca como `system`; `saveMessages` conserva metadata de autoría y operador. | Autoría preservada en contexto y metadata. |
| Aceptación tardía y corte causal | Test 6: mensaje `uncertain` excluido en el turno 1; al aceptarse tarde con secuencia anterior se inserta en el orden correcto; mensaje posterior al corte no entra antes de tiempo; replay produce el mismo prompt. | Orden y corte causal deterministas en M2. |
| Fallo/incertidumbre de envío | Test 4: estados `failed` y `uncertain` no entran en el historial efectivo ni se persisten en el turno M2. | Cumple la separación entre generación, envío y comunicación. |
| Reinicio | Test 2 (M1) y Test 7 (M2): nuevo pool/store/Memory sobre el mismo esquema recupera mensajes proyectados en M1 y Working Memory nativa en M2; M2 no requiere historial nativo y mantiene 0 mensajes nativos. | Persistencia y recuperación verificadas localmente. |
| Validación de Working Memory y correcciones | Test 8: `updateWorkingMemory` acepta JSON inválido; la aplicación valida con Zod estricto, aplica corrección y eliminación preservando otros campos; `mergeWorkingMemory` en scope `thread` falla como se espera. | La validación debe estar en la aplicación; las correcciones persisten. |
| Dos operadores y escritor obsoleto | Test 9: `mergeWorkingMemory` resource conserva campos concurrentes pero permite sobrescritura obsoleta del mismo campo; `updateWorkingMemory` en thread no tiene CAS y un escritor obsoleto sobrescribe la corrección. Test 10: un coordinador de aplicación con advisory lock de PostgreSQL por conversación serializa leer-validar-escribir entre dos operadores y rechaza un escritor obsoleto si verifica la versión esperada dentro del lock. | Mastra nativo no aporta CAS/fencing para WM; el lock de aplicación es una base mínima feasible pero no está implementado en producto. |
| Dos tenants con identificadores externos coincidentes | Test 11: hilos `${tenantId}:${externalConversationId}` con el mismo ID externo; mensajes nativos y WM de Alpha y Beta no se cruzan en `recall` ni en prompts M2. | Aislamiento por identificador compuesto verificado en el spike. |

## 4. Decisión recomendada

1. **D-01 / historial efectivo:** elegir **M2** (contexto efectivo explícito + Working Memory nativa) para A05/A07, sin crear una segunda memoria:
   - el historial efectivo se selecciona desde el dominio (`received`/`accepted`, orden por secuencia/`createdAt`, corte causal) y se pasa explícitamente al agente;
   - `lastMessages: false` y `readOnly: true` son obligatorios en cada generación para no releer contaminantes ni autopersistir candidatos;
   - Working Memory se conserva con la API nativa (`updateWorkingMemory`, scope `thread`, `agentManaged: false`) y validación Zod de la aplicación.
   - M1 no se elige: aunque `saveMessages` es idempotente, ordena aceptación tardía y recupera tras reinicio, con `lastMessages` no aísla filas contaminadas y puede duplicar el mensaje actual en replay.
2. **Working Memory y concurrencia:** Mastra no ofrece comparación-y-swap ni fencing entre procesos para scope `thread`. Antes de A05/A07/A08 debe definirse en el motor de turnos la coordinación de aplicación (por ejemplo, exclusión por conversación con advisory lock y verificación de lease/versión antes de escribir) y probar dos instancias/escritor vencido. El helper con advisory lock del Test 10 es solo evidencia de viabilidad del spike; no es código de producto ni sustituye la decisión de diseño.
3. **Renderizado:** al proyectar mensajes humanos y posibles respuestas consecutivas, la aplicación debe conservar etiquetas de autoría claras y verificar con el proveedor real (en A05) que la fusión de mensajes `assistant` consecutivos no pierda separación ni atribución.
4. **Estado de VAL-04:** no se declara validación completa hasta aprobar D-01 e implementar/probar la exclusión de Working Memory. La validación local del historial con M2 y de la WM con coordinación propuesta queda registrada para revisión; no se requiere AR-10 si se mantiene la memoria nativa y se añade coordinación de aplicación.

## 5. Límites y pruebas omitidas

- Modelo y canal son sustitutos deterministas; no se probó calidad conversacional ni entrega real por WhatsApp/Zernio.
- La prueba de concurrencia usa conexiones PostgreSQL y promesas locales; no es una prueba entre dos procesos desplegados ni con lease durable (VAL-07).
- No se ejecutaron Evals con LLM, pruebas de carga, navegador E2E, despliegue ni staging remoto; no se autorizaron recursos pagos.
- No se probó retención, borrado, backup/restore ni datos reales (VAL-11); todo dato es sintético.
- El esquema nativo de Mastra del spike es aislado y se elimina al finalizar; este resultado no valida permisos de objetos nativos en producción más allá del esquema del spike.

## 6. Reproducción y evidencia relacionada

- Test: `apps/backend/src/tests/integration/memory-effective-history.integration.test.ts`
- Script: `npm run test:val04` (requiere `.env.local` y pila local autorizada)
- Suite relacionada ejecutada en el cierre: `npm run test:integration` → 20 tests aprobados (9 de seguridad A01 + 11 de VAL-04).
- Estado, autorizaciones y pendientes: `docs/development/HANDOFF.md`.
- Revisión técnica base: `docs/validation/TECHNICAL_REVIEW.md`.
