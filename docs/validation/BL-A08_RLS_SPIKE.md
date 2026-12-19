# BL-A08 · VAL-02 · Contexto de tenant en los adaptadores nativos

19 de diciembre de 2026 · Exploración local sobre ba52243 · Sin decisión de adopción

## Resultado

Es viable aplicar RLS a los hilos de Memory y los fragmentos de PgVector si cada conexión abre con un tenant fijo. La transacción de dominio actual no propaga ese contexto a las conexiones nativas. Activar políticas sin adaptar los pools dejaría operaciones legítimas sin acceso.

## Reproducción

Desde la raíz, con Supabase local ya provisionado y las dos URL de PostgreSQL locales en el archivo privado habitual, ejecutar en PowerShell:

```powershell
node_modules/.bin/tsx.cmd scripts/check/spike-native-rls.ts
node_modules/.bin/tsc.cmd --ignoreConfig --noEmit --target es2023 --module nodenext --strict --skipLibCheck --types node scripts/check/spike-native-rls.ts
```

Node 24.22.1, PostgreSQL 17.12 directo en 127.0.0.1:54322, pgvector 0.8.2, @mastra/pg 1.40.1 y @mastra/memory 1.44.0. Dos UUID aleatorios, hilos sintéticos y vectores artificiales de 1536 dimensiones. El script crea un esquema aleatorio con copias vacías de las estructuras de mastra_threads y knowledge_chunks y secuencia propia. Usa el administrador local solo para preparar y retirar el esquema. Las operaciones probadas usan gradia_runtime y app.current_tenant_id(). No se modifican las tablas del producto.

## Evidencia observada

| Caso | Resultado |
|---|---|
| Contexto al conectar mediante options en pg.Pool y pgPoolOptions en PgVector | Se obtuvo el UUID correspondiente en ambos adaptadores y se mantuvo al reemplazar conexiones. |
| Memory y PostgresStore con alcance de hilo | Cada tenant creó y modificó su memoria. La consulta del hilo ajeno devolvió null. Se rechazaron escrituras cruzadas e identificadores de hilo y recurso de tenants distintos. |
| PgVector con namespace compartido, sin filtro de tenant en query | Cada tenant vio solo su fragmento. El upsert cruzado y los metadatos inconsistentes fallaron. El borrado con filtro del otro tenant no afectó sus datos. |
| Sin contexto, incluso con set_config local en otra conexión | Los adaptadores no encontraron registros y rechazaron las escrituras. SQL directo confirmó 42501 en ambas tablas sin tenant y con tenant ajeno. |
| Reutilización SQL de una misma conexión física en cada pool | Alfa, Beta y Alfa con el mismo PID. Se restableció el contexto tras COMMIT y ROLLBACK. |
| Reutilización nativa concurrente | Ocho rondas de dos verificaciones simultáneas con pools separados por tenant, máximo una conexión por pool. |
| Limpieza y compilación | Esquema desechable retirado, cero esquemas de prueba restantes. TypeScript estricto del script correcto. |

## Qué falta decidir

Las políticas experimentales comparan los segmentos de tenant en id y resourceId para hilos y en vector_id y metadata.tenantId para vectores. No son una migración. El contexto debe provenir del servidor. El mismo rol puede establecer el parámetro de sesión, por lo que este mecanismo protege ante errores de consulta dentro del contexto correcto y no garantiza aislamiento frente a una identidad de backend comprometida.

La reutilización dinámica en una conexión se verificó con SQL explícito. No se demostró que las llamadas de alto nivel compartan la transacción de la aplicación. No se probaron otras tablas de Mastra, rendimiento de recuperación, el pooler remoto, staging ni cambios de versión. No se ejecutaron Evals ni la suite general del producto.

Antes de adoptar, probar el modo de conexión real de staging y presupuestar conexiones con varios tenants activos. Comparar una caché acotada de pools por tenant con una alternativa que garantice transacción y conexión comunes. Evitar cambiar contexto de sesión en un pool compartido sin control del ciclo completo. Si no se adopta RLS, documentar y aprobar una protección equivalente antes de cerrar A08.
