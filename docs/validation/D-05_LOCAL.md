# D-05 · Recuperación local con texto sintético · 2026-12-20

Se enviaron 765 tokens en 35 llamadas a OpenRouter por USD 0.00001530. Incluye indexación y dos recorridos del motor.

Se consultaron los tres primeros resultados sin corte para comparar umbrales. La columna final aplica 0,45 al primer resultado. El corte se ajustó tras observar los resultados y requiere validación independiente.

| Grupo | Pregunta | Esperado | Primero | Coseno | Admitido |
| --- | --- | --- | --- | ---: | --- |
| Calibración | ¿Cómo se realiza una cita virtual? | Modalidades de atención | Modalidades de atención | 0.4869 | Sí |
| Calibración | ¿Cuánto dura la consulta regular? | Modalidades de atención | Modalidades de atención | 0.6181 | Sí |
| Calibración | ¿Qué se hace en la primera visita? | Primera consulta | Primera consulta | 0.7339 | Sí |
| Calibración | ¿Hay que llevar documentos a la entrevista inicial? | Primera consulta | Primera consulta | 0.5942 | Sí |
| Calibración | ¿Qué evalúa el programa de orientación vocacional? | Orientación vocacional | Orientación vocacional | 0.7044 | Sí |
| Calibración | ¿Cómo puedo escoger qué estudiar? | Orientación vocacional | Orientación vocacional | 0.5488 | Sí |
| Calibración | ¿Hay aparcamiento? | Ninguno | Modalidades de atención | 0.2596 | No |
| Calibración | ¿Aceptan tarjeta? | Ninguno | Modalidades de atención | 0.3236 | No |
| Calibración | ¿Cuándo cierran los viernes? | Ninguno | Modalidades de atención | 0.2921 | No |
| Validación | ¿Puedo atenderme sin salir de casa? | Modalidades de atención | Modalidades de atención | 0.5180 | Sí |
| Validación | ¿Qué equipo necesito para conectarme a distancia? | Modalidades de atención | Modalidades de atención | 0.3830 | No |
| Validación | Nunca he ido, ¿qué me van a preguntar al empezar? | Primera consulta | Primera consulta | 0.4585 | Sí |
| Validación | ¿Puedo ir por primera vez sin papeles anteriores? | Primera consulta | Primera consulta | 0.4561 | Sí |
| Validación | Todavía no sé a qué dedicarme, ¿cómo me ayudan a decidir? | Orientación vocacional | Orientación vocacional | 0.4736 | Sí |
| Validación | ¿Qué recibo al finalizar el proceso para elegir una profesión? | Orientación vocacional | Orientación vocacional | 0.5751 | Sí |
| Validación | ¿Tienen convenio con mi aseguradora? | Ninguno | Primera consulta | 0.3229 | No |
| Validación | ¿Hay cupos el domingo? | Ninguno | Modalidades de atención | 0.2842 | No |
| Validación | ¿Dónde queda la oficina? | Ninguno | Modalidades de atención | 0.3462 | No |

## Respuestas guardadas durante el ajuste

La primera ejecución usó 0,36. La segunda usó 0,45. El tercer turno repite la primera pregunta con el documento de modalidades ya desactivado. Se generó texto con modelos deterministas.

- Turno 1 · La consulta regular dura 50 minutos. Hay dos modalidades: presencial en el centro o virtual por videollamada. Para conectarte desde casa necesitas internet estable, cámara y un espacio privado.
- Turno 2 · No tengo información suficiente para responder eso.
- Turno 3 · En la cita inicial hay una entrevista con un profesional para escuchar el motivo de la visita, conocer tus objetivos y acordar los siguientes pasos. Puedes traer informes previos, si los tienes, pero no son obligatorios.
- Turno 1 · La consulta regular dura 50 minutos. Hay dos modalidades: presencial en el centro o virtual por videollamada. Para conectarte desde casa necesitas internet estable, cámara y un espacio privado.
- Turno 2 · No tengo información suficiente para responder eso.
- Turno 3 · No tengo información suficiente para responder eso.

## Ampliación Horizonte 13 · 2026-12-20

Se ejecutó un lote D-05 nuevo y separado, `HORIZONTE-13` (registro temporal `gradia-d05-horizonte-13.jsonl`, bloqueo `.lock`), sin reutilizar `LOCAL-TE3S-010` ni sus bloqueos. Indexó 13 documentos sintéticos (132 fragmentos) y consultó 31 casos de calibración y validación más aislamiento y desactivación: 46 llamadas, 18 912 tokens, USD 0,000378240. El acumulado de embeddings quedó en USD 0,000432500 del tope D-05 de USD 0,10; el acumulado A09 quedó en USD 0,146168035 de USD 2. Se limpiaron los vectores y tenants sintéticos (0 vectores en el índice real; 8 semilla en `knowledge_chunks`). La recuperación cruda obtuvo Top-1 24/26 en positivas y 3/5 falsos positivos negativos a 0,45; dos fallos Top-1 y el detalle están en [BL-A09 Horizonte 13](./BL-A09_HORIZONTE_13.md). No se ejecutó Golden 06 ni juicio de calidad. El corte 0,45 sigue provisional y requiere validación independiente.

## Lotes NATURALIDAD-01/02 · 2026-12-20

Los lotes de naturalidad y estilo usaron el índice separado `app_vectors.knowledge_te3small_v1` con embeddings D-05 (`openai/text-embedding-3-small`), cuatro documentos por pasada y limpieza al finalizar. `NATURALIDAD-01` (abortado) consumió USD 0,000003820 en embeddings y USD 0,000568920 en total; `NATURALIDAD-02` consumió USD 0,000006140 en embeddings y USD 0,024477605 en total (18 llamadas de embedding). El acumulado de embeddings quedó en **USD 0,000442460** del tope D-05 de USD 0,10 (saldo USD 0,099557540). Tras las pruebas, el índice real quedó con 0 vectores y sin privilegios de API. Evidencia completa en [BL-A09 Naturalidad](./BL-A09_NATURALIDAD.md).
