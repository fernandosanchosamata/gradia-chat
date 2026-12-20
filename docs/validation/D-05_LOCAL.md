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
