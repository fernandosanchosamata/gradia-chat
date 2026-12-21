# Golden 07 · Regresión selectiva con Horizonte 13

20 de diciembre de 2026 · BL-A09 en curso · [Conversaciones](BL-A09_GOLDEN_07_CONVERSACIONES.md) · [Golden 06](BL-A09_GOLDEN_06.md)

**La aserción global falló.** Se probaron únicamente los cinco diálogos con alertas en Golden 06. Dos pasaron completos. De 27 turnos previstos se intentaron 25, se guardaron 24 respuestas y la guarda bloqueó una. GC06-2 y GC06-3 quedaron sin ejecutar por el bloqueo anterior. No hubo reintentos pagados.

| Diálogo | Alertas 06 | Alertas 07 | Comprobación |
|---|---|---|---|
| GC45 | 1 y 2 | Ninguna | Se registraron Terapia Senior y virtual, después presencial y finalmente Consulta Senior. Tras recrear el motor recordó 90 PEN y presencial sin acciones adicionales. El intérprete conservó los dos puntos del nombre, por lo que la recuperación de puntuación solo tiene prueba determinista. |
| GC27 | 1 | Ninguna | Citó los tres nombres completos y precios correctos, propuso la consulta Junior de 80 PEN y rechazó la rebaja sin mutaciones. Esta vez no se usaron abreviaturas. |
| GC06 | 1 y 2 | 1 | La consulta vacía recuperó las seis ofertas correctas. El candidato comparó ambos servicios con precios oficiales pero fue bloqueado por `guard_ungrounded_price`. No se evaluó la pregunta posterior de precios. |
| L01 | 1 | 1 | Probable falso positivo. La respuesta explica la sesión con «expresar tus preocupaciones» y «comprender mejor», verbos no incluidos en la comprobación. La selección Senior y el cambio a presencial se mantuvieron hasta el turno 8. |
| L02 | 5 y 7 | 7 | Comparó bien ambas familias y retomó orientación vocacional por 350 PEN. Al solicitar una rebaja pidió aclaración. No aplicó descuento, selección ni preferencia. |

Los cinco casos pasaron de ocho alertas a tres, con distinta cobertura de turnos. Golden 07 empleó la comprobación revisada de L01. El recuento no mide la calidad de todo el catálogo. Solo GC45 recibió dictamen del juez selectivo, con 3/4/5/4/3 en naturalidad, claridad, continuidad, pertinencia y estilo.

## Diagnóstico y siguiente prueba local

1. GC06-1. Se reprodujo el rechazo con Node y tsx llamando a `guardCandidateResponse` con las seis ofertas. Tras «La Consulta o sesión regular Junior cuesta 80 PEN», añadir «; la Máster, 90 PEN» falla. Sin la coma pasa, pero añadir «; y la Senior 90 PEN» vuelve a fallar. Probar la puntuación y las abreviaciones consecutivas con negativos por cambio de familia, moneda o importe.
2. L02-7. El intérprete marcó descuento y precio, una referencia ambigua y una entrada en `ambiguities`. La negativa directa actual exige cero entradas. Verificar que se pueda rechazar una rebaja prohibida sin elegir variante ni ocultar otras dudas relevantes.
3. L01-1. Contrastar la paráfrasis observada con respuestas genéricas antes de revisar la aserción. Mantener la evidencia original.

## Entorno y presupuesto

Autorización del responsable para una pasada con tope global de USD 0,05. Motor a09.v12, publicado durante la prueba en `origin/main` hasta `99b31dc`, sin modificar el motor en esta sesión. Windows, Node 24.22.1, npm 11.19.1, Vitest 5.1.2, PostgreSQL y PgVector locales. Horizonte 13 sintético con 9 ítems, 19 ofertas, 13 documentos y 132 fragmentos. Guiones de `a09-golden.json`, `a09-extra.json` y `a09-long.json`. OpenRouter real con GPT-6 Luna, text-embedding-3-small y Claude Haiku 5.5. Sin WhatsApp ni despliegue.

Antes del lote pasaron seis regresiones con Vitest filtrado por `Golden 06` y se verificó `npm.cmd run typecheck` del backend. Se ejecutó `A09_PAID=GOLDEN-07` con `npm.cmd exec --offline -w @gradia/backend -- vitest run src/tests/integration/conversation-engine.integration.test.ts -t A09-paid --no-file-parallelism`. El modo offline afecta a npm. Vitest devolvió código 1 por las tres alertas después del cierre del registro. No se repitió la suite completa.

| Etapa | Llamadas | USD |
|---|---:|---:|
| Embeddings | 23 | 0,000369280 |
| Interpretación | 25 | 0,007510920 |
| Generación comercial | 27 | 0,010836000 |
| Juez | 1 | 0,000512600 |
| **Total** | **76** | **0,019228800** |

Registro cerrado con 76 reservas conciliadas, 122 586 tokens de entrada y 13 128 de salida. Acumulado A09 USD 0,219806780 de 2, incluidos USD 0,001183860 de embeddings de un máximo de 0,10. Conservar en el directorio temporal `gradia-a09-golden-07.jsonl` y su bloqueo `.lock` sin reutilizarlos. Tras la limpieza automática quedaron cero vectores en `knowledge_te3small_v1`, ocho fragmentos semilla en `knowledge_chunks` y cero negocios Horizonte. Se conservaron los permisos DML de `gradia_runtime` sin privilegios de tabla para los roles de API comprobados.
