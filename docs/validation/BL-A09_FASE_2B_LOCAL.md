# BL-A09 · Fase 2B · Respuesta a solicitudes de rebaja

2026-12-21 · Codex · Implementación local, pendiente de validación. D-P3-1 y D-P3-2, BF-09, RF-CAT-04/05/06, RF-COM-02 y AI-05.

## Configuración por negocio

Se autorizó y aplicó [20261221000002_a09_discount_response.sql](../../supabase/migrations/20261221000002_a09_discount_response.sql) con `npm.cmd run migrate:local` en 127.0.0.1:54322. Se conserva RLS y se concede únicamente la actualización de la columna nueva al rol de ejecución. Los perfiles existentes reciben `refuse`. Ningún negocio real quedó habilitado.

En la actualización completa del asistente se admite `policies.discountResponse`. La lectura devuelve `assistant.discountResponse`. Omitir el campo conserva su valor y los valores desconocidos se rechazan. El cambio incrementa la revisión de configuración. Para activar una oferta de mínimo se requieren estos valores dentro de las secciones existentes:

```json
{
  "capabilities": {
    "queryCatalog": true,
    "recommendAlternatives": true
  },
  "policies": {
    "discountResponse": "offer_lowest_eligible",
    "priceInformation": true,
    "authorizedDiscount": false,
    "handoffOnUnauthorizedDiscount": false
  }
}
```

El fragmento omite otros campos obligatorios. Si se prioriza derivación, la ruta de mínimo se inhibe y responde con negativa. No se crea un ticket ni se confirma una transferencia. La configuración de descuentos autorizados se mantiene independiente.

## Comportamiento verificable

1. El intérprete existente debe reconocer la intención de descuento. El servidor contrasta el mensaje normalizado. Una objeción de precio por sí sola no activa la política. La ruta directa cubre peticiones de rebaja compatibles con precio, saludo o agradecimiento, sin hechos adicionales ni señal de seguridad. Las solicitudes mixtas que requieren otras acciones siguen el flujo habitual.
2. Se localiza un servicio inequívoco por consulta explícita o referencia de una oferta comunicada. Se solicita aclaración ante referencias incompatibles. El [repositorio](../../apps/backend/src/modules/catalog/catalog-repository.ts) consulta las variantes del mismo padre y tenant en una sentencia. La moneda y condiciones pertenecen al padre. Se descartan inactivas y variantes internas sin etiqueta autorizada. La búsqueda paginada no determina el mínimo.
3. El servidor formatea el importe oficial sin restar porcentajes y aplica la guarda de salida. Es una respuesta determinista acotada a esta política, como la negativa existente. El resto del turno conserva la opción A. La respuesta solo prepara la referencia de la alternativa. Su aceptación por el canal permite retomarla y la elección explícita requiere revalidación. Las afirmaciones de mínimo reconocidas por la guarda requieren evidencia adicional al importe.

## Límites que deben revisarse en P5

Si falta un precio elegible, hay etiquetas o descripciones públicas diferentes o empatan varias opciones mínimas sin una predeterminada entre ellas, se omite el mínimo. El sistema no decide equivalencia por importe. En esta fase se devuelve una negativa conservadora. La detección textual en español e inglés tiene cobertura parcial. Las expresiones indirectas, los cambios de tema y los mensajes con varias intenciones necesitan evaluación conversacional. Un nombre de servicio compartido entre varios ítems exige aclaración. No se añadieron llamadas a otro modelo.

## Pruebas sintéticas

Windows, Node v24.22.1, código publicado hasta `d81e3f3`. `npm.cmd test` 131 aprobadas en 18 archivos. `npm.cmd run test:integration` 115 aprobadas en nueve archivos y una omitida (D05-paid). `npm.cmd run typecheck` y `npm.cmd run build` correctos en ambos workspaces. La primera integración completa detectó una regresión en Horizonte de siete turnos. Se limitó la nueva ruta a negocios que la habilitan y se repitió la suite completa. Los negocios con estrategia conservadora mantienen la respuesta habitual y pueden informar su precio ordinario si está permitido.

El escenario de cuatro turnos usa PostgreSQL local, asistentes aislados y modelos simulados. La cotización inicial es de S/ 90. Al solicitar 25 % el cliente recibe la variante de S/ 80. Al insistir se mantiene el importe. Solo «Elijo esa» registra la variante correcta. Se verifican dos generaciones comerciales en cuatro turnos, ausencia de etiquetas internas, alternativas inactivas u ocultas, acceso cruzado y precio desconocido. Un paquete de 490 EUR convive con un servicio de 10 EUR. Se comprueban permisos, derivación prioritaria, estrategia conservadora y aislamiento de la configuración.

Sin Evals pagadas, datos reales, staging ni despliegue. Golden 08 y la matriz completa P5 siguen pendientes.
