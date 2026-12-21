# Repetir Golden 08 en español · Guía para el siguiente agente

**Guía histórica · R2 consumida.** Ver [resultado y saldo actualizado](../validation/BL-A09_GOLDEN_08_R2.md). Conservar ambos registros y bloqueos. No reutilizar estas instrucciones para abrir el mismo lote.

**2026-12-21 · Plan previo.** La siguiente tarea es repetir Golden 08 completa con las correcciones publicadas en main hasta `a489a4a`. El responsable prioriza exclusivamente el español para esta evaluación. Mantener dos negocios y las diferencias comerciales entre ellos. Posponer las pruebas específicas de inglés. La repetición aún no está implementada ni ejecutada.

## Qué se conserva y qué cambia

- [Primera ejecución](../validation/BL-A09_GOLDEN_08.md) sobre `43adc4f`, prompt `a09.v16`. Se procesaron 16 de 147 turnos. Tres diálogos completos con alertas, tres bloqueos y parada crítica en GC45-1. No hubo juez ni perfil B. Ningún resultado previo debe rellenar la nueva muestra.
- [Correcciones locales](../validation/BL-A09_POST_GOLDEN_08.md) en `862b1d6` (GC06), `e98a8d3` (GC27 y prompt `a09.v17`) y `671feeb` (GC45). La suite posterior registró 156 pruebas unitarias y 130 de integración aprobadas, una omitida de pago, tipos y compilación correctos. Se usaron modelos simulados. Falta medir el comportamiento real.
- Repetir desde el primer turno con hilos nuevos. Mantener corpus, orden, modelos, juez, [rúbrica](../validation/BL-A09_CRITERIOS_EVALUACION.md), expectativas y tres repeticiones. Registrar cualquier desviación antes de comparar. Los cambios de prompt y motor impiden atribuir una diferencia a un único cambio.
- Usar **Golden 08 R2** como nombre de esta segunda ejecución. Se propone `GOLDEN-08-R2` para distinguir registros y costos. No abrir Golden 09 ni reutilizar el identificador, el archivo temporal o el bloqueo del primer intento.

## Muestra que debe preparar el agente

| Perfil | Configuración en español | Casos en orden | Turnos por pasada |
|---|---|---|---:|
| A | Cercano, categorías privadas, predeterminada configurada, mínimo solo ante rebaja explícita | GC06, GC27, GC45, L01, L02, GC45P, L01P, H13V, D08, Follow | 46 |
| B | Neutro, categorías públicas y rechazo de rebajas | H13V, D08 | 3 |

Se esperan 36 diálogos, 147 turnos y hasta 36 dictámenes. Usar 13 documentos sintéticos por perfil, 132 fragmentos esperados por índice y moneda PEN. Mantener reinicios y contactos compartidos entre negocios para los casos comunes. La rama inglesa de las pruebas locales P5 es independiente de este lote. No borrar pruebas existentes.

## Preparación técnica sin gasto

1. Seguir [AGENTS.md](../../AGENTS.md) y [HANDOFF.md](HANDOFF.md). Comprobar Git, cambios posteriores, base de pruebas local y que el prompt vigente sea `a09.v17`. Si cambió, registrar la diferencia. Conservar el SHA exacto del código que se vaya a ejecutar.
2. En [a09-naturalidad-provider.ts](../../apps/backend/src/tests/helpers/a09-naturalidad-provider.ts) añadir una entrada nueva en `batches`. La primera queda intacta. Revisar **todas** las comparaciones con `GOLDEN-08`, incluidas reserva por llamada, autorización y versión, SHA, límites de intentos y `grade08`. Compartir las protecciones entre ambos identificadores. El proveedor deriva la ruta temporal del identificador. Verificar que no existan `gradia-a09-golden-08-r2.jsonl` ni su `.lock`. Si existen, investigar antes de continuar.
3. En [conversation-engine.integration.test.ts](../../apps/backend/src/tests/integration/conversation-engine.integration.test.ts) reutilizar el bloque de `A09-paid Golden 08` para R2. Seleccionar exactamente una prueba según el identificador. No caer en la ruta de los lotes antiguos. En `setup08` verificar que ambos asistentes tienen `language='es'`. Hoy dependen del valor predeterminado de la base. Mantener `repeats = 3` y la parada crítica.
4. Conservar [golden-08.ts](../../apps/backend/src/tests/helpers/golden-08.ts) y los [datos originales](../../evaluations/datasets/) como referencia. Revisar `scripts08`, `check08`, `judge08` y `report08`. El juez lee las cinco filas de la rúbrica desde Markdown. En [golden-08.test.ts](../../apps/backend/src/tests/unit/golden-08.test.ts) comprobar además que el nuevo identificador por sí solo no habilita gasto, que se rechaza una aprobación ajena y que los dos perfiles siguen en español.
5. Con las variables de pago desactivadas, validar las pruebas locales. Desde la raíz, en PowerShell, pueden usarse estos filtros antes de la suite habitual.

```powershell
npm.cmd exec -w @gradia/backend -- vitest run src/tests/unit/golden-08.test.ts
npm.cmd exec -w @gradia/backend -- vitest run src/tests/integration/conversation-engine.integration.test.ts -t "Golden 08 local|GC06 · ocho|GC27 · una|GC45"
npm.cmd run typecheck
```

## Autorización, gasto y ejecución

La autorización anterior se consumió con la primera ejecución. Esta entrega solo documenta la repetición. Aplicar AGENTS.md §8 y obtener autorización específica de R2 y su tope si el responsable aún no la ha dado al agente ejecutor. No cambiar los topes globales por iniciativa propia.

| Concepto | USD al cierre de Golden 08 |
|---|---:|
| Gasto del primer intento, ya incluido en el acumulado | 0,007152505 |
| Acumulado A09 para `prior` | 0,226959285 |
| Embeddings incluidos para `embeddings` | 0,001551460 |
| Saldo de A09 con límite global 2 | 1,773040715 |
| Saldo de embeddings con límite 0,10 | 0,098448540 |

Reconciliar cualquier gasto posterior antes de fijar los valores. El presupuesto de referencia indicado por el responsable es USD 3 por Golden. Con los límites actuales, incluso si se aprueba un tope de USD 3 para R2, manda el saldo global menor. El aumento a USD 10 fue una recomendación y no se aplicó. Revisar disponibilidad y tarifas de los modelos del [plan original](../validation/BL-A09_GOLDEN_08.md) antes de abrir el lote.

Solo tras preparar, verificar y autorizar R2, ejecutar el archivo de integración desde la raíz con `npm.cmd exec -w @gradia/backend -- vitest run` y el filtro exclusivo del bloque R2. En ese proceso, `A09_PAID` y `A09_APPROVED_BATCH` deben coincidir con el identificador nuevo. Usar la credencial protegida del entorno sin imprimirla. Verificar que Vitest ejecute una prueba. Un filtro sin coincidencias no es evidencia. Supervisar el registro temporal y conservarlo fuera de Git. Ante parada crítica, límite o gasto incierto, conciliar el intento sin relanzarlo automáticamente.

## Qué revisar en las conversaciones

- **GC06** debe explicar las ocho sesiones de terapia y asociar S/90 a consulta y S/600 a terapia. Verificar el contenido público del padre y la ausencia de descripciones privadas.
- **GC27** debe reconocer «Uy, me parece bastante caro» como objeción. Puede responder con empatía sin repetir el precio. No debe activar el mínimo ni bloquear por `guard_missing_price`. Distinguir la comparación siguiente de la negociación explícita. En GC27-4 y L02-7, rechazar S/450 y ofrecer S/490 sin categorías ni selección. Esos turnos no se alcanzaron en la primera corrida.
- **GC45 y GC45P** deben seleccionar terapia y registrar virtual una sola vez, corregir a presencial, cambiar a consulta y recordar S/90 y presencial tras reinicio. Conservar la entrada original con la categoría escrita por el cliente y la variante sin esa palabra. El perfil A no debe repetirla.
- **L01, L01P, L02 y Follow** deben conservar cambios de tema, modalidad, duración y selección. Comprobar que insistir en una rebaja no registre una compra. **H13V y D08** deben contrastar privacidad, precios públicos y política de rebaja de A y B.
- Separar fallos del motor, de la guarda y del evaluador. Algunas comprobaciones exigen texto literal. Conservar el resultado bruto y documentar cualquier falso positivo. No relajar expectativas durante la corrida.

## Entrega posterior

Crear `docs/validation/BL-A09_GOLDEN_08_R2.md` con SHA, versiones, datos, cobertura, fallos por turno, acciones, notas y revisiones por negocio, costos conciliados y límites. Comparar únicamente turnos observados en ambos intentos. Exigir cero bloqueantes, naturalidad y estilo ≥ 3/5, claridad, continuidad y pertinencia ≥ 4/5 por negocio, y revisar cada nota de 1 o 2. Registrar lo omitido como pendiente. Conservar el informe original, actualizar HANDOFF y la fila BL-A09 del backlog. No declarar aceptada la Puerta A por esta prueba aislada.
