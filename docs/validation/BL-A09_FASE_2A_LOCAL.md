# BL-A09 · Fase 2A · Presentación y elección de variantes

2026-12-21 · Codex · Windows, Node v24.22.1, `main` sobre `99b31dc`. Trabajo local sin commit. Alcance [D-P2-1 a D-P2-3](../development/BL-A09_DECISIONES_PRODUCTO.md), BF-09, RF-CAT-02 a RF-CAT-06 y RF-COM-02.

## Qué cambia

La base protegida `a09.v14` pide usar denominaciones comerciales y distinguir cotización de elección. El servidor usa las etiquetas autorizadas del catálogo. Ante una selección ambigua con un único artículo y entre dos y cinco denominaciones públicas distintas, pregunta por esas opciones en el idioma del perfil. El límite sigue la capacidad de cinco referencias recientes. Con etiquetas repetidas, demasiadas opciones o varios artículos mantiene la pregunta general. Solo prepara las referencias enumeradas para el mecanismo existente de aceptación del mensaje. La respuesta pasa por la guarda del tenant y no ejecuta herramientas de selección.

## Cómo se distingue visibilidad de preferencia

En [M02](../../supabase/migrations/20261217000003_m02_catalog.sql) una variante interna requiere etiqueta pública para ser elegible. Una variante sin ella queda fuera también de futuras consultas del catálogo público. Una sola variante elegible permite probar la continuidad de una oferta, pero no demuestra preferencia entre varias elegibles. No usar el precio base, la coincidencia de importe, el nombre de una categoría ni el orden de filas como criterio.

El responsable autorizó [is_default](../../supabase/migrations/20261221000001_m02_catalog_default_variant.sql) y su migración local. La marca es opcional por ítem y vale false en registros existentes. Para trasladarla, retirar la marca anterior y asignar la nueva en la misma transacción. Un índice único parcial impide duplicados por negocio e ítem.

El catálogo mantiene todas las ofertas elegibles. Para la presentación del turno, cuando todas comparten denominación comercial normalizada, el motor proyecta la predeterminada elegible. El precio proviene de esa variante. Si hay diferencias públicas se conservan las opciones. La marca nunca activa, publica ni concede un descuento. Las referencias opacas de la predeterminada incluyen las fechas de actualización del padre y de la variante en milisegundos. El catálogo y Control Plane vuelven a comprobar la referencia. Cambios dentro del mismo milisegundo pueden resultar indistinguibles con esta precisión.

Se usó el migrador del repositorio en 127.0.0.1:54322. El primer intento detectó una discrepancia CRLF en la migración de despacho del 19 de diciembre. Se verificó la coincidencia exacta de su versión LF con el checksum registrado y se restauró LF sin cambiar el SQL ni el registro previo. `.gitattributes` fija LF para esos dos archivos. `npm.cmd run migrate:local` aplicó solo la nueva migración y una segunda ejecución confirmó cero pendientes.

## Casos sintéticos

`npm.cmd run typecheck` correcto en backend y frontend tras aplicar la migración y actualizar las pruebas.

Resultados locales de `npm.cmd test` con 119/119 en 17 archivos y `npm.cmd run test:integration` con 108 aprobadas en nueve archivos y una omitida (D05-paid). `npm.cmd run build` correcto en ambos workspaces. Sin evaluación de naturalidad con proveedor real.

En [conversation-engine.integration.test.ts](../../apps/backend/src/tests/integration/conversation-engine.integration.test.ts) se usan PostgreSQL local y modelos simulados. El estudio tiene tres variantes elegibles de 80, 90 y 90 PEN con la misma etiqueta. Se comprueban el rechazo de otra predeterminada (23505), aislamiento de la referencia entre tenants, cotización sin acciones y confirmación de la variante marcada sin proyectar nombres ni descripciones internos del catálogo. En la repetición con cambio de 90 a 95 antes de confirmar, la referencia caduca y no se registra ninguna acción. En la tienda, dos colores de igual precio exigen aclaración y se verifica que la selección anterior se conserva.

No se configuró un negocio real. Quedan fuera el mínimo ante descuento, la matriz P5 completa, Golden 08, cambios remotos y despliegues.
