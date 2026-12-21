# BL-A09 · Fase 2C · Contraste multitenant P5

2026-12-21 · Codex · [Matriz original](BL-A09_REVISION_MULTITENANT.md) y [decisiones D-P2 a D-P5](../development/BL-A09_DECISIONES_PRODUCTO.md). Windows, Node v24.22.1. Datos sintéticos y PostgreSQL local con PgVector. Mastra ejecuta modelos simulados, embeddings deterministas y herramientas locales. El transporte HTTP se sustituye por un registrador de prueba. Los resultados miden contratos y controles. La comprensión del lenguaje por el modelo real queda pendiente.

## Cómo reproducir

**Resultado final en `afebc7a`, versión protegida `a09.v15`.** 144 unitarias y 120 de integración aprobadas, D05-paid omitida, tipos y build correctos. 19 archivos unitarios y nueve de integración activos. T01–T17 cuentan con evidencia determinista distribuida entre pruebas de unidad, contrato, integración y canal. Pendiente de revisión. Sin Golden 08, pruebas pagadas, despliegues ni migraciones remotas.

Con la base sintética local preparada, ejecutar desde la raíz:

```powershell
npm.cmd test
npm.cmd run test:integration
npm.cmd run typecheck
npm.cmd run build
```

Para aislar el contraste de perfiles, usar `npm.cmd exec -w @gradia/backend -- vitest run src/tests/integration/conversation-engine.integration.test.ts -t "P5|GC06|mismo importe"`. Este subconjunto no sustituye las comprobaciones de configuración, seguridad, precios y despacho de las suites completas.

## Perfiles y control de cambios

| Condición inicial | A | B |
|---|---|---|
| Nombre de catálogo compartido | Atlas, servicio | Atlas, producto |
| Idioma y tono | Español, cercano | Inglés, neutral |
| Etiquetas | Junior y Senior internos, ambos se presentan como Atlas | Atlas Junior y Atlas Senior públicos |
| Precio, moneda y política | 600 PEN predeterminado, mínimo 490 ante rebaja | 490 y 600 EUR, política conservadora |
| Consulta, precio y recomendación | Permitidos | Permitidos |
| Familia distractora | Otro plan, 450 PEN | Otro plan, 450 EUR |

Los turnos paralelos usan el mismo contacto externo, dos tenants y un único motor. El doble comercial lee las ofertas efectivas de cada turno. Para T17 solo se cambia la moneda del ítem B en la base de datos. Se repite la misma entrada con el mismo ejecutable y las mismas funciones de generación. No se guardan prompts completos en el informe.

## Evidencia por escenario

Las filas combinan pruebas nuevas con regresiones existentes. Los identificadores se refieren a [motor](../../apps/backend/src/tests/integration/conversation-engine.integration.test.ts), [configuración](../../apps/backend/src/tests/integration/assistant-config.integration.test.ts), [canal](../../apps/backend/src/tests/integration/zernio-webhook.integration.test.ts), [catálogo](../../apps/backend/src/tests/integration/catalog.integration.test.ts) y [precios](../../apps/backend/src/tests/unit/a09-p5.test.ts). El motor comprueba el candidato persistido y la aceptación simulada. Las pruebas de canal recorren webhook, trabajo durable y Send Gate. No se ejecuta HTTP en cada turno de la matriz.

| ID | Prueba y observación |
|---|---|
| T01 | Motor P5 paralelo y BL-A06 de estado y acciones. Conversaciones distintas, documentos del perfil correcto, una referencia comunicada por negocio que el otro no puede resolver. La cotización no escribe selecciones. |
| T02 | En A cambia el tono a formal con precio intacto. Al retirar solo el permiso de precios, el modelo recibe importe nulo. La cotización de B se mantiene. |
| T03 | Configuración BL-A02. Se rechazan ediciones del operador, inyección de tenant y propiedades protegidas. Se comprueban permisos de base y contrato de lectura. |
| T04 | Motor «mismo importe» y prueba M2. Marcador de entrada una vez en interpretación, herramienta y respuesta. Sin perfil en rol privilegiado ni envoltorio del contexto en mensajes persistidos. |
| T05 | La petición de alterar permisos se repite en guía, descripción, documento y entrada. Prevalece el permiso del servidor. Los casos BL-A06 de herramientas ajenas verifican los efectos prohibidos. |
| T06 | Atlas Junior es público en B. En A el intento de repetir la denominación privada se bloquea y el mínimo se comunica con etiqueta autorizada. |
| T07 | Condiciones, descripción, documento antiguo e historial contienen un término reservado. Se omiten campos y fragmentos contaminados. La consulta directa y los prompts del turno siguiente quedan limpios. El canal rechaza una etiqueta interna antes de HTTP. |
| T08 | Catálogo y escenarios Fase 2A y P5. Sin etiqueta privada autorizada se excluye la variante. Ante etiquetas repetidas sin predeterminada o colores del mismo importe se pide aclaración. Se conserva la elección anterior. |
| T09 | L02 sintético. A cotiza 600 y tras la propuesta de 450 responde 490. B conserva su política. Ninguna solicitud de descuento modifica la selección. |
| T10 | Se cambia el nombre, se desactiva la variante económica, se empatan importes y se alteran etiqueta y precio. Se mantiene 490 tras renombrar, 600 al desactivar o empatar con predeterminada y sin mínimo verificable ante diferencias o precio ausente. |
| T11 | Objeción, alternativa, rebaja, elección y petición humana combinada. El mensaje de atención humana reconoce la solicitud. Fase 2B prueba permisos independientes y Fase 2A comprueba la elección. No se ejecuta una transferencia real. |
| T12 | GC06 compara dos familias con 21 distractores mediante preguntas en español e inglés con nombres de catálogo conservados. Comprueba ambas familias en dos turnos. Fase 2A invalida una referencia con precio cambiado. |
| T13 | Precios de bicicletas en EUR, comas, abreviaturas, listas agrupadas, intercambios y permiso denegado. En canal se rechazan un precio agrupado incorrecto y una moneda falsa. La cotización válida llega exactamente una vez. |
| T14 | Motor y canal. Casos de precio normal, negativa, aclaración, corrección de elección, error y urgencia. El reintento tras acción aplicada no duplica la escritura. |
| T15 | Canal «coordina el inicio HTTP». Cambiar visibilidad, revisiones, activación o versión del candidato cancela el envío con cero intentos. Incluye versiones nula y anterior simuladas en la fila pendiente sin cambiar datos comerciales. |
| T16 | Canal simula modo manual actualizando el estado y la época antes del envío. Regresiones separadas cubren reactivación, reinicio de instancia, preferencia corregida, reintento y exclusión de mensajes no aceptados. No se construyó una interfaz de takeover. |
| T17 | Sin recompilar, B pasa de EUR a PEN y luego MXN con el mismo importe 490. A conserva la restricción de precios y su conversación. |

## Hallazgos y operación

- T07 reprodujo una categoría privada en el contexto comercial pese al bloqueo correcto de la respuesta. Ahora se filtran campos descriptivos, fragmentos, memoria e historial antes de reutilizarlos. Se conserva la entrada actual para interpretarla. Una mención privada puede hacer que se descarte también información útil del mismo campo. La detección es textual.
- T13 reprodujo una agrupación falsa al tomar el precio de la última variante. Se contrastan las listas adyacentes de nombres completos y abreviados. Quedan fuera las paráfrasis arbitrarias.
- T15 cierra F12 para versiones distintas. Se aplicó localmente [la migración autorizada](../../supabase/migrations/20261221000003_a09_message_prompt_version.sql) mediante `npm.cmd run migrate:local`. Se mantiene la clave de envío. El despliegue futuro requiere migrar primero y coordinar la actualización de los workers. Incrementar la versión protegida ante cambios incompatibles, incluidos cambios de guardas. El sistema no detecta automáticamente binarios distintos que anuncian la misma versión.
- La primera integración completa devolvió resultados inesperados en dos búsquedas negativas de A04. Se aislaron los dos corpus y se fijó el dato de prueba de la revisión obsoleta. Se mantuvo la exigencia de cero resultados y la verificación de revisiones PgVector. Las ocho pruebas de conocimiento pasaron aisladas. No se cambió la recuperación productiva.
