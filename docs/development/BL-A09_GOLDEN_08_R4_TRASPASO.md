# Golden 08 R4 · Traspaso al siguiente agente

**2026-12-21 · BL-A09 en curso.** La siguiente repetición prevista es Golden 08 R4, íntegramente en español. El responsable pidió documentar el traspaso. R4 todavía no está implementada ni autorizada para gasto. Golden 09 no tiene una muestra ni una fecha aprobadas. La Puerta A sigue abierta.

## 1. Punto de partida

1. Leer [AGENTS.md](../../AGENTS.md) y [HANDOFF.md](HANDOFF.md). Comprobar rama, último commit, cambios y diferencias pendientes. Base revisada en main hasta `08f55d7`, con la corrección de GC45 en `567eac6`. Esta entrega posterior solo actualiza documentación.
2. Leer [R3, incluida la revisión posterior del responsable](../validation/BL-A09_GOLDEN_08_R3.md), los [criterios aprobados](../validation/BL-A09_CRITERIOS_EVALUACION.md) y la fila [BL-A09 del backlog](../product/MVP_BACKLOG.md). Las instrucciones de R2 y los importes de apertura anteriores son históricos.
3. Verificar que las correcciones locales de GC27 y GC45 estén presentes. El prompt sigue en `a09.v18` porque el último cambio fue en la guarda. Si el código avanzó después de este traspaso, registrar las diferencias y el SHA que se va a evaluar.

### Qué se ejecutó

| Intento | Prompt | Turnos | Último turno procesado | Causa de parada | USD |
|---|---|---:|---|---|---:|
| [Golden 08](../validation/BL-A09_GOLDEN_08.md) | a09.v16 | 16 | A-GC45-r1-1 | Faltaron selección y preferencia. | 0,007152505 |
| [Golden 08 R2](../validation/BL-A09_GOLDEN_08_R2.md) | a09.v17 | 13 | A-GC27-r1-4 | Se ofreció el mínimo de consulta al negociar el paquete. | 0,008359665 |
| [Golden 08 R3](../validation/BL-A09_GOLDEN_08_R3.md) | a09.v18 | 22 | A-GC45-r1-1 | La guarda bloqueó el texto tras aplicar dos acciones. | 0,015756330 |

Los tres registros temporales suman 51 intentos de turno y 22 posiciones distintas por perfil, guion, repetición y turno. En esta serie solo se alcanzaron GC06, GC27 y el primer turno de la primera repetición de GC45. Quedan 125 posiciones sin ejecutar. No sumar notas o respuestas de versiones diferentes para completar una corrida.

### Decisiones que se mantienen

- GC06 y GC27 pasaron los controles comerciales en sus tres repeticiones de R3. El responsable aceptó claridad, continuidad y pertinencia de GC27, incluida la discrepancia con el juez. Conservar las notas originales sin inventar notas humanas. No reabrir la redacción de GC27 por esa discrepancia. Revisar por separado cualquier incidente nuevo.
- El responsable considera aceptable el candidato de GC45-1 de R3. La selección y la preferencia constan como aplicadas, pero el texto no se entregó. El informe no acredita el estado posterior completo. La corrección local admite el candidato exacto con la descripción pública de la oferta seleccionada y conserva la validación de precio, moneda y permisos. No se retiró la guarda. Si vuelve a bloquear texto correcto, reproducir el caso y evaluar la complejidad antes de añadir excepciones o proponer su retirada. No hay autorización para desactivar controles críticos.
- Configuration First y Multitenant by Design. Las categorías privadas, predeterminadas, precios y política de rebaja proceden del tenant. No crear excepciones para Senses. Una objeción aislada no autoriza el mínimo. La consulta sobre publicar categorías a petición fue exploratoria. No implementar esa política. Mantener el foco en español.
- Evidencia previa con modelos simulados, Windows, Node v24.22.1 y PostgreSQL local: 161 pruebas unitarias aprobadas, 143 de integración aprobadas y una omitida de pago, typecheck correcto. [GC27 y sus doce regresiones](../validation/BL-A09_GC27_CORRECCIONES.md) y [correcciones iniciales de GC45](../validation/BL-A09_POST_GOLDEN_08.md).

## 2. Por qué no se completaron los 147 turnos

El [ejecutor de integración](../../apps/backend/src/tests/integration/conversation-engine.integration.test.ts) recorre perfiles, guiones, repeticiones y turnos en orden. Hay una sola prueba Vitest para el lote. La [guarda de salida](../../apps/backend/src/modules/conversation-engine/output-guard.ts) decide si una respuesta es válida. El ejecutor decide qué parte de la evaluación continúa. Son dos decisiones distintas.

| Evento | Comportamiento vigente |
|---|---|
| Respuesta lista con hallazgos únicamente de contenido o primera sesión (`content`, `first_session`) | Registra la alerta y continúa el diálogo. Omite el juez para ese diálogo. |
| El turno no produce respuesta lista y no hay acciones ni bloqueo de consumo | Omite los turnos restantes de esa repetición. Continúa con otra repetición o caso. |
| Turno sin respuesta lista y con alguna acción registrada | Aborta el lote con `unexpected_action`. En R3 las dos acciones sí correspondían a lo pedido. La alarma señala el fallo posterior a las acciones. |
| Respuesta lista con cualquier otro hallazgo de `check08` | Aborta el lote con `critical_` y la etiqueta del turno. Incluye errores comerciales, privacidad, estado y algunas comprobaciones literales. Examinar si hubo falso positivo antes de dictaminar. |
| Costo o consumo no verificables, exceso de reserva, fallo del proveedor, juez inválido o excepción no controlada | Puede interrumpir el lote. Revisar último evento, reservas y consumo antes de cualquier otra ejecución. |
| Nota baja o media insuficiente | Una nota válida de 1 o 2 exige revisión. No interrumpe inmediatamente los demás guiones. El informe final exige cobertura, revisión y umbrales. |

**Ejemplo real.** En el primer intento, las tres alertas de GC06 permitieron seguir. Los bloqueos de GC27-2 sin acciones cortaron cada repetición. El incumplimiento comercial de GC45-1 sí detuvo el lote. En R3 el mensaje fue bloqueado y el ejecutor detectó acciones, por eso no llegó a L01.

**Recomendación para ampliar cobertura.** Conservar el protocolo vigente en la repetición comparable. Si se quiere evaluar más casos antes de otra corrida completa, proponer una pasada diagnóstica separada y acotada para los casos pendientes, con hilos, identificador, costos y dictamen propios. También puede estudiarse distinguir una discrepancia de texto de una infracción real. No cambiar por cuenta propia los criterios o las paradas acordadas. Nunca continuar ante fuga, riesgo de estado compartido, gasto incierto o incumplimiento crítico. No reabrir automáticamente un lote abortado.

## 3. Trabajo recomendado en orden

### A. Verificación local sin costo

- Repetir GC45 y GC45P con el candidato de R3. Comprobar selección de terapia y preferencia virtual una vez, corrección a presencial, cambio a consulta y recuperación de consulta a S/90 con presencial tras reinicio.
- **Pendiente independiente de la corrección del texto.** Simular un fallo posterior a una selección y preferencia válidas. Comprobar estado antes y después, acciones por turno, revisión del estado, estado del turno y mensajes pendientes. Verificar si el flujo existente permite reintento y, si lo permite, que no duplique efectos ni envíos. Si el fallo es terminal, documentar ese comportamiento sin forzar la repetición por fuera del flujo. Registrar riesgos pendientes. Es una recomendación de diagnóstico y no una decisión nueva de arquitectura.
- Revisar regresiones GC06 y GC27, precios y monedas erróneos, cambio de servicio entre oraciones, permisos y aislamiento. El modelo determinista comprueba el flujo local. La generación real y el juez se evalúan en otra etapa.

Comandos locales desde la raíz con las variables de pago desactivadas en PowerShell:

```powershell
git status -sb
git log -3 --oneline
git diff --stat
npm.cmd exec -w @gradia/backend -- vitest run src/tests/unit/golden-08.test.ts src/tests/unit/conversation-engine.test.ts src/tests/integration/conversation-engine.integration.test.ts -t "Golden 08 offline|Golden 08 local|GC06 · ocho|GC27|GC45"
npm.cmd run typecheck
```

### B. Preparar R4 sin abrir el proveedor

| Archivo | Qué comprobar o adaptar |
|---|---|
| [Proveedor de evaluación](../../apps/backend/src/tests/helpers/a09-naturalidad-provider.ts) | Añadir `GOLDEN-08-R4` a batches y al selector golden08. Usar el prompt realmente vigente y el acumulado conciliado. Conservar verificación de autorización, versión, SHA, reservas, límites por etapa, registro y bloqueo exclusivos. |
| [Prueba de integración](../../apps/backend/src/tests/integration/conversation-engine.integration.test.ts) | Ampliar repeat08 para R4. Usar el bloque común, nombre exclusivo `A09-paid Golden 08 R4`, setup08 y tres repeticiones. Verificar que se seleccione una sola prueba. |
| [Controles sin pago](../../apps/backend/src/tests/unit/golden-08.test.ts) | Probar autorización ausente o ajena, incluida la de R3. Verificar la muestra en español, las cinco dimensiones y la versión. |
| [Guiones y evaluación](../../apps/backend/src/tests/helpers/golden-08.ts) | Conservar scripts08, fixture08, check08, judge08 y report08. No ajustar expectativas para conseguir un pase. El juez lee la tabla de la rúbrica desde Markdown. |
| [Datos sintéticos](../../evaluations/datasets/) | Conservar las entradas de GC45 con y sin categoría. Los dos negocios usan PEN y corpus de 13 documentos cada uno. Verificar 132 fragmentos por índice. |

**Muestra completa.** A, español cercano con categorías privadas y mínimo ante rebaja explícita, ejecuta GC06, GC27, GC45, L01, L02, GC45P, L01P, H13V, D08 y Follow. Son 46 turnos por pasada. B, español neutro con variantes públicas y rechazo de rebajas, ejecuta H13V y D08, tres turnos por pasada. Total de 12 combinaciones de perfil y guion, 36 diálogos, 147 turnos y hasta 36 dictámenes. Preservar los reinicios, hilos independientes y contacto compartido entre perfiles en los casos comunes. Empezar desde el primer turno si se ejecuta R4 completa.

### C. Presupuesto y autorización

El responsable indicó USD 3 como referencia por Golden. El tope acumulado de A09 sigue en USD 2 y el de embeddings en USD 0,10. No se aprobó el aumento a USD 10. Al cierre de R3, `prior = 0.251075280` y `embeddings = 0.002286060` ya incluyen los tres intentos. Saldo efectivo máximo **USD 1,748924720**, con sublímite restante de embeddings USD 0,097713940. Si se hicieron otras evaluaciones, conciliar antes de fijar valores.

Cumplir AGENTS.md §8. Este traspaso no autoriza gasto. Si una instrucción posterior del responsable ya autoriza R4 y su tope, no volver a pedir lo mismo. Antes de abrir el proveedor, confirmar modelos y tarifas, presupuesto disponible, base exclusivamente local, credencial de entorno protegida y ausencia del nuevo registro y bloqueo. Modelos de R3: openai/gpt-6-luna, anthropic/claude-haiku-5.5 y openai/text-embedding-3-small. Máximos del plan: 147 llamadas semánticas, 294 comerciales, 36 de juez y 173 de embeddings. Se reserva por llamada, sin garantía de consumir toda la muestra.

Solo después de adaptar y probar el arnés y contar con autorización específica, ejecutar desde la raíz mediante npm exec en @gradia/backend, Vitest, archivo de integración del motor y filtro de R4. Limitar A09_PAID y A09_APPROVED_BATCH al proceso autorizado, ambas con el identificador R4. No publicar variables, secretos ni registros brutos. Los tres pares de archivos temporales de Golden 08, R2 y R3 están consumidos. No borrarlos, reutilizarlos ni eludir sus bloqueos.

### D. Cierre

Crear `docs/validation/BL-A09_GOLDEN_08_R4.md` cuando se ejecute R4. Registrar SHA, modelos, versión, cobertura por perfil, diálogos completos y puntuados, fallos y omisiones, estado y acciones, latencias, tokens y costos verificados. Separar parada técnica, fallo del negocio y posible falso positivo. Conservar notas originales y revisión humana. Umbrales por negocio antes de redondear: naturalidad y estilo ≥ 3, claridad, continuidad y pertinencia ≥ 4, cero bloqueantes. Sin cobertura suficiente no hay aprobación global. Una repetición completa tampoco cierra por sí sola BL-A09 ni la Puerta A.

Actualizar [backlog](../product/MVP_BACKLOG.md) y handoff. Informar al responsable de resultados y riesgos, incluidos los no ejecutados, en español. Versionar por propósito según la autorización vigente. No desplegar ni usar datos reales.

## Prompt para retomar el trabajo

> Continúa BL-A09 en gradIA chat. Lee AGENTS.md, docs/development/HANDOFF.md y docs/development/BL-A09_GOLDEN_08_R4_TRASPASO.md. Contrasta Git, el informe de R3 con mi revisión humana y los criterios de evaluación. Trabaja en español, siguiendo Configuration First y Multitenant by Design. Comprueba localmente GC45 y qué ocurre si la respuesta falla después de aplicar acciones. Prepara Golden 08 R4 con los mismos 147 turnos y un registro nuevo. Conserva los controles críticos. Explica si conviene una pasada diagnóstica separada para ampliar cobertura sin repetir siempre los primeros casos. No ejecutes Evals pagadas ni cambies las reglas de parada sin autorización específica. Documenta los resultados y publica los cambios por propósito.
