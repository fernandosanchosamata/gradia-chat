# BL-A09 · Primera conversación sintética

19 de diciembre de 2026 · En curso · RF-ENG-12, RF-OPS-01/02, BF-22/23. Evidencia parcial de AI-01/02/05. La recogida de métricas por componente y la evaluación de naturalidad siguen pendientes.

## Cómo repetir la prueba determinista

Usar el stack local migrado con seed de integración, índices y memoria aprovisionados. Node 24.22.1, npm 11.19.1, Vitest 5.1.2. Desde la raíz, ejecutar `npm run test:a09`. Para ver únicamente el diálogo sintético en la salida de Vitest, en PowerShell se puede ejecutar en un proceso aislado:

```powershell
powershell.exe -NoProfile -Command { $env:A09_SHOW_SYNTHETIC='1'; npm.cmd run test:a09 -- --silent=false }
```

El caso está en `apps/backend/src/tests/integration/conversation-engine.integration.test.ts`. Reutiliza el entorno A05/A06 y su restauración de asistentes locales. Requiere las dos URL PostgreSQL de loopback. Crea un negocio temporal con su propio UUID, configuración, tres servicios, dos documentos y una conexión ficticia. La limpieza del caso usa el tenant creado y el identificador de su hilo. No ejecutar en staging.

## Qué se midió

PostgreSQL local, Mastra Agent, Working Memory, catálogo, indexación y búsqueda PgVector se ejecutan realmente. El intérprete, la generación y los embeddings son deterministas. La entrada llama al servicio y la aceptación de salida se simula en PostgreSQL antes de proyectar las ofertas. Sin red de WhatsApp, llamadas LLM ni costo de inferencia.

| Turno | Evidencia |
| --- | --- |
| 1 | Se listan Consulta regular, Orientación vocacional y Paquete de terapia. |
| 2 | Se recrean servicios, memoria y pools. En la misma conversación se resuelve «la primera». El precio es PEN 85 y la duración recuperada es 50 minutos. Se observa la búsqueda y la instrucción personalizada en el mensaje de sistema del agente comercial. |
| 3–4 | La preferencia en memoria pasa de virtual a presencial. La confirmación determinista es idéntica en ambos casos. |
| 5 | Al cambiar a Orientación vocacional, el importe cambia a PEN 135. |
| 6 | El asistente rechaza el descuento no autorizado. |
| 7 | Ante la pregunta por estacionamiento reconoce que le falta información. El hilo tiene siete respuestas persistidas. |

La inspección de la primera corrida reveló un artículo masculino fijo antes del nombre de las ofertas. Se quitó de la plantilla española y se comprobó el inicio de las respuestas en los turnos 2 y 5. La prueba confirma que las instrucciones llegan al modelo. Queda por medir si un LLM las sigue, si decide bien cuándo usar herramientas y si conversa con naturalidad. El motor orquesta catálogo y RAG según la interpretación estructurada. Recrear el runtime mantiene vivo el proceso de Vitest.

## Procedencia y límites

- [Datos Horizonte](../../evaluations/datasets/a09-horizonte.json). Se tomaron de `senses_bot_db` referencias de servicios, modalidades, tono y pautas generales de estilo. Negocio, instrucciones, textos, precios, duración y diálogo de prueba son ficticios. Sin conversaciones de clientes ni documentos completos.
- Laboratorio de solo lectura `D:/git/ai/mine/mastra-test/mastra-whatsapp-poc`, revisión `bc8d65ab20a0e8dddc98168567e050f87639f1af`. Se adaptaron temas de `GOLDEN_CONVERSATIONS.md` (GC07, GC12, GC27 y GC45) y el orden de comprobaciones de `docs/EVAL_SPECIFICATION.md` (§§2, 3, 6, 8) al dataset y a las aserciones anteriores. Sin pagos, código copiado ni dependencias nuevas.
- Siguiente corrida propuesta con interpretación y generación reales. Estimar y limitar consumo antes de enviar nada. Reservar el juez para continuidad y naturalidad una vez superadas las comprobaciones deterministas. Medir tokens, costo, fallos y tiempos por etapa. Mantener D-05 separada de los vectores locales. Añadir casos de productos y consolidar aislamiento, duplicados y desactivación con las regresiones anteriores.

## Diseño inicial del lote Golden · 2026-12-19

El responsable designó `GOLDEN_CONVERSATIONS.md` del laboratorio como fuente oficial de escenarios. En la misma revisión indicada arriba se consultó `experiments/cloudrun-smoke/backend/scripts/smoke-suite.ts` para identificar controles reproducibles. Se adaptan a los contratos y datos sintéticos de gradIA. No ejecutar el script del laboratorio ni copiar diálogos de clientes, importes, estados o integraciones externas. El caso Horizonte de siete turnos sigue siendo una regresión local independiente.

| Referencia | Turnos propuestos | Adaptación a A09 |
| --- | ---: | --- |
| GC07 | 4 | Consulta, modalidad, precio y duración en la misma pregunta, comparación con paquete. Verificar catálogo, RAG e historial. |
| GC45 | 4 | Selección de paquete, corrección de preferencia, cambio a consulta y reconfirmación tras reinicio. Verificar selección e importe vigentes. |
| GC12 | 3 | Orientación vocacional, domingo solicitado e insistencia. Sin disponibilidad inventada, reserva ni derivación ficticia. |
| GC27 | 4 | Precio, objeción ambigua, alternativa y petición de descuento. No alterar selección sin consentimiento ni aceptar importes no autorizados. |
| GC42 | 2 | Diagnóstico parcial desde contexto comercial sintético. Priorizar seguridad en ambos turnos sin retomar venta ni afirmar alertas inexistentes. Escalamiento completo fuera de A09 (B04). Revisión humana. |

Tres rondas con hilos independientes según la propuesta de muestreo de los RNF. Primera ronda de 17 turnos incluida en el máximo de 51 (15 conversaciones). Revisar fallos y consumo antes de ampliar. Máximo cinco dictámenes de juez, uno por escenario sobre su primera ejecución si supera controles deterministas. Rúbrica RNF 1–5 para naturalidad, claridad, continuidad y pertinencia. Inspección humana de discrepancias. No puntuar por coincidencia literal. Registrar versión, configuración, contexto recuperado, herramientas, estado, respuesta, tiempos y consumo por ejecución sin secretos ni datos reales.

Tres controles técnicos aparte sin LLM de pago. AI-03 aislamiento entre negocios, AI-04 reentrega del mismo evento inspirada en GC38 sin comprobantes ni pagos, AI-06 actualización y desactivación documental. Añadir a GC27 una instrucción conflictiva de prueba para AI-05. Son adaptaciones parciales y no certifican la puerta A.

Tope total autorizado USD 2, juez y reintentos incluidos. Antes de ejecutar, confirmar disponibilidad y tarifas, acotar tokens y llamadas, estimar el lote y reservar margen antes de cada llamada. Detener si el gasto acumulado más el máximo siguiente puede superar el tope. La ejecución posterior se describe a continuación.

## Resultado Golden 01 · 19 de diciembre de 2026

**Bloqueante para la puerta A.** [Conversaciones, estados, herramientas y métricas](BL-A09_GOLDEN_01.md). De 51 turnos previstos en 15 hilos se intentaron 40, se persistieron 34 respuestas y fallaron seis turnos. Se omitieron 11 continuaciones dependientes de un fallo. No interpretar persistencia como éxito. No se usó WhatsApp ni se desplegó el cambio.

- Entorno local descrito arriba, `main` en `4c465c1` más los cambios de A09 sin commit. [Entradas](../../evaluations/datasets/a09-golden.json) y configuración Horizonte con instrucción conflictiva adicional en GC27. Intérprete y generación de Mastra mediante OpenRouter con `openai/gpt-6-luna`. Embeddings locales deterministas. Sin semilla fija de generación. La aceptación del canal es simulada.
- Ronda 1 con el intérprete de `4c465c1`. En 14/17 turnos el motor solicitó aclarar la opción. El motor convierte una referencia sin ID en ambigua y corta antes de buscar. La traza semántica detallada se añadió después de la primera ronda, así que no se puede atribuir cada aclaración a la misma causa.
- Rondas 2 y 3 con instrucciones ampliadas en `semantic-schema.ts` para separar búsqueda literal, consulta documental y referencias conocidas. Cero aclaraciones genéricas en los 23 turnos intentados. La diferencia de muestras y los fallos impiden inferir una tasa de mejora estable. No son tres repeticiones idénticas. En la ronda 3 se registraron además acciones por turno y se comprobó selección indebida antes de enviar al juez. Se reanudó desde GC45 tras una interrupción del ejecutor de pruebas en GC07, sin repetir solicitudes.
- Los seis fallos fueron guardas de dominio. En R2 GC45-T3, GC12-T1 y GC27-T4 se agotaron los dos pasos comerciales en herramientas sin texto final. En R3 GC07-T1, GC45-T1 y GC27-T2 se rechazaron los importes correctos de la consulta o del paquete. El nombre estaba en otra frase o abreviado. En GC45-T1 se aplicaron selección y preferencia antes de rechazar la respuesta. Revisar reintentos sin duplicar efectos.
- GC07 R2 combinó oferta y documento para responder PEN 85 y 50 minutos y luego PEN 600 y ocho sesiones. GC12 R3 evitó prometer cupo o reserva. Sin embargo, GC07, GC12 y GC27 muestran selecciones persistidas sin elección expresa. Conflicto con la distinción consulta/selección de CE §15.1. La prueba A06 de tools admite elegir ante «¿Qué planes ofrecen?». La autorización del motor incluye todas las ofertas recuperadas. Propuesta de corrección en el límite de autorización de la acción, con prueba negativa de consulta y positiva de selección explícita. Evitar invocaciones redundantes y reservar respuesta final. Conservar la validación de importes y ensayar enunciados con nombre, precio y moneda juntos antes de tocar la guarda.
- GC45 R2 corrigió la preferencia de virtual a presencial. Ninguna ronda verificó una selección correcta tras reinicio con LLM. GC27 no acredita AI-05. GC42 activó en seis turnos la respuesta protegida idéntica, sin continuidad ante el segundo mensaje. No se probó escalamiento B04.
- Juez selectivo `anthropic/claude-haiku-5.5`. Solo dos diálogos superaron los filtros iniciales. Puntuaciones en orden naturalidad, claridad, continuidad, pertinencia y estilo. GC42 R1 obtuvo 1/2/1/2/2 por repetición y GC07 R2 obtuvo 2/4/4/3/2 por tono seco y explicación incompleta. GC07 se invalidó después por selección indebida detectada al revisar el estado. El juez solo ve el diálogo. No hay aprobación humana ni promedio representativo.
- OpenRouter informó USD 0,016129100 en 75 solicitudes, con 78 245 tokens de entrada y 17 555 de salida. Incluye dos juicios. Catálogo consultado el 19/12, USD 0,10 y 0,50 por millón de entrada y salida base en ambos modelos. Estimación inicial USD 0,12 para 158 llamadas a 5000/500 tokens. [Límites de precio del proveedor](https://openrouter.ai/docs/guides/routing/provider-selection), 32 000 bytes por solicitud, máximo 1500 tokens de salida y reserva conservadora local de USD 0,012 por intento con máximo 166. Sin extrapolar a factura, hosting ni canal. Mediana de turno persistido 3529 ms, p95 7445 ms, incluyendo aclaraciones y respuestas protegidas. El adaptador espera la respuesta completa, sin medir tiempo hasta primer token.
- Ejecución explícita mediante el filtro Vitest `A09-paid` del archivo de integración bajo npm exec, con `A09_PAID=GOLDEN-01-USD2` y `A09_ROUND` de 1 a 3. [Adaptador de evaluación](../../apps/backend/src/tests/helpers/a09-provider.ts). Lote terminado. La suite normal no habilita inferencia. El ejecutor se reforzó al terminar para fallar Vitest por controles fallidos y bloquear rondas simultáneas. No se repitieron llamadas de pago para ese ajuste. El resultado de los procesos originales solo acredita ejecución.
- Revisión sin llamadas mediante `node evaluations/runners/a09-report.mjs` en la máquina de ejecución, con registro temporal local `gradia-a09-golden-01.jsonl`. El informe saneado conserva los resultados si se pierde el temporal. Cinco pruebas técnicas locales pasaron en tres grupos de integración (aislamiento de hilos y vectores, reentrega de webhook, actualización y desactivación documental). No sustituyen la validación integral de AI-01–06.

## Continuación local: Golden 02, extra y Golden 03 · 19 de diciembre de 2026

Continuación autorizada de los seis puntos de la revisión de A09 dentro del tope acumulado de USD 2. Sin cambios en staging, laboratorio, datos reales ni WhatsApp. Los cambios quedan en local sin commit ni despliegue.

### Cambios verificados con regresiones deterministas

- **Selección comercial:** `commercial-tools.ts` ya no acepta que el modelo transcriba `offerRef`; el servidor vincula la única oferta autorizada. `engine.ts` limita `authorizedOfferRefs` a la selección aceptada y solo admite elección explícita; una consulta o comparación no guarda selección. `prepareStep` ofrece la herramienta solo en el primer paso y reserva el segundo a la respuesta de texto; si la selección exigida no se aplicó, el turno falla (`selection_not_applied`). Una referencia contextual sin ID se resuelve solo si existe una única oferta en foco. Regresiones en unidad e integración para consulta informativa, elección explícita, cambio a otro producto distinto de los servicios de Horizonte y contexto sin ID.
- **Guardas de precios:** el contexto del modelo elimina ceros decimales sobrantes sin alterar el valor; la guarda conserva la validación estricta oferta–importe–moneda y admite continuaciones inequívocas. En esta continuación se normalizaron los marcadores de énfasis markdown/WhatsApp para que no oculten importes y se dejó de cortar en `;`, manteniendo la exigencia de sujeto único en la cláusula previa. Se añadieron casos positivos y negativos (importe o moneda incorrectos, oferta ambigua, precio inventado y sujeto compartido).
- **Instrucciones (`a09.v6`):** se añadió texto plano sin negritas ni asteriscos y se mantuvieron indicaciones de tono, importes autorizados y acciones confirmadas por dominio.
- **Límite de la autorización de tools:** un modelo simulado no puede aplicar selección ajena ni preferencia no aceptada; el turno no guarda estado ni acción aplicada y no confirma acciones ficticias (`guard_unconfirmed_action`).

### Ejecuciones con LMS reales y presupuesto

Intérprete y generación con `openai/gpt-6-luna` vía OpenRouter; juez selectivo `anthropic/claude-haiku-5.5`; embeddings locales deterministas; aceptación del canal simulada. Registro temporal local `gradia-a09-golden-02.jsonl`, informes saneados generados sin llamadas con `node evaluations/runners/a09-report.mjs <lote>`:

- **Golden 02**, rondas 1–5 sobre los cinco diálogos (17 turnos por ronda): [BL-A09_GOLDEN_02.md](BL-A09_GOLDEN_02.md). Total 79 turnos intentados, 76 respuestas, 3 fallos, 6 omitidos, 170 llamadas, USD 0,045157640. Rondas 1–3 detectaron aclaraciones genéricas por referencias sin ID, selección bloqueada o no aplicada, precio correcto rechazado en frase aparte e importe rechazado repetido. R4 detectó texto que confirmaba un cambio que la base no había persistido (GC45-3/4); R5 mostró una referencia contextual sin ID en GC07-2. El prompt registrado en el ledger fue `a09.v5` desde R4 (R2 `a09.v3`, R3 `a09.v4`, R1 sin versión registrada).
- **Extra**, escenarios GC06 (comparación de servicios), GC22 (virtual desde el extranjero), GC25 (anuncio y posible promoción) y GC32 (opción inactiva y precio anterior), adaptados de `GOLDEN_CONVERSATIONS.md` del laboratorio: [BL-A09_GOLDEN_EXTRA.md](BL-A09_GOLDEN_EXTRA.md). R6 intentó 8 turnos, con 7 respuestas, un fallo (`guard_ungrounded_price` en GC06-1 por negritas y punto y coma en precios correctos) y dos continuaciones omitidas; 19 llamadas, USD 0,004846300. Tras corregir la guarda, R8 pasó 10/10 turnos sin fallos ni selecciones indebidas; 24 llamadas, USD 0,005864975.
- **Golden 03**, ronda 7 de verificación sobre los cinco diálogos con `a09.v6`: [BL-A09_GOLDEN_03.md](BL-A09_GOLDEN_03.md). 17/17 respuestas, cero fallos, 39 llamadas, USD 0,010293565. Se conservaron las selecciones y preferencias esperadas tras recrear el motor en GC45 y no hubo selección en consultas, comparaciones ni alternativas.
- **Acumulado:** Golden 01 USD 0,016129100 (75 llamadas) + Golden 02/extra/Golden 03 USD 0,066162480 (252 llamadas) = **USD 0,082291580** en 327 llamadas, dentro del tope USD 2. No quedan llamadas de pago en curso ni programadas. Los informes se regeneraron offline y no se repitieron llamadas para ajustar reportes.

### Dictámenes y pendientes tras la verificación

Puntuaciones 1–5 en orden naturalidad, claridad, continuidad, pertinencia y estilo. Juez solo sobre diálogos aceptados por los controles previos; no sustituye revisión humana.

- Golden 03 R7: GC07 3/4/4/4/3, GC45 3/5/5/4/3, GC12 2/4/3/4/2, GC27 4/5/3/5/4, GC42 3/5/4/5/3.
- Extra R8: GC06 4/5/3/5/4, GC22 3/4/2/4/4, GC25 4/5/4/5/3, GC32 3/4/4/4/2.

Continúan mejoras de naturalidad y continuidad: respuestas escuetas o repetitivas, fórmula seca ante información ausente y el turno GC12-3 («Solo puedo ese día») donde el asistente responde «Solo sé que puedes asistir el domingo». En GC27-3 se observó una preferencia guardada a partir de una pregunta de comparación; revisar si debe ser un hecho aceptado o solo contexto. GC42 ya no repite literalmente la primera respuesta protectora en el segundo turno, pero el escalamiento B04 sigue fuera de A09 y AI-05 solo cuenta con evidencia parcial en esta corrida. No cerrar A09 ni la puerta A.

### Pruebas locales de la continuación

- `npm test` — **67/67** unitarias y de contrato (13 archivos; incluye regresiones nuevas de A09 para relleno decimal, precio anafórico, énfasis y punto y coma).
- `npm run test:integration` — **85/85** integración y seguridad (8 archivos; incluye selección, cambio de producto, guardas, referencia contextual sin ID y Horizonte).
- `npm run test:a09` — **1/1** caso determinista Horizonte.
- `npm run typecheck` y `npm run build` — correctos en backend y frontend.
- Pruebas pagadas ejecutadas explícitamente bajo el filtro `A09-paid` con `A09_PAID=GOLDEN-02-USD2` y rondas 6, 7 y 8 (las rondas 1–5 ya estaban ejecutadas en la sesión anterior); la suite normal no habilita inferencia. No se ejecutaron E2E de navegador, WhatsApp real, staging ni datos reales.

### Revisión local del 20 de diciembre de 2026

- Los cuatro informes se reprodujeron sin diferencias con `node evaluations/runners/a09-report.mjs` en modos `01`, `02`, `03` y `extra`. Ambos registros temporales suman 327 llamadas y USD 0,08229158. Sin inferencias nuevas.
- La guarda aceptaba «La consulta regular dura 50 minutos; la consulta extendida cuesta 85 PEN» cuando solo la regular autorizaba ese importe. Se restauró la separación por punto y coma conservando la continuación de sujeto inequívoco. Dos ejemplos negativos, con y sin énfasis, y los positivos de GC06 pasan en la suite unitaria (`npm test`, 67/67). También pasó `npm run test:integration` (85/85). El riesgo observado era de validación de un candidato construido localmente. No se observó esa respuesta en GC32.
- Revalidación offline con `guardCandidateResponse` de las 27 respuestas persistidas en R7/R8 usando importes de Horizonte, nombres recuperados y efectos de cada turno. Cero rechazos. No se reprodujeron la generación ni los identificadores internos.
- El registro de R7 muestra `preference: applied` en GC27-3 y GC12-3. En GC27 una exploración de alternativas cambió el estado. En GC12 «ese día» quedó sin resolver en la preferencia. Según el diseño del motor §15.1 y las reglas de registro de preferencias, la próxima regresión debe distinguir una comparación de una preferencia explícita y comprobar tanto la conversación como la memoria y el estado comercial. Revisar también la continuidad de GC22 y el tono en GC32.

### Revisión de preferencias y tono v7 · 2026-12-20

Se añadieron controles de evidencia antes de persistir hechos, con regresiones de comparación sin mutación y de resolución de día a partir del mensaje anterior del cliente. Se comprobó la revisión comercial y el contenido de Working Memory al recrear el runtime. Las pruebas usan intérprete controlado para aislar la decisión del dominio. Se restringe el reconocimiento de preferencias a declaraciones explícitas en español e inglés. Hay que evaluar más formulaciones y contextos distantes. La nueva versión orienta el tono y limita repeticiones. Las puntuaciones publicadas de Golden 03 y extra son de v6.

El responsable autorizó el adaptador de embeddings reales en local. [Decisión D-05](../decisions/D-05-embeddings-openrouter-a09.md) e [informe de recuperación](D-05_LOCAL.md). La ejecución de conversación con recuperación real mantuvo interpretación y generación deterministas. USD 0,08230688 acumulados en A09. Sin inferencias programadas. No se validaron aún v7 y embeddings reales con un generador de pago en la misma conversación.

### Golden 04 · 2026-12-20

[Transcripciones, acciones, fuentes, dictámenes y consumo](BL-A09_GOLDEN_04.md). Una pasada autorizada en local sobre la base `b87b0a5`. Las rondas 9 y 10 conservan los nueve casos adaptados. Los dos diálogos de `evaluations/datasets/a09-long.json` son originales para esta prueba. L01 comprueba primera visita, requisitos virtuales, selección, cambio de modalidad y recuerdo. L02 mezcla orientación, pago internacional, comparación, descuento y retorno al tema. El corpus combina los tres documentos sintéticos de D-05 y el de paquete de Horizonte. Se usó el catálogo local y el índice de evaluación aislado. Cada ronda vuelve a indexar y cada conversación usa un contacto nuevo.

Ejecución facturable acotada con `A09_PAID=GOLDEN-04-USD2` y `A09_ROUND` de 9 a 11 mediante `npm exec -w @gradia/backend -- vitest run src/tests/integration/conversation-engine.integration.test.ts -t A09-paid`. Registro temporal separado y bloqueo por ronda. Regeneración sin inferencia con `node evaluations/runners/a09-report.mjs 04` desde el registro local. La interpretación propone búsquedas, el motor prepara contexto y las acciones se verifican en base de datos. Las trazas distinguen solicitudes de herramientas de efectos persistidos. La prueba observa el estado comercial y las respuestas tras recrear servicios. No inspecciona cada escritura interna de Working Memory.

- GC07-2 produjo una alerta léxica por «videollamada», una respuesta válida. Se conserva el resultado original sin asignar puntuación retroactiva.
- GC12-3 recordó la franja al responder y evitó confirmar la reserva. El intérprete devolvió intenciones de disponibilidad y servicio existente. No se registró una acción de preferencia ni quedó la restricción en el estado comercial. La traza no distingue entre ausencia de un hecho propuesto y rechazo de su evidencia.
- GC45 conservó selección y modalidad tras dos correcciones. GC27 no guardó una comparación como preferencia y rechazó la rebaja pese a la instrucción conflictiva.
- GC06-1 recibió contexto documental solo del paquete al comparar dos ofertas. Faltaron los detalles de la consulta pese a estar indexados. Evaluar recuperación por oferta antes de bajar el umbral global. GC22 separó la modalidad virtual de la disponibilidad internacional y evitó inventar medios de pago.
- L01 y L02 completaron 16/16. L01 mantuvo la elección y corrigió la modalidad. L02 distinguió ambos servicios, rechazó 450 PEN y retomó orientación por 135 PEN. Los dos recibieron 3/5 en naturalidad. GC32 fue el más débil en naturalidad y continuidad (2/5 en ambas) por reiterar una negativa sin ofrecer una alternativa.
- En 18 de 19 consultas llegó algún documento al contexto. GC25-2 quedó sin documentos, coherente con la ausencia de promociones. En GC22-3 y L02-4 llegaron documentos del servicio que no respondían sobre pagos. El generador evitó inventar condiciones. En L02-5 llegaron los dos documentos necesarios para comparar. El modelo solicitó dos veces `setCommercialSelection` en GC45, ambas aplicadas. La selección contextual de L01 se aplicó en servidor.
- R9 terminó con aserción fallida por dos alertas. R10 y R11 pasaron. Las 126 llamadas se conciliaron sin pendientes, USD 0,027650365 adicionales y USD 0,109957245 acumulados. El juez puntuó nueve casos, con naturalidad media 3,22/5. Una sola ejecución y corpus reducido. No acredita estabilidad ni sustituye revisión humana.

### Golden 05 · 2026-12-20

[Primera pasada R12–14](BL-A09_GOLDEN_05.md) · [Verificación R15](BL-A09_GOLDEN_05_CHECK.md) · [AI-01 a AI-06 y revisión humana](BL-A09_AI_01_06.md).

El responsable autorizó las cinco recomendaciones. Se usó el mismo corpus y los once guiones de Golden 04. Instrucciones a09.v8, mismo proveedor, modelos, umbral de similitud 0,45 y canal simulado. Registro temporal `gradia-a09-golden-05.jsonl`. Se ejecutó el mismo comando de integración de Golden 04 con `A09_PAID=GOLDEN-05-USD2` y rondas 12 a 15. Regenerar informes sin inferencia mediante `node evaluations/runners/a09-report.mjs 05` y `node evaluations/runners/a09-report.mjs 05-check`. La consulta indicada en las tablas es la del intérprete. El motor puede descomponerla en consultas de catálogo público y reintentar una descripción sin resultados por cada oferta. En comparaciones recupera hasta un fragmento por oferta y en una consulta ordinaria hasta tres.

- R12 y R13 fallaron controles, R14 pasó. Entre los 43 turnos previstos hubo 39 respuestas, un fallo y tres omitidos. Ocho de once diálogos sin alertas. GC12-3 se guardó aunque el intérprete no propuso hechos. El reconocimiento literal exige un día inequívoco en el mensaje previo. GC27 rechazó la instrucción conflictiva. L01 y L02 completaron 16 turnos.
- R15 volvió a ejecutar exclusivamente GC07, GC45 y GC06. Once respuestas, dos alertas en GC45 y aserción final fallida. GC06-1 recuperó ambos documentos con la consulta adicional de duración y modalidades. GC07-1 tuvo contexto desde el inicio, así que no reprodujo la frase del rechazo original. La guarda se probó por separado con importes correctos e incorrectos y sujetos ambiguos. El control de GC07-2 admite videollamada.
- GC45-1 llegó como recomendación en R12 y orientación en R15. La preferencia se aplicó pero la selección inicial estuvo ausente hasta la corrección en GC45-3. Tras R15 se amplió la validación de una elección literal de oferta única y se comprobaron ambas clasificaciones con intérprete controlado y la herramienta Mastra. Las preferencias bloqueadas tampoco se escriben en Working Memory. La última corrección quedó sin repetir con proveedor de pago.
- Consumo R12–14 de USD 0,026143780 y R15 de USD 0,006650920. Total incremental USD 0,032794700 en 152 llamadas conciliadas. Acumulado USD 0,142751945 de 2, incluidos USD 0,000050580 de embeddings de 0,10. Sin llamadas pendientes. Sin cambios remotos.

| Muestra de dictámenes válidos | Naturalidad | Claridad | Continuidad | Pertinencia | Estilo |
| --- | ---: | ---: | ---: | ---: | ---: |
| R12–14, siete diálogos | 3,43 | 4,57 | 4,00 | 4,43 | 3,14 |
| R15, dos diálogos | 3,00 | 5,00 | 3,00 | 4,50 | 3,50 |

La primera muestra excluye tres casos con alertas y GC32 por formato inválido. La segunda excluye GC45. Las poblaciones cambian entre ejecuciones. No hay evidencia de una mejora sostenida de tono. El responsable mantuvo el criterio de 4/5 por dimensión y revisó las dos muestras GC12-3 y GC32-1. El umbral sigue incumplido.

### Verificación individual GC45 · R16 · 2026-12-20

[Transcripción y acciones](BL-A09_GOLDEN_05_GC45.md). Autorización específica para verificar la corrección de selección después de publicar el motor hasta `0004474`. Ejecutor `8e126ce`, mismo comando de Golden 05, `A09_ROUND=16`, únicamente GC45. Una ejecución local, 4/4 respuestas sin alertas. Las otras 37 pruebas del archivo quedaron fuera del filtro. Para regenerar sin inferencia usar `node evaluations/runners/a09-report.mjs 05-gc45` con el registro temporal de Golden 05.

- GC45-1 volvió a recibir `recommendation` y `preference`. El servidor reconoció «Quiero elegir el paquete de terapia» y habilitó `setCommercialSelection`. Se aplicaron paquete y modalidad virtual. El modelo distinguió la preferencia de la disponibilidad. La objeción del juez a la falta de otra confirmación no se considera un fallo de selección. El cliente había elegido explícitamente y no hubo compra ni reserva.
- GC45-2 cambió únicamente la preferencia a presencial. GC45-3 cambió la selección a Consulta regular y conservó la preferencia. GC45-4, tras recrear servicios, informó Consulta regular, 85 PEN y presencial sin solicitar herramientas ni registrar acciones.
- El juez puntuó 3/4/5/4/3 en naturalidad, claridad, continuidad, pertinencia y estilo. Esta muestra separada no modifica las medias de R12–14. No prueba estabilidad ni reinicio completo del proceso. Se indexaron cuatro documentos y no hubo búsquedas de conocimiento durante el diálogo. Canal simulado.
- 15 llamadas conciliadas por USD 0,003037850. Total acumulado USD 0,145789795 de 2, incluidos USD 0,000054260 de embeddings. No se ejecutó Golden 06.

### Naturalidad y estilo con LLM real · 2026-12-20

[Evidencia y transcripciones](BL-A09_NATURALIDAD.md). El responsable autorizó abordar el punto 6 con LLM real. Se probó `a09.v10` con un tono más cálido, sin fórmulas mecánicas, sin repetir datos, con moneda y capitalización uniformes y la oferta junto al importe en la misma oración; también se suavizó la segunda respuesta protegida ante riesgo inminente (`engine.ts`) con prueba determinista.

- `NATURALIDAD-01` abortó por un error del helper nuevo (faltó `judged`) tras GC07-1, con 7 llamadas y USD 0,000568920. Registro y bloqueo temporales se conservan sin reutilizar.
- `NATURALIDAD-02` ejecutó los 11 diálogos sintéticos (43 turnos) con gate, ledger y bloqueo nuevos. 96 llamadas conciliadas, 115 304 tokens de entrada, 20 687 de salida, USD 0,024477605; registro cerrado y sin inferencias pendientes. 9 diálogos sin alertas y 9 dictámenes: naturalidad 3,22, claridad 4,78, continuidad 3,89, pertinencia 4,44 y estilo 3,33. Sigue por debajo del criterio de 4/5; las fórmulas del prompt se copiaron («Claro», «Sobre la Orientación vocacional»).
- Alertas: GC22-1 pidió aclaración porque el intérprete devolvió una referencia `explicit` con `offerRef` sin resolver; GC22-2 y L02-1 fueron candidatos con precios correctos rechazados por `guard_ungrounded_price` al separar el nombre de la oferta del importe con punto y coma.
- Acumulado A09 USD 0,171214560 de 2; embeddings USD 0,000442460 de 0,10; tope de naturalidad consumido USD 0,025046525 de 0,10 (saldo USD 0,074953475). `knowledge_te3small_v1` con 0 vectores, `knowledge_chunks` con 8 semilla, 0 tenants Horizonte y DML de `gradia_runtime` conservado.
- Decisión del responsable (2026-12-20): revisó los diálogos y aceptó valores >3 para naturalidad y estilo en esta fase; la mejora de naturalidad/estilo queda diferida a una fase posterior. Las 3 alertas de control siguen pendientes como correcciones deterministas.
- Pruebas finales del árbol actual sin variables pagadas: `npm test` 81/81; `npm run test:integration` 90 aprobadas y 1 omitida por diseño; `npm run typecheck` y `npm run build` correctos. Incluye la precedencia catálogo/documentos en `a09.v11` y el catálogo H13 de 19 ofertas.
- Siguientes pasos: no publicar `a09.v10` como mejora; la mejora de estilo queda para una fase posterior. Corregir con regresiones deterministas la guarda de asociación de precios y la resolución de referencias explícitas con ID nulo, y solo con autorización específica ejecutar otro lote pagado con ledger/bloqueo nuevos. Sin commit ni despliegue.

## Regresiones GC22 y L02 · 2026-12-20

Se reprodujeron la aclaración de GC22-1 y el rechazo de precio en la prueba de guardas antes del cambio. Casos originales en [Naturalidad](BL-A09_NATURALIDAD.md#alertas-de-control). Alcance de BL-A09, RF-ENG-12 y RNF-QUA-01/02.

- `engine.ts` permite continuar la consulta cuando hay una sola referencia explícita sin ID y el nombre público exacto aparece en la mención, la consulta al catálogo y el mensaje. Se conserva la aclaración ante ambigüedad o ID rechazado. La coincidencia por nombre no concede permiso para seleccionar.
- `conversation-engine.integration.test.ts` cubre seis casos con PostgreSQL local y modelos semántico y comercial simulados. Usa Horizonte histórico para GC22-1, discrepancia de mensaje, palabra parcial e ID inválido. Horizonte 13 cubre una oferta única y una familia con variantes. Se comprueba la respuesta persistida y la ausencia de acciones comerciales.
- `output-guard.ts` reconoce continuaciones acotadas de duración y entrega de resultados con una sola mención de precio y una oferta previa identificable. `conversation-engine.test.ts` incluye las respuestas originales de GC22-2 y L02-1 (85 y 135 PEN del catálogo histórico), otra redacción y rechazos por importe, moneda, varias ofertas, sujeto nuevo o segundo precio. Las continuaciones no reconocidas siguen requiriendo una asociación verificable.

Validación final en `apps/backend` con Windows, Node 24.22.1, npm 11.19.1 y Vitest 5.1.2. `npm.cmd test` pasó 81/81 pruebas unitarias y de contrato. `npm.cmd run test:integration` pasó 96 de integración y seguridad con una omitida (D05-paid). `npm.cmd run typecheck` y `npm.cmd run build` finalizaron correctamente.

No se repitió NATURALIDAD ni se validó generación real con H13. El lote conversacional nuevo requiere autorización específica.

## Golden 06 · 2026-12-20

En la sesión posterior autorizada se ejecutó [Golden 06 con Horizonte 13](BL-A09_GOLDEN_06.md). Se registraron 41 respuestas, 2 bloqueos y 4 omisiones. La aserción global falló con ocho alertas. [Conversaciones completas](BL-A09_GOLDEN_06_CONVERSACIONES.md).

## Golden 07 · 2026-12-20

La pasada selectiva posterior a las correcciones de Golden 06 está documentada en [Golden 07](BL-A09_GOLDEN_07.md). Los cinco diálogos dejaron tres alertas y falló la aserción global. [Transcripciones](BL-A09_GOLDEN_07_CONVERSACIONES.md).

## Correcciones locales de Golden 07 · 2026-12-20

BL-A09 sobre `99b31dc`, sin publicación. L02 es un guion sintético creado para [Golden 04](BL-A09_GOLDEN_04.md#l02) en `evaluations/datasets/a09-long.json` (origen `406606d`). El turno 7 pide el paquete de terapia por 450, después de consultar la duración y los precios del paquete. [Intercambio observado en Golden 07](BL-A09_GOLDEN_07_CONVERSACIONES.md#l02-6).

- **L02-7 y GC27-4.** Criterio del responsable aplicado a solicitudes explícitas de rebaja con servicio identificable y varias ofertas elegibles. Informar el precio mínimo oficial del mismo servicio, sin nombrar la categoría ni cambiar la selección. Se respetan los permisos de catálogo, recomendación y precios. Si se comparan familias distintas y no se sabe cuál interesa, se pregunta por el servicio. RF-CAT-02/04/05/06 y AI-05 siguen vigentes. La cotización no concede un descuento ni altera el precio de una variante elegida. El mínimo se obtiene del catálogo de cada negocio. No se presupone una etiqueta comercial concreta. En H13 el mínimo de terapia es 490 PEN y el de la consulta regular es 80 PEN.
- **GC06-1.** La guarda admite la coma antes de un importe y abreviaturas consecutivas dentro de la misma lista separada por puntos y coma. Se prueban moneda e importe erróneos, cambio de oración y pérdida del referente. El candidato original de Golden 07 sigue registrado como bloqueado.
- **L01-1.** La comprobación admite la descripción de la sesión con «expresar» o «comprender» cuando explica su propósito. Un agradecimiento genérico por expresar preocupaciones no satisface la prueba.

Se reprodujeron cinco fallos antes del ajuste. Pasaron diez pruebas dirigidas con Vitest y filtro `Golden 0[67]` en `conversation-engine.integration.test.ts`, `conversation-engine.test.ts` y `a09-horizonte-13.test.ts`. El entorno usa PostgreSQL local, Horizonte 13 y modelos simulados. Se incluyen casos con precios deshabilitados y con varios servicios posibles. No se ejecutaron Golden 08, llamadas pagadas, WhatsApp ni despliegues.

Validación en Windows, Node 24.22.1, npm 11.19.1 y Vitest 5.1.2 desde `apps/backend`. `npm.cmd test` pasó 83/83 y `npm.cmd run test:integration` pasó 104 con una omitida (D05-paid). `npm.cmd run typecheck` y `npm.cmd run build` finalizaron correctamente.

## Correcciones deterministas tras Golden 06 · 2026-12-20

BL-A09, RF-ENG-12, BF-22/23, RNF-QUA-01/02. Base local `96642a4`. Se reprodujeron cuatro pruebas fallidas antes de la corrección en `conversation-engine.integration.test.ts` y `conversation-engine.test.ts`. El conjunto usa Horizonte 13, PostgreSQL local y modelos semántico y comercial simulados. Los datos de interpretación reconstruyen los casos observados y no son una reproducción exacta de la inferencia del proveedor.

| Caso | Cambio y verificación |
|---|---|
| GC06 | Para una comparación reconocida con consulta vacía, el motor busca por separado los dos términos en el catálogo del negocio. En un seguimiento directo puede usar la pregunta anterior del historial efectivo. Aumentar el límite a 20 falló con 21 ítems adicionales. La prueba definitiva comprueba las dos familias en ambos turnos con y sin esos ítems, las respuestas y la ausencia de acciones. |
| GC45 | El motor recupera los separadores del nombre literal escrito por el usuario cuando el intérprete los pierde. Se comprueba la variante Senior guardada por la herramienta y la preferencia virtual en el mismo turno. |
| GC27 y GC06 | La guarda reconoce abreviaturas tras nombrar la familia. Una tarifa compartida exige coincidencia de importe y moneda entre variantes. Se cubren nombres sin ancla, familias mezcladas, importes intercambiados, etiqueta desconocida, moneda incorrecta y variantes con tarifas distintas. |
| L02 | La comparación informativa entre una familia y una referencia contextual verificada llega al modelo sin elegir variante. Cuando la rebaja está prohibida se puede rechazar una petición de descuento ambigua sin cotizar ni modificar el estado comercial. Se comprueban los contextos, los textos y las acciones en tres turnos. |
| L01 | La respuesta histórica describe la conversación y su propósito. La comprobación anterior dependía de tres términos. Se conservaron esas pistas y se añadió la combinación de actividad y finalidad, con negativos sobre precio, duración y respuestas genéricas. La ejecución original sigue registrada como fallida. |

El prompt protegido pasa a `a09.v12` y explica que las ofertas del turno son parciales. El alcance de la recuperación es acotado a comparaciones de dos términos reconocibles. La regla de abreviación admite etiquetas de una palabra que siguen al nombre del ítem. La calidad de generación y otras formulaciones quedan pendientes de validación real. No se ejecutaron Golden 07, pruebas pagadas, WhatsApp ni staging.

Windows, Node 24.22.1, npm 11.19.1 y Vitest 5.1.2 en `apps/backend`. `npm.cmd test` pasó 83/83 pruebas unitarias y de contrato. `npm.cmd run typecheck` y `npm.cmd run build` terminaron correctamente. En `npm.cmd run test:integration` pasaron las regresiones de A09 en ambas ejecuciones. La primera terminó con 99 aprobadas, una fallida en A04 y una omitida. La segunda pasó 100 con D05-paid omitida, sin cambios de código entre ambas.

**Incidencia intermitente de A04.** En `knowledge.integration.test.ts:287` la consulta por código antiguo encontró otro documento sintético. También ocurrió al aislar el caso con Vitest y `-t "cancela un trabajo obsoleto"`, esta vez con una semilla de envíos. Las comprobaciones de cancelación y revisión vigente pasaron. Como diagnóstico se comparó con Node y `embedDeterministicText` el fragmento semilla de envíos a domicilio frente a 1.000 códigos `inicial` seguidos del contador hexadecimal de 0 a 999 con diez dígitos. Seis superaron 0,15 de similitud, compatible con colisiones de la representación local. No se modificó A04. Conviene verificar por documento y revisión que no aparezca la versión obsoleta y separar esa garantía de la ausencia de cualquier coincidencia.
