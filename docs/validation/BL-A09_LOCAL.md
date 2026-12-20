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
