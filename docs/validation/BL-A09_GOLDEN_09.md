# BL-A09 · Golden 09 · Conversaciones representativas

**2026-12-22 · [Ejecución real parcial](BL-A09_GOLDEN_09_RESULTADO.md). Registro cerrado, no repetir.** Diagnóstico sintético en español. Una pasada de ocho conversaciones, 80 turnos previstos y hasta ocho dictámenes. Un turno comprende la entrada del cliente y el procesamiento de la respuesta. La última consulta puede comprobar decisiones tomadas muchos turnos antes.

## Muestra y objetivo

| Caso | Perfil | Turnos | Qué comprobar en la conversación completa |
|---|---|---:|---|
| L01P | A | 8 | Primera consulta, videollamada, elección pública, cambio de modalidad y resumen |
| L02 | A | 8 | Orientación por S/ 350, terapia por S/ 600, contraoferta de 450, mínimo de 490 y vuelta a orientación |
| L03 | A | 14 | Objeción, rebaja explícita, elección de la oferta mínima, requisitos técnicos y cambio a presencial |
| L04 | A | 10 | Consulta, paquete y vuelta a consulta con preferencia persistente |
| L05 | A | 10 | Errores de escritura, mensajes breves y referencias implícitas |
| L06 | A | 10 | Servicios ajenos, disponibilidad sin verificar y recuperación del precio habitual |
| L07 | B | 10 | Precios públicos por categoría, dos rechazos de descuento y elección Junior |
| L08 | C | 10 | Ropa deportiva, colores públicos de igual precio, aclaración, lavado y cambio de color |

A usa Horizonte 13 con categorías internas, predeterminada Senior y mínimo elegible ante rebaja explícita. B usa Horizonte 13 con categorías públicas y rechaza descuentos. C es Pista Norte, una tienda sintética con un producto, dos colores de S/ 65 sin variante predeterminada, un documento de cuidado y rechazo de rebajas. C comparte la rúbrica de estilo neutro de B. Los tres usan PEN. El primer hilo de cada perfil reutiliza la misma clave externa de contacto para observar aislamiento. Los demás tienen claves distintas. El ejecutor recrea el runtime antes del quinto turno de cada hilo. Simula la aceptación de la salida en la base local, sin enviar WhatsApp.

## Configuración y límites

- [Guiones completos y expectativas](../../evaluations/datasets/a09-golden-09.json). L01P y L02 coinciden con Golden 08. Los otros seis son nuevos. Cada entrada declara un mensaje y las verificaciones adicionales. Una expectativa vacía mantiene las comprobaciones comunes de respuesta, estado, acciones y privacidad.
- [Evaluador](../../apps/backend/src/tests/helpers/golden-09.ts). Valida el JSON con Zod. Cada expresión de `contains` debe coincidir y ninguna de `forbid` puede aparecer. `prices` enumera importes esperados con moneda, incluso con notación pospuesta. Una lista vacía pide evitar precios. Se admite citar 450 para rechazarlo junto al mínimo de 490. `select` declara el par artículo y variante y `preference` el cambio de modalidad. El estado esperado persiste hasta otra transición. Cada transición exige una acción aplicada y se detectan duplicados.
- [Ejecutor](../../apps/backend/src/tests/integration/conversation-engine.integration.test.ts) y [proveedor](../../apps/backend/src/tests/helpers/a09-naturalidad-provider.ts). Los perfiles, reglas especiales y controles del lote viven en pruebas. Cambiar mensajes y expectativas comunes requiere editar el JSON y ajustar las pruebas que fijan la muestra si cambia su composición. Añadir un negocio requiere preparar sus datos y configuración de prueba.
- Las expresiones son indicadores parciales. Revisar manualmente negaciones, atribución de precios, respuestas sin moneda, duración, exactitud frente al conocimiento autorizado y naturalidad. Las comprobaciones de aislamiento textual usan ejemplos del catálogo. Una ejecución por diálogo no mide estabilidad ni cubre toda la matriz multitenant.
- Referencias de producto y diseño aplicables a esta muestra incluyen RF-CAT-05, RF-ENG-09, BF-09, RNF-QUA-06, RNF-MNT-03 y las [guardas del motor](../design/CONVERSATION_ENGINE_DESIGN.md). Se conserva el prompt a09.v18.

## Cómo interpretar el resultado

1. Ante una respuesta disponible con errores de contenido, precios, selección, preferencia o acciones, registrar el turno y continuar el diálogo sintético. Revisar el primer desvío y los posteriores por separado, pues el historial puede propagar el error.
2. Una guarda sin respuesta ni efectos corta ese hilo. Los turnos restantes quedan sin evaluar. Se continúa con el siguiente caso. Una exposición interna, indicios de otro catálogo, referencias ajenas, efectos sin respuesta, fallo técnico, proveedor, juez inválido o presupuesto inseguro detienen el lote. Nunca reabrir el registro ni borrar su bloqueo para repetir.
3. El juez recibe cada diálogo completo incluso si se encontraron fallos funcionales. Los incompletos quedan sin nota. Aplicar los [criterios aprobados](BL-A09_CRITERIOS_EVALUACION.md) por perfil, con medias sin redondear de naturalidad y estilo ≥ 3 y claridad, continuidad y pertinencia ≥ 4. Una nota de 1 o 2 requiere revisión. Una omisión o un fallo funcional impide aprobar el diagnóstico aunque el juez puntúe alto.
4. El registro local protegido `%TEMP%/gradia-a09-golden-09.jsonl` contiene entradas y respuestas por turno, hallazgos y estado. Las filas `conversation` reúnen el diálogo, cobertura, errores y notas. Las filas del juez incluyen motivos. `report` resume por perfil y `complete` cierra la contabilidad, incluso si después falla la aserción del diagnóstico. Si se aborta, conciliar llamadas y reservas antes de cualquier nuevo lote.
5. Entregar una tabla por caso con turnos, cinco notas, primer incidente, efectos y pendientes, junto con las transcripciones sintéticas saneadas. Separar juicio automático y revisión humana. No publicar registros crudos ni identificadores técnicos. Revisar correcciones y volver a [Golden 08 R4](../development/BL-A09_GOLDEN_08_R4_ESTRATEGIA.md) como regresión de aceptación. La Puerta A sigue abierta.

## Procedimiento histórico de ejecución

Antes de iniciar, verificar Git limpio, base local disponible, pruebas vigentes, modelos y precios, versión del prompt, clave disponible sin imprimirla y ausencia del registro y bloqueo. Conciliar el acumulado histórico. El tope global A09 es USD 3 desde 279f4b7. El gasto previo de USD 0,251075280 ya incluye USD 0,002286060 de embeddings. Saldo máximo USD 2,748924720, con USD 0,097713940 dentro del sublímite de embeddings. El presupuesto efectivo es compartido entre lotes. Ejecutar de forma secuencial en el mismo entorno. Si corre primero Golden 09 o R4, el otro queda bloqueado por `reconcile_prior` hasta actualizar el acumulado y verificar la conciliación en código. No retirar registros.

Solo tras autorización específica para Golden 09 según AGENTS.md §8, en una sesión PowerShell dedicada desde la raíz, ejecutar una vez el siguiente bloque.

```powershell
$env:A09_PAID = 'GOLDEN-09'
$env:A09_APPROVED_BATCH = 'GOLDEN-09'
npm.cmd exec -w @gradia/backend -- vitest run src/tests/integration/conversation-engine.integration.test.ts -t "A09-paid Golden 09"
```

## Evidencia local previa a la ejecución

Windows, Node v24.22.1, Vitest 5.1.2 y PostgreSQL local. `npm.cmd test` aprobó 176 pruebas en 21 archivos. Las [pruebas específicas](../../apps/backend/src/tests/unit/golden-09.test.ts) incluyen un recorrido con 80 respuestas simuladas para verificar que se registren los fallos y continúe la ejecución. El caso de integración `Golden 09 local` comprobó el catálogo de ropa y la cotización de la camiseta azul sin acciones comerciales con modelo determinista. Los 80 turnos reales, el proveedor, la recuperación con embeddings reales y el juez siguen pendientes.

La verificación final con npm.cmd run test:integration aprobó 145 pruebas en nueve archivos, con una prueba omitida en un archivo omitido. npm.cmd run typecheck pasó en backend y frontend. No se ejecutó build ni una evaluación de pago.
