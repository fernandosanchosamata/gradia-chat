# BL-A08 · Aislamiento de memoria y vectores durante las pruebas sintéticas

**19 de diciembre de 2026 · Decisión provisional autorizada por el responsable**

Se conserva la investigación sobre RLS, se refuerza el aislamiento actual y se continúa con el desarrollo del motor. La decisión definitiva se tomará con pruebas de carga y seguridad más representativas. Siguen vigentes RNF-SEC-02, RNF-QUA-07 y las condiciones de cierre de BL-A08.

## Alcance

- Mantener RLS y permisos actuales de las tablas propias. No activar RLS en las tablas nativas de Mastra y PgVector en esta fase. No introducir pools dedicados por tenant.
- Preservar el [experimento local](../validation/BL-A08_RLS_SPIKE.md) y su [script](../../scripts/check/spike-native-rls.ts). El contexto fijo por pool funcionó en PostgreSQL local. La transacción de la aplicación no transmitió su contexto a las conexiones independientes.
- Trabajar exclusivamente con datos sintéticos. Esta decisión no autoriza iniciar A09, usar datos reales ni cerrar VAL-02.

## Controles aplicados

La fila de conversación y el turno bajo RLS determinan la identidad autorizada. Antes de abrir memoria se contrasta el contacto, la conexión, el asistente, el mensaje entrante y las claves de hilo y recurso. También se valida la identidad que devuelve el almacén nativo, incluida la proyección de ofertas. Los identificadores de memoria se construyen en un único módulo.

El adaptador vectorial exige identificadores válidos y conserva los filtros por tenant. En recuperación, el ID vectorial debe coincidir con tenant, documento, revisión y posición. El servicio recupera el documento vigente bajo RLS y reconstruye sus fragmentos con el mismo procedimiento que la indexación. Descarta diferencias de título o texto. Esto incrementa el trabajo de lectura y fragmentación por búsqueda. Medirlo antes de escalar y reindexar si se cambia el algoritmo de fragmentación.

Una prueba estática detecta imports nativos y accesos directos habituales fuera de los módulos previstos. Es un control de regresión. El rol del backend conserva permisos directos sobre tablas nativas y un acceso SQL fuera de estos caminos podría omitir las comprobaciones. La equivalencia frente a ese riesgo sigue pendiente.

## Evidencia local

Node 24.22.1, PostgreSQL 17.12 local, pgvector 0.8.2, datos sintéticos Alfa/Beta, modelos y embeddings deterministas.

- `npm test` pasó 62/62 pruebas unitarias y de contrato. Incluye respuestas de memoria con identidad incorrecta simuladas y la revisión estática de fronteras.
- `npm run test:integration` pasó 74/74 pruebas de integración y seguridad. Se usaron hilos y documentos locales, dos tenants con el mismo identificador de contacto externo y resultados alterados de un índice local mediante un doble de consulta. Los intentos con identidades cruzadas no crearon hilos ni respuestas. Se descartaron ID, tenant, título y contenido vectoriales inconsistentes. El borrado con otro tenant no retiró el documento de la búsqueda.
- `npm run typecheck` y `npm run build` pasaron para backend y frontend. La prueba estática nueva también pasó TypeScript por separado. Sin migraciones, cambios de roles, llamadas pagadas o despliegues.

## Revisión antes de cerrar A08 o habilitar datos reales

1. Probar aislamiento en lecturas, escrituras, borrados y operaciones concurrentes, incluyendo contexto ausente, fallos parciales, reinicios y reutilización de conexiones. Probar por separado el riesgo de acceso directo con el rol del backend.
2. Medir conexiones activas, ociosas y en espera, latencia p95, CPU, memoria y errores con varios tenants y distintas cantidades de documentos. Comparar con el experimento de RLS bajo los límites y la modalidad real del pooler. Revisar el ciclo de vida de los pools por instancia y ejecutor.
3. Exigir cero accesos cruzados, revisar cualquier ruta que omita las comprobaciones y documentar una protección equivalente verificable o adoptar una barrera adicional aprobada. Conservar abierta la condición de cierre si la evidencia es insuficiente. Obtener la decisión definitiva del responsable antes del piloto.
