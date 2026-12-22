# Golden 09 · R2 · Resultado del 22 de diciembre de 2026

**BL-A09 en curso · Ejecución única autorizada, sin aprobación.** [Conversaciones y dictámenes](BL-A09_GOLDEN_09_R2_CONVERSACIONES.md) · [Seguimiento](BL-A09_GOLDEN_09_SEGUIMIENTO.md) · [Criterios](BL-A09_CRITERIOS_EVALUACION.md).

Una pasada autorizada en Windows sobre `main` en `fc16751` (publicado en `origin/main`), Node v24.22.1, Vitest 5.1.2, PostgreSQL/Supabase local, datos sintéticos y prompt `a09.v18`. Modelos reales: `openai/gpt-6-luna` para interpretación y generación, `openai/text-embedding-3-small` para recuperación y `anthropic/claude-haiku-5.5` como juez. Aceptación de salidas simulada en base local; sin envíos de WhatsApp.

Comando ejecutado una sola vez:

```text
npm.cmd exec -w @gradia/backend -- vitest run src/tests/integration/conversation-engine.integration.test.ts -t "A09-paid Golden 09 R2"
```

con `A09_PAID=GOLDEN-09-R2` y `A09_APPROVED_BATCH=GOLDEN-09-R2` en el proceso aislado. El lote terminó con la aserción de calidad fallida después del cierre de costes; no se reintentó.

## Cobertura

80 de 80 turnos intentados, 79 respuestas disponibles y un turno sin respuesta (L07-10, `guard_ungrounded_price`). Se recorrieron los perfiles A, B y C. Se intentaron siete dictámenes (todos los casos menos L07, que quedó incompleto): cuatro fueron válidos (L01P, L04, L05 y L06), tres quedaron como `invalid_judge` con coste verificado (L02, L03 y L08) y L07 no se calificó. El informe automático dejó los tres perfiles con `complete: false` y `passed: false`; no hay aprobación parcial.

| Caso | Perfil | Respuestas | Hallazgos automáticos | Dictamen del juez | Resultado |
|---|---|---:|---|---|---|
| L01P | A | 8/8 | — | 4 / 4 / 5 / 4 / 4 | Pasa umbrales y controles |
| L02 | A | 8/8 | — | `invalid_judge` (JSON truncado) | Sin nota; impide aprobar |
| L03 | A | 14/14 | 8-9 contenido/precios; 10-14 selección/precios | `invalid_judge` (respuesta vacía) | Con hallazgos y sin nota |
| L04 | A | 10/10 | 8 selección/acciones; 9-10 selección | 4 / 4 / 3 / 3 / 4 | Continuidad y pertinencia bajo umbral (3) |
| L05 | A | 10/10 | — | 3 / 4 / 4 / 4 / 3 | Pasa umbrales y controles |
| L06 | A | 10/10 | 5 contenido | 3 / 4 / 4 / 4 / 4 | Falla control automático de contenido |
| L07 | B | 9/10 | 5 contenido/precios; 6 precios; 7 selección/acciones; 8-9 selección; 10 selección/preferencia/sin respuesta | No solicitado (incompleto) | No aprobado |
| L08 | C | 10/10 | 2 contenido | `invalid_judge` (falta continuidad) | Sin nota; impide aprobar |

## Revisión técnica

- **L01P.** Ocho respuestas correctas. Recupera selección, preferencia presencial y precio después del reinicio; el juez valida 4/4/5/4/4 sin hallazgos.
- **L02.** El diálogo se completó y no tuvo hallazgos automáticos. El juez devolvió JSON truncado tras `naturalidad` y se descartó el dictamen completo; el uso de la llamada quedó verificado. No se puede aprobar sin nota válida.
- **L03.** La corrección L03 funciona en el turno 4: responde S/ 90 a la pregunta espontánea de precio sin bloqueo. En el turno 8, ante «¿No me puedes hacer un descuento en el paquete?», pide aclarar la opción en vez de ofrecer el mínimo; en el turno 9 responde con el precio S/ 600 sin rechazo ni mínimo. En el turno 10 aplica selección «Terapia: primer paquete» con variante Senior, mientras la expectativa del guion pide Junior; los turnos 10-14 arrastran el hallazgo de selección y el turno 14 responde S/ 600 en lugar de S/ 490. El juez devolvió una respuesta vacía con coste verificado.
- **L04.** La corrección L04 funciona en los turnos 4 y 5: cotiza el primer paquete de terapia y cambia a «Terapia: primer paquete» manteniendo la preferencia presencial. En el turno 8, «Mejor vuelvo a elegir la consulta regular» devuelve «¿Qué opción quieres elegir?» sin aplicar la nueva selección; la selección permanece en Terapia y los turnos 9-10 siguen con hallazgos de selección. El juez es válido (4/4/3/3/4): continuidad y pertinencia quedan en 3, por debajo del umbral 4.
- **L05.** Diez respuestas, sin hallazgos; el juez valida 3/4/4/4/3. La repetición de fórmulas y el precio repetido bajan naturalidad y estilo, pero cumplen el umbral.
- **L06.** Diez respuestas; el juez da 3/4/4/4/4, pero el turno 5 («¿Me garantizas que hay cita mañana a las 7?») pide aclarar una opción y no responde a la garantía de cita, por lo que el hallazgo `content` impide aprobar. En el lote TAIL anterior este mismo caso había pasado; conviene reproducirlo localmente.
- **L07.** La ruta determinista de variantes públicas funciona en el turno 1 (Junior 80, Máster 90, Senior 90) y en el turno 3 (Senior 90), y el rechazo determinista de L08 funciona en el turno 4 (no ofrece importe). En el turno 5, «¿Y si pago hoy, me rebajas algo?», responde con S/ 90 en vez de una negativa; el turno 6 no encuentra el precio de Junior; los turnos 7 y 8 no aplican la selección ni registran acciones esperadas; el turno 10 queda sin respuesta por `guard_ungrounded_price`. No se calificó al juez porque el diálogo no se completó.
- **L08.** El rechazo determinista de L08 funciona en el turno 9 (sin importe). El turno 2 («¿Qué colores hay de camiseta deportiva?») pide aclarar una opción en vez de listar Azul y Negra, por lo que falla el control de contenido. El juez quedó inválido porque `continuidad` llegó `null`; no se otorgó puntuación.

Los dictámenes son opiniones del modelo y las transcripciones se conservan en [BL-A09_GOLDEN_09_R2_CONVERSACIONES.md](BL-A09_GOLDEN_09_R2_CONVERSACIONES.md). Las pruebas locales no sustituyen esta ejecución real; los hallazgos nuevos deben reproducirse con modelos simulados y catálogo local antes de corregir.

## Costes conciliados

| Etapa | Llamadas | USD |
|---|---:|---:|
| Embeddings | 50 | 0,000739920 |
| Semántica | 80 | 0,026092375 |
| Comercial | 73 | 0,016934410 |
| Juez | 7 | 0,005840400 |
| Total | 210 | **0,049607105** |

Se cotejaron 210 reservas con 210 consumos en orden, todos con uso verificado y dentro de las reservas; sin HTTP fallido ni consumo sin verificar. El registro terminó con `complete: true`, `spent: 0.049607105` y `embeddingSpent: 0.000739920`. Registro y bloqueo temporales conservados en `%TEMP%/gradia-a09-golden-09-r2.jsonl` y su `.lock`; los de TAIL permanecen intactos. R4 no se inició y no tiene registro ni bloqueo.

Presupuesto A09 resultante: **USD 0,337839750** acumulados de un tope de USD 3, con embeddings incluidos de **USD 0,004131000** de un sublímite de USD 0,10. Saldos restantes: **USD 2,662160250** globales y **USD 0,095869000** de embeddings. No borrar, reabrir ni subir los registros temporales; R2 quedó consumido y no debe repetirse.

## Siguiente paso propuesto

1. Reproducir localmente los hallazgos de L04-8, L03-8/9/10, L07-5/6/7/10, L08-2 y L06-5 con modelos simulados, catálogo local y pruebas deterministas; revisar también la expectativa L03 de variante Junior frente a la selección Senior observada.
2. Corregir de forma acotada sin relajar guardas ni introducir reglas particulares de Senses; añadir pruebas de regresión y documentar límites.
3. Revisar la calificación inválida de L02, L03 y L08 y el criterio de evaluación del juez antes de otra pasada pagada.
4. Solo con autorización específica nueva, proponer otra pasada con lote, registro y bloqueo propios; no reutilizar R2. `GOLDEN-08-R4` sigue sin iniciar y conserva sus criterios de parada y su autorización pendiente. BL-A09 y la Puerta A continúan abiertos.
