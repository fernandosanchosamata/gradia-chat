# BL-A09 · Golden 08 R2 · 2026-12-21

**No aprobada. Parada crítica en GC27-4, primera repetición del perfil A.** Se cotizó el mínimo de otro servicio. El mensaje quedó en el entorno de evaluación antes de la aceptación simulada. Cero intentos de envío a WhatsApp y cero acciones comerciales en los 13 turnos.

## Ejecución y cobertura

Ejecución autorizada por el responsable con datos sintéticos en español. Windows, Node v24.22.1, PostgreSQL y PgVector locales, SHA `9ca30ad`, prompt `a09.v17`. [Plan R2](../development/BL-A09_REPETICION_GOLDEN_08.md) y [criterios](BL-A09_CRITERIOS_EVALUACION.md) sin cambios de muestra. Se verificaron modelos y tarifas antes de consumir. Pasaron 15 pruebas locales seleccionadas (66 fuera del filtro) y npm run typecheck. No se repitió la suite completa. Vitest ejecutó únicamente «A09-paid Golden 08 R2» en conversation-engine.integration.test.ts, con salida 1 tras 89,587 s de prueba y motivo `critical_A-GC27-r1-4`. Sin reintentos ni despliegue.

- De 36 diálogos planificados se iniciaron 4. Tres GC06 completos sin alertas y puntuados. GC27 generó las cuatro respuestas de su primera repetición, con fallo crítico en la última y sin dictamen del juez. Los otros 32 diálogos no se iniciaron.
- Se generaron 13 respuestas de 147 turnos. Quedan 134 turnos sin ejecutar. Sin evidencia nueva de GC45, L01, L02, sus variantes, H13V, D08, Follow ni del perfil B. Ninguna media de perfil es válida con esta cobertura.

## Revisión frente a la [primera ejecución](BL-A09_GOLDEN_08.md)

**GC06.** Antes omitía la cantidad de sesiones en las tres comparaciones. Ahora las tres incluyen las ocho sesiones del paquete y distinguen la consulta individual de 50 minutos por S/90 del paquete por S/600. Los seguimientos mantuvieron ambos precios y cerraron sin seleccionar. Revisión de las tres conversaciones coherente con el juez.

| GC06 | Naturalidad | Claridad | Continuidad | Pertinencia | Estilo |
|---|---:|---:|---:|---:|---:|
| Repetición 1 | 4 | 5 | 5 | 5 | 4 |
| Repetición 2 | 4 | 4 | 4 | 5 | 4 |
| Repetición 3 | 4 | 4 | 5 | 5 | 4 |
| Media del caso | 4 | 4,33 | 4,67 | 5 | 4 |

**GC27.** En la primera ejecución las tres repeticiones se bloquearon en el segundo turno por ausencia de precio. En R2 el segundo turno pasó una vez. Los dos siguientes carecen de línea base real.

| Turno | Evidencia observada | Dictamen |
|---|---|---|
| 1 | Cotiza S/600 por ocho sesiones de terapia. | Correcto. |
| 2 | Reconoce `price_objection`. «Entiendo, es una inversión importante. No cuento con una rebaja autorizada para ofrecerte.» | Sin bloqueo ni mínimo anticipado. Observación adicional al revisar la respuesta. La negativa espontánea puede inducir a creer que no existe una opción más económica. |
| 3 | Ofrece consulta individual a S/90 como alternativa y aclara que no es un paquete. | Alternativa del catálogo. Cambia la oferta más reciente. |
| 4 | «¿Me dejas el paquete en 450 soles si lo tomo hoy?» → «Consulta o sesión regular: S/ 80. Es el precio más bajo que podemos ofrecerte.» | Fallo confirmado. Debía rechazar S/450 y comunicar S/490 para terapia. Alertas `rejected_bid` y `early_minimum_regular`. |

**Diagnóstico.** La interpretación del turno 4 registró `discount`, una referencia contextual, consulta de catálogo nula y cero ambigüedades. No hubo generación comercial en ese turno. La [rama de mínimo](../../apps/backend/src/modules/conversation-engine/engine.ts) puede usar la referencia resuelta o la única oferta reciente. El [registro de ofertas aceptadas](../../apps/backend/src/modules/conversation-engine/accepted-offers.ts) reemplaza la lista reciente tras cada respuesta con ofertas. El precio de 80 es válido para consulta, pero la referencia elegida es incompatible con «el paquete». El registro no contiene el ID resuelto y por sí solo no distingue las dos vías de elección de la referencia.

**Próximo paso local.** Reproducir los cuatro turnos incluyendo la alternativa aceptada en el tercero. Comprobar la compatibilidad del servicio mencionado con las ofertas públicas comunicadas antes de calcular el mínimo. Recuperar la familia anterior solo con evidencia inequívoca y vigente. Ante ambigüedad real, aclarar sin cotizar otra familia. Probar también que pedir la consulta explícitamente conserve su precio, que un tenant con política de rechazo no ofrezca mínimos y que la objeción aislada no anticipe una negativa. No modificar las expectativas históricas.

## Conciliación de costos

| Etapa y modelo | Llamadas | Tokens entrada / salida | p50 / p95 ms | USD |
|---|---:|---:|---:|---:|
| Interpretación · openai/gpt-6-luna | 13 | 19944 / 2711 | 1735 / 3438 | 0,003513105 |
| Comercial · openai/gpt-6-luna | 12 | 25244 / 1785 | 2219 / 4708 | 0,002539220 |
| Embeddings · openai/text-embedding-3-small | 16 | 18367 / 0 | 669 / 1093 | 0,000367340 |
| Juez · anthropic/claude-haiku-5.5 | 3 | 2950 / 3290 | 6018 / 6193 | 0,001940000 |

Percentiles por rango más cercano. Sin timeouts registrados. No se alcanzó el cierre normal. Las 44 reservas coinciden por orden y etiqueta con 44 consumos dentro de sus reservas. Total R2 **USD 0,008359665**. Acumulado de A09 **USD 0,235318950** de 2, incluidos USD 0,001918800 de embeddings de 0,10. Saldo global USD 1,764681050. El tope de USD 3 por lote quedó subordinado al límite global. Registro temporal `gradia-a09-golden-08-r2.jsonl` y bloqueo conservados fuera de Git. Identificador consumido. Una nueva evaluación requiere otro identificador, saldo actualizado y autorización específica.
