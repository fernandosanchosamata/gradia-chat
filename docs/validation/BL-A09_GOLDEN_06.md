# Golden 06 · Horizonte 13

20 de diciembre de 2026 · BL-A09 en curso · `main`, arnés `c569106` · [Transcripciones y candidatos rechazados](BL-A09_GOLDEN_06_CONVERSACIONES.md)

**La prueba global falló.** El lote terminó con 10 de 15 diálogos sin alertas. De 47 turnos previstos se intentaron 43, con 41 respuestas persistidas y dos bloqueadas. Se omitieron GC27-2 a GC27-4 y GC06-3 tras los bloqueos. Las ocho alertas incluyen efectos de fallos anteriores y un posible falso positivo.

## Resultado por escenario

| Diálogo | Alertas | Evidencia y lectura |
|---|---|---|
| GC07, GC12, GC42, GC25, GC32 | Ninguna | Consulta y terapia, restricción de horario sin confirmar reserva, crisis, promociones y oferta ausente. |
| GC22 | Ninguna | Modalidad virtual, 50 minutos y tarifas 80/90/90 PEN correctas. El intérprete devolvió referencias vacías. Esta ejecución no ejercitó el caso exacto de ID nulo, cubierto por la regresión determinista. |
| GC45 | 1 y 2 | No se guardaron selección ni preferencia inicial. La consulta generada omitió los dos puntos en «Terapia: primer paquete Senior». La búsqueda literal del catálogo es una causa probable. En el turno 2 se guardó presencial pero seguía faltando la selección. En el 3 se aplicó Consulta o sesión regular Senior y en el 4 se recuperaron elección, 90 PEN y modalidad sin acciones nuevas tras recrear el motor. |
| GC27 | 1 | La guarda bloqueó una cotización con importes correctos. Solo Junior llevaba nombre completo y el texto abreviaba Máster y Senior. El descuento posterior quedó sin probar. |
| GC06 | 1 y 2 | La consulta vacía recuperó cinco ítems, sin el paquete de terapia. El asistente lo declaró ausente. La segunda respuesta volvió a omitirlo y la guarda rechazó 90 PEN con nombres abreviados. |
| L01 | 1 | Posible falso positivo. La aserción exige «entrevista», «objetivos» o «motivo». El texto describe preocupaciones, necesidades y orientación inicial. Se mantuvo la alerta. Senior y el cambio de virtual a presencial se conservaron en la conversación de ocho turnos. |
| L02 | 5 y 7 | Aclaraciones genéricas ante comparación y descuento. El intérprete devolvió referencias desconocida y contextual en el 5 y ambigua en el 7. El turno 1 pasó con 350 PEN y una redacción distinta a la histórica. El 6 dio las tres tarifas y el 8 recuperó 350 PEN. |
| H13V, H13S, H13I, H13N | Ninguna | Comparó Junior, Senior y Máster sin seleccionar. Indicó seis sesiones y 450 PEN para evaluación psicológica Junior. Indicó seis sesiones para colegios sin asegurar un informe. No cotizó el informe neuropsicológico ausente. |

El juez selectivo solo calificó GC22 y H13I. GC45 y L02 tenían alertas. Las notas de naturalidad, claridad, continuidad, pertinencia y estilo fueron 3/4/5/4/3 y 3/4/4/5/3 respectivamente. Esta muestra no permite concluir una tendencia de estilo.

## Ejecución y consumo

Windows, Node 24.22.1, npm 11.19.1, Vitest 5.1.2, PostgreSQL y PgVector locales. Datos sintéticos de `evaluations/datasets/a09-{golden,extra,long,golden-06}.json` y `a09-horizonte-13.json`. Instrucciones a09.v11, 9 ítems, 19 ofertas, 13 documentos y 132 fragmentos. OpenRouter real con GPT-6 Luna, Claude Haiku 5.5 y text-embedding-3-small. Sin WhatsApp ni despliegue. La recreación del motor ocurrió dentro del proceso de pruebas.

El responsable autorizó los pasos 3 y 4 con el tope propuesto de USD 0,10. Se ejecutó una vez con `A09_PAID=GOLDEN-06` y `npm.cmd exec --offline -w @gradia/backend -- vitest run src/tests/integration/conversation-engine.integration.test.ts -t A09-paid --no-file-parallelism`. El modo offline solo afecta a npm. Vitest terminó con código 1 por las ocho alertas tras cerrar el registro. Se conservan `gradia-a09-golden-06.jsonl` y su bloqueo `.lock` en el directorio temporal. No reutilizar.

| Etapa | Llamadas | USD |
|---|---:|---:|
| Embeddings | 33 | 0,000372120 |
| Interpretación | 43 | 0,012783650 |
| Generación comercial | 40 | 0,015493350 |
| Juez | 2 | 0,000714300 |
| **Total** | **118** | **0,029363420** |

118 reservas conciliadas, 171 642 tokens de entrada y 19 788 de salida. Acumulado A09 USD 0,200577980 de 2 y embeddings USD 0,000814580 de 0,10, ya incluidos. Tras la limpieza automática se verificaron cero vectores en `knowledge_te3small_v1`, ocho fragmentos semilla en `knowledge_chunks`, cero tenants Horizonte y DML de `gradia_runtime` sin privilegios de tabla para los roles de API comprobados.

Validación determinista del backend con `npm.cmd test` (81 aprobadas), `npm.cmd run test:integration` (96 aprobadas y D05-paid omitida) y `npm.cmd run typecheck` correcto. Sin cambios de producción en el arnés de Golden 06.

## Próxima intervención propuesta

1. Reproducir GC06 y GC45 localmente. Distinguir resultados parciales de ausencia y preservar el nombre literal de la variante antes de autorizar elecciones.
2. Probar GC27 y GC06 con variantes abreviadas, precios intercambiados y familias distintas. Mantener la protección ante ambigüedad.
3. Separar en L02 la consulta sobre una familia de la selección de una variante. Revisar la aserción de L01 con ejemplos positivos y negativos.
4. Repetir solo los casos afectados con autorización nueva, identificador, registro, bloqueo y tope independientes.
