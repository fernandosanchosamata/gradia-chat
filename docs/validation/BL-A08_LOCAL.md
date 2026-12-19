# BL-A08 · Ejecución local de turnos y despacho

**19 de diciembre de 2026 · Codex · main sobre dfc5456 · En curso**

Alcance de RF-CON-04, RF-WA-01 a 06 (automático), BF-06/07/11/12, RNF-QUA-06 y RNF-SEC-01/04/05. Evidencia parcial para VAL-02/04/07/08 y D-01 M2. La prueba remota y las Evals se aplazaron por indicación del responsable.

## Cómo reproducir

Usar los datos sintéticos Alfa y Beta del entorno local ya provisionado con ocho migraciones, catálogo, conocimiento y PostgresStore. Node 24.22.1, npm 11.19.1, PostgreSQL 17.12 y pgvector 0.8.2. Desde la raíz, ejecutar `npm test` y `npm run test:integration` en serie. La segunda orden incluye las pruebas de seguridad y evita paralelismo entre archivos que cambian la misma configuración sintética.

- 60/60 unitarias y de contrato. 72/72 de integración y seguridad en ocho archivos. `npm run test:val04` repitió 11/11 de memoria incluidas en la suite. `npm run typecheck` pasó para backend y frontend.
- `npm run build` produjo el servidor y el módulo `apps/backend/dist/application/channel-worker.js`. Se comprobó la importación de `createChannelWorker` sin iniciar red ni un bucle de consumo.
- La prueba de webhook usa Hono en proceso, HMAC de prueba, dos instancias del ejecutor, pools independientes, Mastra Agent, Memory y PostgreSQL locales. Sustituye el LLM y los embeddings por modelos deterministas y el transporte HTTP de salida por una función local. La firma del proveedor y la entrega a un dispositivo siguen sin probarse.

## Recorrido y límites

1. La recepción crea evento, mensaje, turno y trabajo en una transacción. Cada invocación de `runNext()` intenta ejecutar un trabajo de una conversación externa de prueba configurada por el servidor. El ejecutor usa la fila de conversación y `SKIP LOCKED`, respeta el orden local de entrada y prioriza el despacho pendiente sobre el siguiente turno. No consume trabajos de indexación.
2. Turno y trabajo se reclaman juntos. Lease fijo de 60 segundos sin renovación automática. Si vence se recupera con un fence mayor. Los errores transitorios del motor tienen hasta tres intentos con espera de dos y cuatro segundos. La inferencia ocurre fuera de transacciones. La respuesta y el trabajo de despacho se confirman juntos. Un turno ya terminado se reconoce al recuperar el trabajo, sin volver a generarlo.
3. El bloqueo de conversación serializa reclamación, escritura de memoria y finalización. Las referencias candidatas permanecen en metadatos del hilo nativo, separadas de Working Memory. La proyección se repite al despachar, conciliar y antes del siguiente turno. Solo las ofertas de mensajes aceptados avanzan la secuencia de referencias. El almacén nativo usa otra conexión. Aún falta demostrar el caso de pérdida de la conexión que mantiene el bloqueo durante una escritura nativa en vuelo.
4. El Send Gate reserva `sending` antes del intento. Comprueba cuenta y conversación permitidas, tenant, conexión, modo, suspensión, revisiones, activación, fence, vigencia de fuentes y fecha del evento firmado. Aplica un margen conservador de un minuto dentro de 24 horas. Mantiene bloqueada la fila de activación durante el inicio y la respuesta HTTP, con timeout de cinco segundos. Falta validar el costo de contención y la coordinación con cambios concurrentes de conexión y fuentes.
5. Una respuesta HTTP satisfactoria se registra como aceptación del proveedor. Rechazos 400/401/403/404/422 se tratan como fallo y otros resultados ambiguos como inciertos. Esta clasificación local requiere contraste con el contrato real. Si se recupera una reserva interrumpida se exige conciliación, sin repetir el POST. `reconcile` recibe un resultado ya comprobado por el llamador interno. No consulta automáticamente al proveedor ni garantiza exactamente una entrega externa.

## Casos verificados

- `zernio-webhook.integration.test.ts` prueba replay, dos entradas rápidas, exclusión de dos ejecutores, recuperación tras expiración, rechazo del cierre obsoleto, aceptación, timeout, conciliación idempotente, desactivación, barrera de activación con NOWAIT, rechazo HTTP, reserva interrumpida, ventana vencida y límite de reintentos con fallo transitorio inducido.
- `conversation-engine.integration.test.ts` prueba un turno reclamado por otro pool, rechazo de memoria y respuesta obsoletas, referencias pendientes, fallidas, canceladas e inciertas, «el segundo» sin listado comunicado, aceptación tardía y orden de listados. Incluye regresiones de memoria, catálogo y conocimiento.

## Condiciones de cierre pendientes

- VAL-02. En PostgreSQL local, consultar `pg_class.relrowsecurity` y `has_table_privilege` para `app_mastra.mastra_threads` y `app_vectors.knowledge_chunks` mostró RLS desactivada y permisos SELECT/UPDATE para `gradia_runtime`. El rol `authenticated` carece de SELECT. Es evidencia de permisos, no una prueba de filtración por la API. Antes de cambiar políticas o roles, validar cómo propagar el contexto por cada conexión nativa y aprobar el mecanismo. Probar lectura y escritura cruzadas con dos tenants sintéticos y reutilización de pools.
- VAL-07 y D-03. El módulo queda invocable por el proceso que se autorice. El servidor HTTP no lo despierta. Comparar transporte con recuperación de trabajos persistidos frente a un consumidor persistente, con presupuesto y pruebas de reinicio antes de desplegar.
- VAL-08. Quedan pendientes la validación real del contrato Zernio y el recorrido remoto en bandeja. No se realizaron despliegues, cambios de esquema, pruebas pagadas, cargas de Senses ni A09. El cierre de la puerta A sigue condicionado a las pruebas y revisión correspondientes.
