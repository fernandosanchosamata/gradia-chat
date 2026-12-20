# D-05 · Embeddings reales en la evaluación local A09

20 de diciembre de 2026 · Aprobada y verificada para datos sintéticos en local. El piloto y el despliegue remoto siguen pendientes.

## Elección

El responsable autorizó `openai/text-embedding-3-small` mediante OpenRouter, con un máximo de USD 0,10 incluido en los USD 2 de A09. Usamos 1536 dimensiones, distancia coseno, PgVector nativo de Mastra y HNSW. Se conserva la estrategia de [A04](D-05-embeddings-locales-a04.md) para la suite sin red y los entornos que todavía no han migrado. No se añadió ninguna dependencia ni se cambió el proveedor predeterminado.

El [catálogo de OpenRouter](https://openrouter.ai/openai/text-embedding-3-small) indica USD 0,02 por millón de tokens de entrada. Con 100 documentos de 1000 tokens y 10 000 consultas de 30 tokens, el costo estimado de embeddings sería USD 0,008, sin reintentos, solapamiento ni reindexaciones. Excluye generación, juez, almacenamiento y canal. El [endpoint de embeddings](https://openrouter.ai/docs/api/api-reference/embeddings/submit-an-embedding-request) admite lotes y dimensión explícita. Se comprobó acceso efectivo y consumo. La misma clave de OpenRouter evita otra credencial en el laboratorio local.

## Diseño y operación

- El servicio sigue usando la interfaz EmbeddingProvider. Se validan longitud, valores finitos, orden de índices, vectores no nulos, consumo y límites de entrada. La evaluación limita cada solicitud a 7000 bytes de entradas, reserva USD 0,002 antes de salir a red y permite hasta 50 intentos en un registro temporal compartido. Los intentos fallidos consumen reserva. Un bloqueo de archivo evita repetir la misma etapa. El control es para un ejecutor local. No constituye una cuota distribuida.
- El cliente solicita `data_collection: deny`, limita el precio de entrada y evita redirecciones. El proveedor recibe el texto de consulta o el título y el fragmento. Esto no acredita retención cero. Revisar proveedores permitidos, [políticas de retención](https://openrouter.ai/docs/guides/features/zdr), región, acuerdo contractual, minimización y tratamiento de consultas antes de procesar datos de clientes.
- Dos modelos de igual dimensión pueden tener espacios incompatibles. Se usa exclusivamente `app_vectors.knowledge_te3small_v1` para la prueba real y `knowledge_chunks` para el adaptador determinista. Se verifica tenant antes de recuperar y se validan modelo, documento, estado, revisión y contenido desde PostgreSQL bajo RLS. El índice nuevo quedó vacío al limpiar el negocio temporal. Se verificó ausencia de permiso SELECT para anon, authenticated y service_role. La decisión final sobre aislamiento nativo de A08 no cambia.
- Para activar un entorno se deberá provisionar y verificar el índice separado, reindexar solo contenido habilitado, cotejar revisiones y permisos, y activar proveedor e índice juntos. Mantener el índice anterior y la configuración de lectura previa para revertir. No suponer que el estado ready de los documentos existentes acredita su indexación con el modelo nuevo. Diseñar la transición de revisiones antes de una migración remota. No se modificó staging.

## Evidencia de la prueba local

El [corpus Horizonte](../../evaluations/datasets/d05-horizonte.json) contiene tres documentos ficticios. Se consultaron en D1 los títulos y la presencia de conceptos en Modalidades de atención, Primera consulta y Orientación vocacional de `senses_bot_db`. No se exportaron filas completas, conversaciones ni información de pacientes. Se redactaron textos nuevos, con condiciones y duración sintéticas. Los precios se mantienen en catálogo.

[Resultados por consulta](../validation/D-05_LOCAL.md). Fragmentación por secciones con máximo de 900 caracteres y solapamiento de 120 en bloques largos. Los documentos breves produjeron un fragmento cada uno. Se evaluaron los tres primeros candidatos. Todavía no se ha validado el tamaño de fragmentación para documentos extensos.

- En 12 consultas con respuesta el documento correcto quedó primero. En las seis sin respuesta el primer resultado puntuó entre 0,2596 y 0,3462. El corte original de 0,12 habría aceptado esos seis resultados irrelevantes.
- Se probó 0,36 en el motor. Al desactivar el documento de duración se excluyó su contenido, pero se aceptó otro documento sobre la cita inicial con similitud 0,434. El generador determinista repitió ese texto irrelevante.
- Con 0,45 el motor recuperó la duración y se abstuvo correctamente tanto ante la dirección desconocida como tras la desactivación. En las 18 consultas originales ese corte conserva 11 de 12 aciertos y descarta los seis negativos. El caso perdido preguntaba por el equipo para conectarse a distancia. Se escogió el corte tras inspeccionar el corpus, por lo que se requiere evaluación independiente. No se debe extrapolar al piloto.
- El servicio rechazó recuperar los documentos desde Beta. Se probaron embeddings reales en consultas y documentos, con persistencia y recuperación del agente. Los modelos de interpretación y redacción fueron deterministas. La evaluación de calidad con generador real y RAG real juntos sigue pendiente.
- 35 solicitudes, 765 tokens y USD 0,00001530 según OpenRouter, incluido el primer recorrido fallido. Acumulado de A09 USD 0,08230688 de USD 2. No se programaron otras llamadas.

## Reproducibilidad

Node 24.22.1, Vitest 5.1.2 y @mastra/pg 1.40.1. El ejecutor local verifica loopback en ambas URL antes de preparar el índice. El filtro `D05-paid` de `d05.integration.test.ts` usa el corpus y crea el índice. El filtro `D05-engine` de `conversation-engine.integration.test.ts` consume el resultado de la primera etapa. Ambos exigen npm exec y la habilitación explícita `D05_PAID=LOCAL-TE3S-010`. El lote ya está cerrado. Para revisar los resultados sin red en la máquina original se utiliza `node evaluations/runners/d05-report.mjs` sobre el registro temporal `gradia-d05-te3s-v1.jsonl`. Los registros temporales y credenciales no se versionan.
