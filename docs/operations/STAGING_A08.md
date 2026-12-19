# BL-A08 · Ejecución durable en staging

**19 de diciembre de 2026 · Codex · D-03 aprobada · BL-A08 en curso**. El responsable autorizó integrar la infraestructura real de A08 tras la fase local. Esta evidencia corresponde únicamente a staging y datos sintéticos. Complementa el [registro de staging](STAGING_A01.md) y la [prueba local](../validation/BL-A08_LOCAL.md).

## Inventario inicial de D-03 (v10)

| Recurso | Configuración verificada |
|---|---|
| Proyecto | `gradia-chat-staging`, Gradia Labs |
| Supabase | Migración `20261219000001_m05_dispatch_revision.sql` aplicada sola con `npm run migrate:local` y el archivo de entorno de staging. Ledger 8 → 9. Sin reseed. Nadie entre anon, authenticated, service_role y gradia_runtime tenía UPDATE sobre los dos contadores nuevos ni EXECUTE sobre la función de incremento. |
| Cloud Run | `gradia-chat-backend`, us-east5, revisión `gradia-chat-backend-00013-gij`, 100 % del tráfico. Imagen `backend:v10`, digest `sha256:93fa1025441207716aa00105612aab8b9005e2c3bdfd3581f69d043438602315`. Despliegue inicial sin tráfico con etiqueta temporal, retirada al promover. Se conservaron las referencias de secretos y los límites del servicio. |
| Tasks | API habilitada. Cola `gradia-a08-channel` en us-east4. 2 despachos/s, 1 concurrente, 3 intentos, esperas de 5 a 60 s. Log de operaciones al 100 % durante esta etapa sintética. |
| Scheduler | API habilitada. Trabajo HTTP `gradia-a08-sweep` en us-east4 cada minuto UTC. POST con plazo de 45 s, sin reintentos adicionales. Permanece activo aunque el asistente esté deshabilitado. |
| IAM | `gradia-chat-run` tiene `roles/cloudtasks.enqueuer` solo en la cola y `roles/iam.serviceAccountUser` en `gradia-a08-delivery`. Se comprobaron ambas políticas. `gradia-a08-sweep` es la identidad separada del programador. Sin claves descargadas. |

### Límites del entorno

`A08_CHANNEL_MODE=staging-synthetic` habilita [el adaptador de staging](../../apps/backend/src/application/staging-channel.ts) en el servicio y proyecto Supabase configurados. Solo autoriza el contacto `synthetic-d03-staging` de la cuenta sintética de Alfa. Se usan modelos deterministas y una función que devuelve un acuse sintético y emite `channel_task.synthetic_receipt`. El estado `accepted` de estas dos respuestas solo acredita esa simulación. No se invocó Zernio ni un modelo de pago. Los secretos Zernio ya estaban vinculados en la revisión anterior `00012-pzf`. La conexión y el asistente de Alfa se activaron durante la prueba y se verificaron de nuevo en `disabled` y `false` al cerrar. Los cuatro mensajes se conservan para inspección en la bandeja.

[El transporte](../../apps/backend/src/infrastructure/google-channel-transport.ts) usa la [identidad de Cloud Run](https://cloud.google.com/run/docs/securing/service-identity) y [CreateTask](https://cloud.google.com/tasks/docs/reference/rest/v2/projects.locations.queues.tasks/create). Las tareas incluyen destino opaco y trabajo, con deadline 55 s. El servicio HTTP es público. Cada ruta interna comprueba el JWT de Google mediante JWKS, firma RS256, emisor, vigencia, audiencia exacta de su URL y sujeto numérico de la cuenta correspondiente. Se declaró como dependencia directa `jose` 6.3.1, ya presente en el lockfile. Al recrear cuentas se deben revalidar los sujetos. No usar la configuración sintética para habilitar clientes reales.

## Evidencia reproducible

- En local, `npm test` 64/64 y `npm run test:integration` 79/79. `npm run typecheck`, `npm run build` y build Docker correctos. Los tests de JWT usan claves efímeras y los de publicación sustituyen HTTP.
- En la revisión sin tráfico y en la URL del servicio, GET health y webhook 200. Los POST internos con credenciales inválidas devolvieron 403. Regresión API con `.tmp/verify-staging.mjs` local, 401 sin sesión, acceso de los dos administradores, restricciones del operador y del administrador de plataforma correctas.
- Las primeras dos firmas de prueba se rechazaron con 403. Al aplicar al valor de la firma la misma normalización de espacios del secreto que el backend, el POST sintético firmado respondió 200 y repetir el mismo evento devolvió 200 con `duplicate: true`. Ningún secreto se registró en evidencias. A las 21:48:29 UTC se publicó la tarea real, a las 21:48:32 se generó respuesta y a las 21:48:33 se confirmó el acuse simulado.
- Para simular pérdida entre commit y publicación, se ejecutó localmente el servicio de recepción con un evento sintético distinto y cliente TLS de gradia_runtime contra staging. Se inyectó una excepción en `afterCommit`. PostgreSQL mostró el trabajo pendiente con cero intentos. El barrido real de las 21:50:06 UTC lo publicó sin intervención, y a las 21:50:09 terminó el despacho simulado. Es una inyección de fallo en la frontera de publicación, no un reinicio real de Cloud Run.
- En PostgreSQL, dos `process_turn` y dos `send_message` terminaron en `done`, cada uno con un intento. El historial de la API devolvió 200 y secuencias 1–4 a Alfa, 404 a Beta. Una instantánea posterior de pg_stat_activity mostró 3 conexiones del runtime, 0 activas y 0 inactivas dentro de transacción. No mide el pico ni la saturación del pooler.
- Para comprobar la operación, consultar Cloud Logging por la revisión y los eventos `channel_task.published`, `channel_task.executed`, `channel_task.swept` y `channel_task.synthetic_receipt`. Revisar también `channel_task.publication_pending`, fallos de barrido, edad de los trabajos y reservas inciertas. Comparar el estado en Tasks y los intentos de Scheduler con las filas de PostgreSQL.

## Operación y reversión

Los recursos quedan activos y pueden generar cargos. Ver [estimación D-03](../decisions/D-03-ejecucion-durable.md). No se verificó saldo gratuito ni se configuraron alertas de facturación. El log completo de la cola y el tráfico interregional deben revisarse antes de subir volumen.

Para volver de v12 a v11 se puede dirigir el tráfico a `gradia-chat-backend-00015-lew` con autorización. Para revertir todo D-03, pausar primero el trabajo y la cola. Volver a asignar el 100 % del tráfico a `gradia-chat-backend-00012-pzf` conservando la migración aditiva. Verificar health, autenticación y recepción. Conservar los jobs y conciliar reservas inciertas antes de reanudar. Para repetir el despliegue usar el Dockerfile de backend, una etiqueta nueva, `gcloud run deploy` con `--no-traffic`, etiqueta temporal y `--update-env-vars A08_CHANNEL_MODE=staging-synthetic`. Mantener los demás parámetros del servicio. Validar las dos identidades antes de promover.

Quedan por probar reinicios efectivos, contención y límites de carga, presupuesto medido, aislamiento nativo y fencing bajo fallos remotos. El E2E de WhatsApp real continúa aplazado. A09 sigue fuera de esta autorización.

## Prueba acotada y revisión de cierre · 19 de diciembre de 2026

**Estado actual.** Backend v12, `gradia-chat-backend-00017-duy` al 100 % en us-east5. Digest del índice de imagen `sha256:c2aedb732740a147f4f3ce618ffa873be651f92ae753c6252950bdd49989ca62`. Misma cola, barrido, migraciones y límites. Modelos locales deterministas y acuse de salida simulado. Se restauraron los controles de Alfa a inactivos.

### Recuperación observada en staging

1. Con el servicio de recepción apuntando por TLS al staging sintético, se guardó una entrada sin publicar, se reclamó con un proceso Node de prueba independiente y se elevó RunFence. Se terminó ese proceso sin cierre de pools tras el commit a las 22:05:10 UTC. Se dejó correr el lease real de 60 s. No se mató el servicio compartido de Cloud Run ni se adelantaron relojes.
2. Durante la espera se enviaron cuatro POST firmados en paralelo al webhook de staging en un hilo. Tres eventos únicos y un replay, todos 200 en 1293–1744 ms. Las señales adelantadas quedaron sin efecto. El barrido 22:06:03 precedió al vencimiento 22:06:08. Scheduler y otro ejecutor en Cloud Run reclamaron automáticamente el turno a las 22:07:04. El fence del trabajo pasó de 1 a 2 y el del turno de 3 a 4. Siguieron 5, 6 y 7. El proceso que terminó no volvió a escribir.
3. Primer turno completado en 119,17 s desde la creación del trabajo. Los otros tres tardaron 89,62–94,91 s por la espera del primero. A las 22:07:14 los ocho trabajos estaban terminados. Solo la reclamación perdida requirió un segundo intento. Se verificaron correspondencias 5→9, 6→10, 7→11 y 8→12, una respuesta por turno y conversación liberada. Este tiempo incluye espera de recuperación y no estima latencia normal de IA.
4. Se tomaron 107 instantáneas de `pg_stat_activity` para gradia_runtime desde 22:05:20 hasta 22:07:14, aproximadamente cada 1,07 s. Máximo observado de tres conexiones, una ociosa dentro de transacción y cero esperando bloqueo. Al final no había ninguna ociosa dentro de transacción. La muestra empezó después de la caída y puede perder picos breves. No mide el límite de clientes de Supavisor. La cola conserva concurrencia 1. No extrapolar a múltiples negocios bajo carga.

### Hallazgos y decisión

- La API de bandeja ordenaba por el alias textual de la secuencia, por lo que una página de cuatro mensajes devolvía 6–9 en vez de 9–12. Reproducido y corregido en `403f9b4`, v11. Se verificaron las páginas 9–12, 5–8 y 1–4 con cursores 9, 5 y null.
- DM-T06. El evento se deduplicaba por ID de evento pero no se guardaba el identificador del mensaje. Reproducido y corregido en `f6aa2e8`, v12, usando el índice único existente por negocio, conexión y mensaje. Dos eventos con identificadores distintos para un mismo mensaje dieron 200 y el segundo fue duplicado. Hubo un solo turno y un despacho. La API final devolvió las secuencias 1 a 14 en orden para Alfa y 404 para Beta. Sin ID de mensaje solo se puede deduplicar por evento. No se reconstruyeron identificadores de datos antiguos.
- CE-T11–15, DM-T06–09 y AI-04 tienen evidencia combinada de [pruebas locales](../validation/BL-A08_LOCAL.md) y esta ejecución. La sustitución del ejecutor pausado y el rechazo de una escritura de memoria obsoleta siguen probados en local. Esta corrida remota demuestra recuperación tras caída, no la reanudación de un escritor vencido.
- CE-T24 y VAL-02/04/07 siguen parciales. Faltan carga sostenida de varios negocios, comprobación remota de escritor obsoleto, acceso directo al almacenamiento nativo, presupuesto medido y decisión definitiva del aislamiento. VAL-08 y contrato real del canal siguen aplazados. Las regresiones AI-01/02/03/05 se consolidan en A09. Mantener BL-A08 en curso y puerta A abierta. El inicio transversal de A09 depende de A01 y está autorizado.

Regresión final A08 en local. `npm test` 64/64, `npm run test:integration` 80/80, `npm run typecheck` y build Docker correctos.
