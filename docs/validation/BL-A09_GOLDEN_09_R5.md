# Golden 09 · R5 · Resultado del 22 de diciembre de 2026

**BL-A09 en curso · Pasada única autorizada, abortada sin aprobación.** [Revisión del juez y R3/R4](BL-A09_GOLDEN_09_R3_R4.md) · [Seguimiento](BL-A09_GOLDEN_09_SEGUIMIENTO.md) · [Criterios](BL-A09_CRITERIOS_EVALUACION.md).

Ejecución con `main` en `9402de4`, prompt `a09.v18`, modelos reales, PostgreSQL local y datos sintéticos. Comando:

```text
npm.cmd exec -w @gradia/backend -- vitest run src/tests/integration/conversation-engine.integration.test.ts -t "A09-paid Golden 09 R5"
```

con `A09_PAID=A09_APPROVED_BATCH=GOLDEN-09-R5`. El lote se consumió una sola vez y no se reintentó.

## Cobertura y resultado

- **22 turnos intentados, 20 respuestas.** L01P completó 8/8; L02 completó 8/8; L03 quedó en 0/14 con fallo de guarda en el turno 1; L04 se interrumpió en el turno 5 tras aplicar la selección y bloquear la guarda la respuesta.
- No se alcanzaron los perfiles B y C ni se invocó al juez. El informe global quedó sin aprobación.
- **L03-1:** la respuesta del modelo listaba los servicios en párrafos con importes como «…, por S/ 150» y «…; los instrumentos y condiciones se determinan según el caso, por S/ 380». La guarda rechazó la cláusula con precio introducida por «, por» tras un sujeto único separado por punto y coma.
- **L04-5:** el modelo respondió «Cambiaste la consulta regular por Terapia: primer paquete… Mantengo presente tu preferencia por la modalidad presencial; esta se confirma al coordinar la cita.» La guarda de disponibilidad confundió «esta se confirma» con una afirmación de disponibilidad y bloqueó la salida después de aplicar la selección (`effects_without_response`).

## Correcciones locales posteriores

- **Guarda de disponibilidad (`output-guard.ts`):** se dejó de aceptar `esta/está` seguido de cualquier palabra hasta «cita». Solo se considera afirmación cuando `está/están` va seguido de disponibilidad, libre, confirmada, reservada o agendada, o cuando aparece una fórmula afirmativa de cupos/horarios/cita confirmada. «Esta se confirma al coordinar la cita» queda permitida; «La cita está confirmada» sigue bloqueada.
- **Guarda de precio (`output-guard.ts`):** se admite la continuación `…, por S/ importe` tras un segmento previo con una única oferta pública, rechazando marcadores de otra opción, servicio especial, adicional o alternativa. Se mantienen las verificaciones de importe y moneda.
- Prueba unitaria nueva con ambos casos exactos de R5 y negativos de disponibilidad y precio.

## Costes y registro

66 reservas y 66 consumos verificados; total USD 0,012441305, con embeddings incluidos de USD 0,000368780. Sin HTTP fallido ni uso sin verificar. El registro quedó sin línea `complete` por el aborto; se conservó intacto con conciliación lateral `gradia-a09-golden-09-r5.jsonl.reconciled.json` verificada contra el registro. Acumulado A09: USD 0,391574040 de tope USD 3; embeddings USD 0,005605420 de subtope USD 0,10. R5 quedó consumido.

## Validación local posterior

- `npm.cmd test`: **198 aprobadas en 22 archivos**.
- `npm.cmd run test:integration`: **158 aprobadas y 1 omitida**.
- `npm.cmd run typecheck` y `npm.cmd run build`: correctos.

## Siguiente paso

R5 quedó consumido y no debe repetirse. Las correcciones locales de R5 requieren una pasada pagada nueva con lote, registro y bloqueo propios y autorización específica; no existe lote R6. `GOLDEN-08-R4` sigue sin iniciar. BL-A09 y la Puerta A siguen abiertos.
