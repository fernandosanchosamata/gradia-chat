# Diagnóstico y propuesta de Vertical Slice — gradIA chat

**Base verificada:** `main` en `8a31434`, con cambios locales sin commit: `docs/development/HANDOFF.md`, `docs/product/MVP_BACKLOG.md`, `docs/validation/BL-A09_DIAGNOSTICO_COMPONENTES_L03_L04.md` y `docs/validation/SENSES_ACCEPTANCE_REFERENCE.md`. Reejecuté `npm.cmd test` el 2026-12-23: **214/214 en 23 archivos**. No ejecuté integración, pagos, despliegues ni modificaciones de código. Este documento es diagnóstico y plan; no implementa ni modifica código.

**Referencia funcional:** `docs/validation/SENSES_ACCEPTANCE_REFERENCE.md` se toma como fuente canónica de escenarios e intención de negocio, no como especificación de arquitectura ni de frases literales.

---

## 1. Diagnóstico del estado actual

**Arquitectura real**

- Monorepo `apps/backend` (Hono, `pg` directo, Mastra Agent/Structured Output/Memory/PostgresStore, Cloud Tasks) y `apps/frontend` (React/Vite, Supabase Auth, solo `Inbox` y datos de sesión/configuración de lectura).
- Esquema `app` con RLS y `gradia_runtime`: identidad/tenants, asistentes, conexiones, catálogo, conocimiento, contactos, conversaciones, mensajes, turnos, `commercial_state`, `commercial_actions`, `channel_events`, `jobs`.
- Motor (`modules/conversation-engine`): intérprete semántico (JSON estricto) → catálogo/conocimiento/políticas → agente comercial con bloques `prose`/`quote` y tools `setCommercialSelection`/`recordPreference` → Response Composer → guardas → persistencia de mensaje pendiente y turno `awaiting_dispatch`. Memoria Mastra readOnly + historial efectivo (D-01/M2).
- Canal: webhook Zernio **solo texto** (`non_text_or_empty` se ignora; `messages.kind` solo admite `text`), dedupe durable por evento y `provider_message_id`, jobs durables con publicación Cloud Tasks, Send Gate con ventana 24 h, modo automático, suspensión y época/activación, y reconciliación `accepted/failed/uncertain/cancelled`.
- Staging: receipt y envío **sintéticos** (`A08_CHANNEL_MODE=staging-synthetic`: modelos deterministas, un contacto allowlist, `fetchImpl` falso). En ejecución real (`index.ts`) no se instancia ningún worker si no es ese modo; no existe resolución de credencial Zernio por conexión ni fábrica de modelos LLM reales en código de producción (solo helpers de test/A09).
- No existen módulos de adjuntos, handoff/tickets, notificaciones ni pagos: `modules/attachments`, `handoff`, `notifications`, `delivery` son `.gitkeep`.

**Capacidades comerciales hoy**: selección y preferencia por conversación, idempotencia por `effect_key`, estado durable. **No hay** cotizaciones, presentación registrada, aceptación, pagos, leads, comprobantes, citas, tickets, respuestas manuales ni horarios/medios de pago en configuración.

**A09 vigente**: Fase 1 del refactor (`a09.v19`, bloques comerciales) **Pendiente de validación**; lotes F1-L03/F1-L04 consumidos sin aprobación de calidad. Defectos confirmados sin corregir: contradicción instrucciones/composer sobre comunicar acciones aplicadas, búsqueda de catálogo literal (`paquetes` vs `paquete`), extracción de comparaciones y `catalogQuery:""` con límite 5, ranking de conocimiento sin scores en ledger, test de acción/estilo. Deuda conocida: regex/guardas heredadas y plantillas deterministas; no ampliarlas.

---

## 2. Matriz de funcionalidades

| Funcionalidad | Estado | Brecha / acción |
|---|---|---|
| Multitenancy, auth, roles, RLS | Existe (A01 aceptado) | Ninguna base; falta exponer permisos de CRM (tickets, pagos, configuración) |
| Configuración del asistente (6 secciones, capacidades, políticas, activación) | Existe (A02) | Faltan **configuración comercial estructurada**: medios de pago/titular, horarios y excepciones, vigencia de propuesta, datos requeridos, notificaciones, idioma/moneda ya parcial |
| Catálogo y consulta | Existe (A03) | Fallos A09 de búsqueda; falta snapshot/validación al presentar cotización |
| Conocimiento/RAG | Parcial (A04) | Registrar scores; corregir ranking/consulta (A09); cablear embeddings reales D-05 en runtime |
| Motor conversacional, memoria, historial M2, bloques y guardas | Parcial (A05, A09 Fase 1) | Validar Fase 1 con LLM real; corregir comunicación de acciones; no ampliar heurísticas |
| Control Plane comercial | Parcial (A06) | Solo selección/preferencia. Extender a propuestas, aceptación, pago, comprobantes y casos, reutilizando patrón `effect_key`/transacción/revalidación de turno |
| Conversaciones/mensajes/turnos y bandeja | Parcial (A07) | Falta estado del asistente y ventana WhatsApp, imágenes, respuesta manual, toma/devolución de control |
| Recepción Zernio | Parcial (A08) | Solo texto; sin medios; sin modo real; sin worker en producción fuera de `staging-synthetic` |
| Envío Zernio + Send Gate | Parcial (A08) | Existe adaptador y gate; falta transporte real por conexión/credencial y envío manual de operador |
| Ejecución durable/jobs | Parcial (A08 D-03) | Existe cola/barrido; falta generalizar transporte fuera de allowlist sintética y cerrar fencing/aislamiento |
| Tickets y derivación | **Nuevo** | Módulo `handoff`: ticket único activo, estados, toma, resolución, eventos |
| Notificaciones Resend | **Nuevo** | Módulo `notifications`: job idempotente `support:<ticketId>`, estados, sin revertir tickets; otros avisos postergados |
| Adjuntos y comprobantes | **Nuevo** | Módulo `attachments`: descarga/almacenamiento privado, dedupe, vínculo a mensaje y a pago; no OCR |
| Cotizaciones, pagos y aceptación | **Nuevo** | Entidades y servicios de dominio; tools finas; validación determinista de aceptación |
| Beneficiario vs contacto | **Nuevo** | Entidad de beneficiario/episodio comercial; cambio de paciente bloquea propuesta anterior |
| Pipeline comercial | **Nuevo** | Proyección de lectura desde entidades; sin fuente duplicada |
| Revisión de comprobantes, verificación de pago, cita | **Nuevo** | Acciones manuales CRM con responsable; el LLM nunca verifica ni confirma |
| Trazabilidad por conversación/turno | Parcial | Hay logs y `commercial_actions`; falta traza durable por turno (intenciones, tools, resultados, docs, scores, latencia/tokens) y vista |
| Toma/devolución de control, modo manual | Parcial (esquema existe) | Faltan endpoints/servicios/UI y envío manual en Send Gate |
| Horarios administrativos | **Nuevo** | Configuración estructurada + tool de consulta determinista |
| Seguridad/crisis y opt-in promocional | Parcial (señal semántica) | Procedimiento y ticket safety en alcance mínimo; sin campañas ni seguimiento |
| Frontend: configuración mínima, pipeline, tickets, traza | **Nuevo** | Reutilizar shell, auth, API client y bandeja existentes |
| Seguimiento automático, aviso ventana, watchdog, campañas, OCR, CRM completo, constructor visual | **Postergado** | No implementar en el slice |

---

## 3. Dependencias

```
Decisión de alcance/DS + proveedor LLM real + autorización staging
  └─ S0 Canal real mínimo (modelo real, Zernio real por conexión, allowlist, bandeja)
        ├─ S1 Config comercial + casos/beneficiario + propuesta/aceptación/pago
        │     └─ S2 Adjuntos/comprobante + revisión/verificación + cita + pipeline
        ├─ S3 Tickets + handoff/safety + control manual + Resend + UI tickets
        └─ S4 Traza por turno + vista diagnóstico
A09 correcciones bloqueantes (catálogo, comparaciones, conocimiento, acciones)
  └─ necesario antes de S1 para calidad conversacional (puede ir en paralelo a S0 técnico)
```

Dependencias finas: tickets necesitan conversaciones y notificaciones; pipeline necesita propuesta/pago/comprobante/revisión/cita; control manual necesita Send Gate extendido; trazabilidad se alimenta del motor existente y de las nuevas tools.

---

## 4. Cambios propuestos al orden del backlog

1. **Mantener A01 Aceptado**; mantener A02–A07 como están, sin declarar cierres prematuros.
2. **A08 primero en modo real**: convertir la integración real de WhatsApp en la prioridad inmediata, antes de completar más Evals o CRM. Sus condiciones de cierre (fencing/aislamiento nativo) siguen pendientes, pero no deben bloquear la primera prueba controlada con allowlist.
3. **Nuevo entregable transversal `BL-VS` (Vertical Slice CRM operativo)** que adelanta partes de B01 (control manual), B02 (tickets), B03 (imágenes), C05 parcial (bandeja), C06 parcial (conexión/ventana), C07 (correo de tickets) y un dominio comercial de pagos/comprobantes/cita que hoy no está en el backlog. **Requiere decisión explícita de alcance y modelo de datos** (AGENTS §8) porque el backlog actual excluye gestión de pagos y embutido comercial.
4. **A09** no se cierra: sus hallazgos se reordenan como bloqueantes de calidad para S1 (comunicación de acciones, búsqueda de catálogo, comparaciones, conocimiento). No introducir nuevas guardas lingüísticas.
5. **B y C restantes** se reordenan así: B01→B03→B02→B04→B05 (los tres primeros adelantados en `BL-VS`), C01–C07 posteriores salvo C07 correo de tickets y la configuración mínima necesaria, que se adelantan dentro de `BL-VS`.

---

## 5. Vertical Slice incremental

**S0 — Canal real mínimo (sin CRM nuevo)**
- Fábrica de modelos reales (semántica, comercial, embeddings) configurable por entorno/secreto, con presupuesto y fallback determinista solo para pruebas.
- Transporte de canal real por conexión (credencial referenciada en servidor, no en BD ni frontend), publicación de tareas real en Cloud Tasks y worker activo en Cloud Run.
- Activación controlada por allowlist de cuenta/contacto y por `assistant.enabled`.
- Recepción/salida de texto real, dedupe, ventana, logs; bandeja existente muestra la conversación real.
- Deploy solo en staging tras autorización.

**S1 — Núcleo comercial y propuesta**
- Configuración comercial estructurada (medios de pago, horarios/excepciones, vigencia de propuesta, datos requeridos, idioma/moneda).
- Caso comercial por conversación + beneficiario separado del contacto.
- Servicios de dominio para propuesta (crear/reutilizar/vigencia/snapshot), presentación registrada (`presented_message_id`/`presented_at`), aceptación, pago pendiente y lead/registro derivado; todo idempotente por turno/efecto.
- Tools Mastra finas: consultar horarios, presentar propuesta, aceptar propuesta, registrar datos de contacto/beneficiario, consultar estado. La aceptación se valida en dominio con señal explícita del turno, propuesta vigente y beneficiario correcto; el LLM no ejecuta cobros ni confirmaciones.
- Pipeline por proyección + API/UI mínima.

**S2 — Comprobantes y cierre comercial manual**
- Ingesta de imagen/documento entrante en webhook/aplicación independiente de la interpretación; almacenamiento privado, dedupe, tamaño/tipo, URL firmada.
- Comprobante asociado a pago pendiente o huérfano; estado `pending_review`; nunca pago verificado.
- Acciones CRM manuales: iniciar revisión (responsable), verificar pago (checkbox + responsable + referencia), asociar huérfano, registrar cita verificada (fecha/hora/zona) con borrador de mensaje. Sin envío automático.
- Pipeline: interesado → propuesta presentada → comprobante recibido → en verificación → confirmado.

**S3 — Atención humana**
- Tickets durables con un activo por conversación, categorías configurables (incl. `safety`, `billing`, `continuation`, `other`), estados abiertos/en atención/resueltos, resumen, teléfono, eventos.
- Herramientas/servicio de derivación y regla determinista de seguridad (no dependiente solo del LLM).
- Control manual: endpoints para tomar/devolver control, pausar/detener despacho pendiente, enviar texto manual con origen `operator`, reabrir; ventana WhatsApp respetada.
- Resend para `support:<ticketId>` idempotente; fallo no revierte ticket; estados `pending/sending/sent/failed/unknown/not_configured/skipped`.

**S4 — Trazabilidad y configuración mínima**
- Traza durable por turno y conversación: mensaje entrante, resultado semántico, tools y resultados, ofertas/docs/scores, respuesta final, latencia/tokens/costo disponibles, errores y entrega.
- Vista de diagnóstico por conversación y pantalla de configuración mínima (canal, capacidades, catálogo, políticas comerciales, horarios, idioma/moneda, medios de pago, notificaciones).

**Fuera del slice**: seguimiento automático, aviso `window` por cron, watchdog, campañas, OCR, CRM completo, constructor visual.

---

## 6. Entidades, servicios y tools

**Reutilizar tal cual**: `identity` (actor/permisos/tenant), `assistant-config` (extender, no duplicar), `catalog-service`, `knowledge-service`, `conversation-service/repository` (extender DTO, no duplicar), `commercial-control` como patrón de autorización/transacción/effect key, `channels/zernio-adapter` + `send-gate` + `channel-job-repository` (extender), `jobs` y transporte Cloud Tasks, `Inbox` y `api/client`.

**Extender**
- `app.contacts` (nombre, preferencias de comunicación básicas), `app.conversations` (caso activo, modo/control), `app.messages` (tipo/adjunto, envío operador), `app.turns` (traza), `commercial_state` (selección/preferencia y referencia a propuesta vigente si se decide, o derivarla).
- Configuración del asistente/tenant: nuevas secciones/entidades para horarios, medios de pago, políticas comerciales y notificaciones, con validación estricta y sin exponer secretos.

**Nuevas entidades (propuesta sujeta a aprobación)**
- `commercial_cases`: caso/episodio por conversación y beneficiario; conserva contacto; bloquea propuestas previas al cambiar beneficiario.
- `service_recipients`: beneficiario (propio, hijo, otro) y relación; sin lógica específica de Senses.
- `commercial_quotes`: snapshot de ítem/variante, importe/adelanto/saldo/moneda, estado `draft/active/accepted/superseded/expired`, `presented_at`, `presented_message_id`, `expires_at`, `effect_key`.
- `commercial_payments`: solicitud pendiente vinculada a quote, importe/moneda, estado `pending_proof/under_review/verified/rejected`, `effect_key`.
- `attachments` y `commercial_receipts` (+ `receipt_issues`/revisión): vínculo a mensaje y a pago nullable, dedupe, `pending_review`, revisor.
- `commercial_reviews` (inicio/cierre de revisión) y `appointments` (coordinación/confirmación manual, fecha/hora/zona, responsable).
- `tickets` + `ticket_events`; `notification_jobs` + intentos; `turn_traces` (o JSONB controlado por turno, decidir).

**Servicios de dominio**: `quote-service`, `payment-service`, `receipt-service` (ingesta y asociación), `case/beneficiary-service`, `appointment-service`, `tickets-service`, `notifications-service`, `hours-service`, `trace-service`. Cada regla una vez; rutas HTTP traducen/delegan; repositorios sin HTTP/LLM.

**Tools Mastra (finas, contexto fijado por servidor)**: `searchCatalog`/`searchKnowledge` (si se exponen como tools, reutilizando servicios), `getBusinessHours`, `presentQuote`, `acceptQuote` (valida en dominio), `getCommercialState`, `updateBeneficiaryOrContact`, `requestHumanHandoff`/`requestCallback`, `requestAdministrativeReview`. **Sin tools** para verificar pago, confirmar cita, eliminar tickets, cambiar tenant o saltar permisos. La recepción de comprobante no depende de tool del LLM.

**Pipeline**: sin tabla de etapas; proyección SQL/servicio desde quote/payment/receipt/review/appointment/ticket.

---

## 7. Pantallas mínimas

1. **Conversaciones** (extender `Inbox`): lista/historial, imágenes y comprobantes con URL firmada, estado del asistente (automático/manual/suspendido), ventana WhatsApp, caja de respuesta manual, tomar/devolver control, indicador de ticket.
2. **Pipeline**: lista paginada con etapa derivada y búsqueda básica si se habilita; tarjeta con propuesta, pago, comprobante y cita; acciones: abrir comprobante, iniciar revisión, verificar pago (responsable + confirmación), asociar comprobante huérfano, registrar fecha/hora/zona y confirmación, borrador de mensaje.
3. **Tickets**: lista y detalle, estados abierto/en atención/resuelto, enlace a conversación, resumen/contexto, asignación y confirmación de atención, resolución; sin envío automático al resolver.
4. **Trazabilidad**: por conversación/turno: entrante, intención/facts, tools y resultados, ofertas/docs/scores, respuesta, latencia/tokens/costo, errores/entrega; acceso restringido y sin secretos.
5. **Configuración mínima**: canal y activación, capacidades/políticas del asistente, catálogo (lectura inicial basta si se carga por seed), horarios y excepciones, medios de pago, vigencia de propuesta, destinatarios/remitente de notificaciones sin mostrar secretos.

---

## 8. Plan de pruebas de aceptación

Usar las conversaciones Senses como **intención funcional**, no como frases ni flujos literales; importes/servicios se toman del catálogo vigente configurado para el tenant de prueba, no de los valores históricos del documento. Fuente: `docs/validation/SENSES_ACCEPTANCE_REFERENCE.md`.

| ID | Escenario genérico | Origen Senses | Efectos observables |
|---|---|---|---|
| VS-01 | Primera atención hasta comprobante | cl-primera-comprobante | 1 propuesta, 1 pago pendiente, 1 beneficiario/contacto coherentes, 1 comprobante `pending_review`, etapa Comprobante recibido, sin verificación |
| VS-02 | Retorno/continuidad con servicio previo | retorno-chat-explicar-adelanto, R4 | Estado de continuidad configurado; oferta de sesión/llamada; sin pago hasta aceptación; ticket solo si se pide |
| VS-03 | "Sí" ambiguo vs aceptación explícita | aceptacion-explicita, si-a-informacion, primera-consulta-doble-confirmacion | Un "sí" a información/dudas/contacto no crea pago ni propuesta; aceptación explícita crea exactamente 1 pago y 1 registro |
| VS-04 | Repetición e idempotencia | pe-reinicio-edad, 4.9 | Reutiliza propuesta y pago; sin duplicados de propuesta/pago/lead/comprobante |
| VS-05 | Propuesta vencida/reemplazada | 4.4, incidente-1 | Propuesta nueva vigente; la anterior no aceptable ni mostrada como vigente |
| VS-06 | Contacto, beneficiario y corrección | apellido-tras-adelanto, 4.1, 4.6 | Cambio de beneficiario abre caso nuevo y bloquea propuesta previa; corrección de nombre no cambia beneficiario |
| VS-07 | Comprobante huérfano y titular distinto | 4.18 | Huérfano visible y asociable sin crear pago; titular distinto queda pendiente de revisión humana |
| VS-08 | Verificación y cita manual | §5.2, 4.8 | Iniciar revisión cambia etapa a En verificación; verificar pago exige responsable y checkbox; cita confirmada exige pago verificado + coordinación con fecha/hora/zona; ninguna acción envía mensajes automáticamente |
| VS-09 | Atención humana y tickets | solicitud-humana, R4-B, 4.14, 4.15 | 1 ticket activo por conversación; repetición reutiliza y amplía; categorías `safety`/`billing`/`continuation`/`other`; `safety` prevalece y bloquea cotización; teléfono guardado en ticket de llamada |
| VS-10 | Avisos de soporte | Nota R, §5.3 | Aviso `support:<ticketId>` idempotente si hay configuración; estado `not_configured` sin bloquear ticket; fallo de correo no borra ni revierte ticket; aceptar propuesta y recibir comprobante no genera correo |
| VS-11 | Toma de control y respuesta manual | §6, R4-B turno 7 | Operador toma control durante/antes de generación, respuesta automática pendiente se cancela, respuesta manual respeta ventana y origen `operator`, devolución de control conserva historial; conversación en atención humana no compite con el bot |
| VS-12 | Persistencia tras reinicio | 4.5 | Propuesta, caso, beneficiario, pago, comprobante, ticket y modo sobreviven reinicio; no se duplican tarjetas ni efectos |
| VS-13 | Aislamiento entre tenants | RNF, A01 | Dos negocios con catálogo, configuración, notificaciones y conversaciones distintas; ninguna API, archivo privado, ticket, comprobante ni traza cruza tenant |
| VS-14 | Seguridad y preferencias | 4.14 | Frase de crisis → ticket `safety`, bloqueo comercial y opt-in promocional desactivado; baja/alta promocional solo actualizan preferencia con evidencia; no ampliar detección heurística en este slice |
| VS-15 | Horarios administrativos | horario-administrativo, pregunta-especifica | Respuesta determinista desde configuración (semanal, modalidad, excepciones por fecha); sin inventar disponibilidad ni crear propuesta |
| VS-16 | Catálogo y conocimiento (A09) | L03/L04 | Singular/plural recupera oferta; comparación trae ambas familias; requisitos de atención virtual recuperan el documento correcto y registran scores; acción aplicada se comunica sin contradicción de instrucciones |
| VS-17 | Comprobantes concurrentes y duplicados | 1.2, 4.18, AI-04 | Webhook repetido no duplica mensaje ni comprobante; dos imágenes iguales no crean dos comprobantes; imagen sin texto no se pierde ni se interpreta por LLM |
| VS-18 | Degradación de configuración | Nota R, §5.3 | Sin `RESEND_API_KEY`/destinatarios el ticket sigue en panel con aviso `not_configured`; sin medios de pago configurados no se inventan datos de pago |

**Criterios transversales derivados del documento**
- Un "sí" solo autoriza la pregunta pendiente; las preguntas de destinatario, visita, dudas y contacto no crean pago.
- Aceptación exige propuesta vigente, beneficiario actual y señal explícita; crea exactamente un pago pendiente y un registro; repetir no duplica.
- Comprobante recibido ≠ pago verificado ≠ cita confirmada; el asistente nunca verifica ni confirma.
- Paciente/beneficiario y contacto son distintos; cambio de beneficiario abre caso nuevo y bloquea propuestas previas.
- Ticket único activo; no se crea ticket por gestiones comerciales normales; `support` es idempotente y no pausa; solo avisos `commercial` pausarían (fuera de alcance).
- La etapa **Propuesta presentada** se deriva de la propuesta persistida (`presented_at`/`presented_message_id`), nunca de texto literal en mensajes.
- **No usar importes, servicios ni condiciones históricas del documento Senses** (S/ 80, Yape 900 000 000, etc.) como fixtures de aceptación: parametrizar con la configuración vigente del tenant de prueba. La conversación Senses se adapta como escenario genérico de cualquier negocio configurado.

**Pruebas deterministas e integración por fase**
- S0: webhook real firmado con transporte simulado en local + prueba manual controlada en staging; dedupe, allowlist, envío real con número de prueba autorizado; contrato de ventana.
- S1: unitarias de dominio (idempotencia por `effect_key`, vigencia de propuesta, cambio de beneficiario, transacciones); integración de conversación con LLM simulado y con catálogo/configuración real local.
- S2: ingesta de archivo independiente del motor, dedupe, RLS/storage privado, acciones de revisión y verificación con autorización por rol.
- S3: concurrencia ticket/mensaje, cancelación de envío pendiente al tomar control, Resend fallido/ambiguo sin duplicar, transición a `in_progress` y bloqueo del bot.
- S4: traza completa por turno sin secretos ni intrusión de datos clínicos; E2E de navegador y retrospectiva con el documento como checklist.

---

## 9. Riesgos arquitectónicos y decisiones pendientes

1. **Cambio de alcance y modelo de datos.** El Vertical Slice introduce pagos, comprobantes, citas, pipeline y tickets parcialmente fuera del MVP original (que excluye gestión de pagos y automatización de comprobantes). Requiere aprobación explícita de alcance, entidades y migraciones (AGENTS §8) antes de implementar.
2. **Límite de lo automatizado.** El LLM interpreta y solicita tools; el dominio valida y persiste. Riesgo de derivar a estados rígidos o frases literales al replicar Senses: prohibido. La aceptación y seguridad deben apoyarse en señales semánticas + invariantes de dominio, no en un FSM de conversación.
3. **Proveedor LLM real y costos.** Hoy no hay fábrica de modelos reales en runtime; solo deterministas y helpers de test. Decidir proveedor/modelo para semántica y comercial, presupuesto y política de fallos antes de S0. D-05 (embeddings OpenRouter) está validada en evaluación, no cableada en producción.
4. **Canal real Zernio.** `staging-channel.ts` es una allowlist sintética hardcodeada. Generalizar el transporte sin abrir envíos a clientes reales exige decisión sobre resolución de credenciales por conexión (Secret Manager), activación por allowlist y condiciones de ventana; sin autorización no activar pacientes reales.
5. **Fencing/aislamiento nativo de A08.** Las condiciones de cierre de A08 (dos workers, lease expirada, aislamiento de `app_mastra`/`app_vectors`) siguen abiertas; la primera conversación real puede hacerse en modo controlado, pero el riesgo de escritura nativa concurrente debe aceptarse explícitamente o cerrarse antes del piloto.
6. **Adjuntos y privacidad.** Decidir almacenamiento privado (Supabase Storage/bucket privado), cifrado, URL firmadas, retención y borrado (RNF); no exponer comprobantes por API pública ni al superadministrador. Sin OCR en el slice.
7. **Single source of truth del pipeline.** Evitar tablas de etapa/lead duplicadas; derivar de propuesta/pago/comprobante/revisión/cita. Decidir si `commercial_state` conserva selección/preferencia y si el caso comercial vive por conversación o por episodio; el cambio de beneficiario debe crear episodio nuevo sin perder contacto.
8. **Tickets y pausa del bot.** El documento dice que un ticket abierto no pausa necesariamente y que falta UI de `in_progress`; B02 original habla de suspensión automática. Decidir: ¿`open` permite respuesta automática y `in_progress` la bloquea? ¿La toma de control manual es explícita? Evitar dos mecanismos de pausa contradictorios.
9. **Seguridad/crisis determinista.** No depender solo de la tool del LLM para crear ticket `safety`; definir regla protegida y si `protected_suspension`/modo manual se activan; acordar procedimiento con negocio antes de pacientes reales.
10. **Configuración First y generalidad.** No modelar "hijo", "retorno" o "llamada" como lógica del core: resolverlos como configuración de capacidades/instrucciones del tenant y entidades genéricas (beneficiario, atención previa configurable, opción de llamada). Revisar cómo se expresa "returning/external care" sin contaminar el motor.
11. **Calidad conversacional A09.** Los defectos confirmados (comunicación de acciones, búsqueda plural, comparaciones, conocimiento) son bloqueantes para que el primer recorrido real se vea correcto; corregirlos sin nuevas heurísticas y sin gastar en Evals antes de decidir.
12. **Observabilidad y datos clínicos.** La traza puede exponer información sensible; restringir por rol, no guardar secretos y decidir retención. Registrar scores de conocimiento para cerrar L03-12.
13. **Resend y destinatarios.** Requiere configuración autorizada (remitente, destinatarios, API key) y decisión de no bloquear tickets por fallos; no implementar avisos `window`/`commercial`/`health` todavía.
14. **Deriva de documentación.** `HANDOFF.md`/`MVP_BACKLOG.md` tienen cambios locales sin commit y los nuevos documentos de referencia/diagnóstico están untracked; consolidar y versionar solo con autorización.

---

## 10. Camino más corto a la primera conversación real por WhatsApp

**Objetivo medible:** un número/contacto de prueba autorizado escribe a un número de staging; el webhook real de Zernio se verifica y deduplica; se ejecuta el motor con un LLM real; la respuesta se envía por Zernio; la conversación aparece en la bandeja; repetir el webhook no duplica; el asistente solo responde a la allowlist.

**Pasos mínimos (S0), en orden**
1. **Decisiones y autorización**: aprobar alcance S0, proveedor/modelo LLM real y presupuesto, cuenta/número Zernio de prueba, allowlist de contactos, uso de staging y habilitación de despliegue.
2. **Fábrica de modelos reales en backend**: adaptador de modelos de chat (semántica/comercial) + embeddings OpenRouter reales, con claves en Secret Manager y sin exponerlas; modelos deterministas quedan solo para tests.
3. **Transporte real por conexión**: sustituir la allowlist sintética por resolución de conexión activa (tenant/account/conversation/credencial referenciada) con allowlist explícita de contactos/negocio; publicar tareas reales en Cloud Tasks y atender `/internal/channel` en Cloud Run.
4. **Recepción Zernio real**: configurar webhook y secreto, verificar firma, activar conexión/assistant solo durante la prueba; comprobar dedupe por evento y mensaje y ventana de 24 h; mantener el check de `assistant.enabled`.
5. **Bandeja**: con la existente basta para observar mensajes reales y estados de entrega (sin desarrollar aún pipeline/tickets).
6. **Staging**: aplicar solo las migraciones ya existentes pendientes de coordinar si hicieran falta (p. ej. `20261222000001` si se despliega `a09.v19`), desplegar backend con nuevas variables/secretos y verificar health, JWT, webhook y envío real con datos sintéticos de prueba.
7. **Cierre de la prueba**: evidencia de recepción, turno, respuesta aceptada, dedupe y aislamiento; apagar assistant/conexión al terminar y conservar trazas saneadas.

**Lo que puede adelantarse sin decisión previa**: diagnóstico (este documento), diseño detallado de entidades/migraciones, correcciones deterministas acordadas de A09 que no cambian arquitectura, y preparación de pruebas locales con modelos simulados.

**Lo que requiere decisión previa**: todo lo que añade entidades/migraciones (propuestas, pagos, comprobantes, tickets), cualquier costo de LLM, transporte Zernio real, almacenamiento de archivos, Resend, y cualquier despliegue o activación en staging/producción.

**Nota de estado del repositorio al cierre de este análisis:** sin cambios de código ni migraciones; `HANDOFF.md` y `MVP_BACKLOG.md` siguen modificados localmente y `SENSES_ACCEPTANCE_REFERENCE.md` / `BL-A09_DIAGNOSTICO_COMPONENTES_L03_L04.md` sin commit.


