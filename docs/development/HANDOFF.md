# Handoff de desarrollo — gradIA chat

- **Actualizado:** 2026-12-18
- **Agente / sesión:** OpenCode — sesión correctiva de BL-A05 y BL-A06 tras revisión técnica (commits locales, sin push ni despliegue)
- **Etapa / BL actual:** BL-A05 (correcciones M2/historial/fencing de Working Memory) y BL-A06 (Control Plane comercial básico y durable)
- **Rama y último commit relevante:** `main` · commits de la sesión publicados en `origin/main`: `dee67ad` (`fix(a05): corrige M2, historial efectivo y validación de turno`), `b677db3` (`feat(a06): añade persistencia y servicio del Control Plane comercial`), `72aa8fb` (`feat(a06): integra Control Plane comercial y corrige referencias y guardas del motor`) y `1b50c45` (`docs(a05,a06): actualiza estado, backlog y condiciones de cierre A08`); esta actualización de estado se publica en el commit de documentación que contiene este handoff
- **Estado del working tree:** limpio; commits publicados en `origin/main`; staging permanece en BL-A05 con imagen `backend:v5` construida antes de la sesión correctiva, sin la migración de A06 y sin estas correcciones
- **Estado del trabajo:** BL-A01 `Aceptado`; D-01 aprobada como M2 e implementada en A05 con corrección local verificada; BL-A02/A03/A04 `Pendiente de validación` (backends en staging; efectos con A05/A06/A08 pendientes de validar); BL-A05 `Pendiente de validación` (versionado en `e172508`, backend `v5` verificado en staging, correcciones locales pendientes de commit/staging; faltan revisión del responsable, LLM real y Evals); BL-A06 `Pendiente de validación` (implementado y probado en local con modelos deterministas; faltan revisión, staging, LLM real y Evals); BL-A07 no iniciado

## Objetivo de la sesión

Resolver los hallazgos confirmados en la revisión de BL-A05/A06 sin cambiar la arquitectura ni ampliar el alcance del MVP:

1. Aplicar `readOnly: true` en Mastra Memory (D-01) para no autopersistir mensajes candidatos.
2. Corregir la recuperación del historial efectivo para obtener los 50 mensajes más recientes en orden ascendente.
3. Revalidar turno/fence/lease antes de escribir Working Memory; dejar documentada la condición de cierre y pruebas del fencing completo que corresponde a A08.
4. Guardar en `recentOfferRefs` solo ofertas efectivamente comunicadas en la respuesta y en su orden.
5. Verificar correspondencia oferta/importe/moneda en la guarda de precios.

No implementar GitHub Actions, no iniciar BL-A07, no modificar `mastra-whatsapp-poc`, no desplegar ni ejecutar Evals pagadas/LLM reales/datos reales.

## Completado y estado verificable

- **BL-A05 versionado y publicado:** commit `e172508` en `main`, sincronizado con `origin/main`. Staging verificado el 2026-12-18 con imagen `backend:v5`, revisión `gradia-chat-backend-00007-wfp`, ledger remoto con seis migraciones (M01–M04, sin `20261217000007_m04_commercial_control.sql`), tablas nativas `app_mastra` y `app_vectors.knowledge_chunks` presentes, health `200` en URL nueva y legacy y frontend `200`. **Esa imagen `v5` no incluye las correcciones locales de esta sesión correctiva.**
- **Migración A06 creada y aplicada solo en local:** `supabase/migrations/20261217000007_m04_commercial_control.sql` añade `app.commercial_state` y `app.commercial_actions` con claves/FK compuestas por tenant, checks de estados, códigos y `effect_key`, triggers de `updated_at`, RLS por tenant, grants acotados a `gradia_runtime` y `gradia_provisioner`, y revocación de roles Data API (`anon`, `authenticated`, `service_role`). Aplicada en local; el ledger local tiene las siete versiones. No editar una migración ya registrada por checksum.
- **Control Plane comercial A06:** `commercial-control/commercial-contracts.ts`, `commercial-repository.ts`, `commercial-service.ts`, tools Mastra finas `setCommercialSelection`/`recordPreference`, integración en el motor y guardas de confirmación respaldadas por el ledger. En esta sesión se extrajo la validación de turno a `validateAuthorizedTurnRepository` en `conversations/conversation-repository.ts` y la usan tanto el Control Plane comercial como la actualización de Working Memory.
- **Correcciones de la sesión correctiva:**
  - **M2 / `readOnly`:** `conversation-engine/native-memory.ts` incluye `readOnly: true` en `CONVERSATION_MEMORY_OPTIONS` y en las opciones de `createConversationMemory`. La prueba de integración verifica que `app_mastra.mastra_messages` queda vacío tras un turno; D-01 se cumple ahora en la generación comercial.
  - **Historial efectivo:** `getEffectiveHistoryRepository` selecciona primero los 50 mensajes elegibles más recientes (`order by seq desc limit 50` en subconsulta) y los devuelve en orden ascendente numérico (`order by recent.seq asc`). Prueba con 56 mensajes previos verifica que devuelve `7..56` y no los más antiguos.
  - **Working Memory y fencing parcial:** `updateWorkingMemoryLocked` adquiere el advisory lock, abre transacción, fija contexto de tenant, ejecuta `validateAuthorizedTurnRepository` (`for update of c` sobre la conversación) y solo entonces relee/escribe la Working Memory nativa con validación Zod. Si el turno, fence, lease, modo, suspensión, epochs o configuración ya no son válidos, no escribe WM ni mensaje; el motor devuelve `failed` retryable para `turn_lease_expired` o `skipped` para otros códigos de autorización. Prueba con lease expirada durante la generación verifica que no se muta WM ni se crea salida.
  - **Referencias contextuales:** `deriveCommunicatedOfferRefs` en `working-memory.ts` conserva solo ofertas cuya denominación pública aparece en la respuesta candidata, en orden de aparición y sin asignar nombres duplicados ambiguos. `engine.ts` reemplaza `recentOfferRefs` solo con esas ofertas. Pruebas unitarias e integración cubren subconjunto, orden y lista vacía; se actualizaron expectativas previas que guardaban todo el resultado de catálogo.
  - **Validación de precios:** `output-guard.ts` recibe `allowedPrices` con `{offerName, currency, amount}`; asocia cada mención de precio a la oferta más cercana en su segmento y exige coincidencia de importe y moneda normalizada (`PEN`/`S/`/`soles`, `USD`/`$`/`dólares`). Bloquea precio mal emparejado, moneda incorrecta o ausente. Hay pruebas unitarias y de integración con importe de otra oferta y moneda cambiada.
- **Pruebas añadidas/actualizadas:**
  - `apps/backend/src/tests/unit/conversation-engine.test.ts`: helper de ofertas comunicadas (subconjunto/orden/límite) y guardas de precio con correspondencia oferta–importe–moneda.
  - `apps/backend/src/tests/unit/commercial-control.test.ts`: fixture actualizado a `allowedPrices`.
  - `apps/backend/src/tests/integration/conversation-engine.integration.test.ts`: **20 pruebas** (antes 16), incluidas `readOnly` sin mensajes nativos, historial de 50 recientes, lease expirada sin sobrescribir WM, `recentOfferRefs` solo comunicadas y escenarios de precio mal emparejado/moneda incorrecta.
- **Documentación actualizada al cierre:** este `HANDOFF.md`, `docs/product/MVP_BACKLOG.md` (BL-A05/BL-A06 y condiciones de cierre A08) y `docs/validation/TECHNICAL_REVIEW.md` (notas de evidencia y pendientes). `AGENTS.md`, `README.md`, `docs/operations/STAGING_A01.md` ya reflejan el estado de A05/A06 en commits publicados en `origin/main` y staging `v5`; no se modificó staging.

## Pendiente / bloqueos / riesgos

- **Aceptación de BL-A05 y BL-A06:** ninguna se declara `Aceptado`. BL-A05 espera revisión del responsable, proveedor LLM real y Evals; BL-A06 espera revisión, staging (migración 07 e imagen corregida), LLM real/Evals y validación de efectos con A07/A08. Las pruebas locales usan `MastraLanguageModelV2Mock` y embeddings deterministas: son dobles etiquetados y no acreditan calidad LLM real.
- **Git y despliegue:** los cambios de A06 y de la sesión correctiva están publicados en `origin/main` en los commits `dee67ad`, `b677db3`, `72aa8fb`, `1b50c45` y el commit de documentación que contiene este handoff, sin despliegue. Staging sigue en A05/imagen `v5` anterior a las correcciones; la migración 07 y `app.commercial_*` no existen en remoto. No desplegar sin autorización posterior.
- **Alcance de A06:** solo selección/preferencia autorizadas y ledger durable. No hay tickets, derivación efectiva, correo, compra, pago, reserva, cita ni notificación; las confirmaciones de esos efectos se bloquean.
- **Fencing completo — pendiente dependiente de A08 (condición de cierre):** la corrección actual rechaza al escritor cuyo lease ya expiró al llegar a la escritura de WM, pero la escritura nativa de Mastra ocurre en una conexión separada y no existe todavía una escritura condicional/CAS atómica con el fence; además `savePendingResponse`/`finishTurnRepository` no están protegidos por fence/lease en todos los caminos. **Condición de cierre A08:** demostrar con dos instancias/pools y reclamación de lease que un worker vencido no puede escribir Working Memory, insertar respuesta ni finalizar/despachar un turno tras ser reemplazado; resolver la carrera entre validación y escritura nativa (fence/CAS compatible, cancelación efectiva o reconciliación validada) y definir comportamiento de lease renovado/recuperado. **Pruebas necesarias:** integrar dos workers/pools concurrentes, expirar lease, reclamar el turno con un worker nuevo, intentar escritura/finalización desde el worker viejo y verificar que no sobrescribe WM ni duplica salida; probar reintento tras fallo, turno recuperado y ausencia de deadlocks; ejecutar `test:integration` y una prueba desplegada equivalente. Referencias: D-01 obligaciones, `CE` fencing, VAL-04 y VAL-07.
- **Aislamiento nativo — pendiente dependiente de A08/producción:** `app_vectors` y `app_mastra` no tienen RLS propia porque los pools nativos no propagan `app.tenant_id`; se compensan con filtro de tenant, revalidación relacional y roles Data API sin acceso. **Condición de cierre A08:** definir y verificar un mecanismo soportado de aislamiento por tenant para las tablas nativas o una compensación equivalente aprobada, con pruebas de lectura/escritura cruzada entre dos tenants y roles sin acceso directo. Referencias: VAL-02, V-03, MD-V02.
- **Grounding de precios:** la guarda determinista ya verifica oferta/importe/moneda en los patrones cubiertos; siguen pendientes la validación con LLM real/Evals, frases ambiguas/múltiples precios por segmento y recomposición. VAL-05 sigue `Pendiente`.
- **D-05 real:** proveedor/modelo/dimensión de embeddings reales y calibración semántica siguen pendientes antes de A09/piloto.
- **Otros pendientes:** A02/A03/A04 siguen pendientes de validar efectos con A05/A06/A08; VAL-01/02/03/04/05/06/07/08/09/10/11 permanecen `Pendiente` en sus puertas; no se ejecutaron Evals pagadas, LLM real, E2E de navegador, carga, Zernio/WhatsApp real, backup/restore ni migraciones remotas de A06.
- **Laboratorio:** `mastra-whatsapp-poc` no fue modificado por esta sesión.

## Pruebas y evidencia

Entorno: Node `v24.22.1`, npm `11.19.1`, PostgreSQL local `17.12`, Supabase local, pgvector `0.8.2`; modelos semántico/comercial deterministas (`MastraLanguageModelV2Mock`) sin red; costo de APIs: 0.

- `npm run migrate:local` — migración `20261217000007_m04_commercial_control.sql` aplicada previamente en local; ledger local con 7 versiones; no se reaplicó ni se aplicó en remoto.
- `npm test` — **54/54** pruebas unitarias/contrato aprobadas en 10 archivos (2 pruebas nuevas respecto a la sesión anterior).
- `npm run typecheck` — backend y frontend correctos.
- `npm run test:integration` — **58/58** pruebas aprobadas en 6 archivos (A01 9 + VAL-04 11 + A02 6 + A03 5 + A04 7 + A05/A06 20); ejecución con `--no-file-parallelism`.
- `npm run test:val04` — **11/11** aprobadas.
- `npm run build` — backend y frontend aprobados.
- `npm audit --audit-level=moderate` — **0 vulnerabilidades**.
- `docker build -f apps/backend/Dockerfile -t gradia-chat-backend:a06-corrective-check .` — build local de producción aprobado; no se publicó ni desplegó.
- Verificación remota de staging (solo lectura, sesión previa a las correcciones): `backend:v5`, revisión `gradia-chat-backend-00007-wfp`, health `200`, ledger con 6 versiones sin migración 07, `app_mastra` presente y `app.commercial_*` ausente. No se redesplegó.
- Pruebas omitidas: Evals con LLM/juez real pagado, calidad conversacional/grounding con proveedor real, E2E con navegador, carga y concurrencia multiproceso desplegada, Zernio/WhatsApp real, retención/borrado/backup-restore y staging de A06/correcciones A05.

## Siguiente acción concreta

Revisar los commits de BL-A06 y de la sesión correctiva A05/A06 ya publicados en `origin/main`; decidir si se autoriza la actualización de staging con la migración `20261217000007_m04_commercial_control.sql` e imagen siguiente (`v6`). No desplegar A06/correcciones, no ejecutar Evals pagadas/LLM reales, no implementar GitHub Actions y no iniciar BL-A07 ni provisionar recursos nuevos sin autorización explícita. Mantener las condiciones de cierre A08 de fencing y aislamiento nativo documentadas y probarlas antes de A08.

## Referencias y autorizaciones

- `docs/product/MVP_BACKLOG.md` BL-A05/BL-A06/BL-A08; `docs/product/FUNCTIONAL_REQUIREMENTS.md` RF-ENG-01–11, RF-COM-01–04; `docs/design/DATA_MODEL.md` §9.4 y M04; `docs/design/CONVERSATION_ENGINE_DESIGN.md` §§10–13; `docs/design/PROJECT_STRUCTURE.md` módulos `commercial-control`/`conversation-engine`.
- `docs/decisions/D-01-historial-efectivo-m2.md`; `docs/validation/TECHNICAL_REVIEW.md`; `docs/operations/STAGING_A01.md`.
- **Autorización vigente:** el responsable autorizó la sesión correctiva local de BL-A05/A06, su separación en cuatro commits locales y el push a `origin/main`. **No** se autorizó despliegue en staging/producción, LLM/APIs pagadas, Evals pagadas, datos reales, GitHub Actions, inicio de BL-A07, recursos nuevos ni modificación de `mastra-whatsapp-poc`.
- **Puerta siguiente:** revisión de BL-A05/BL-A06 corregidos y decisión sobre staging de A06, proveedor LLM real y Evals.
