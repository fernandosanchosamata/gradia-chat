# D-05 (parcial) — Embeddings deterministas locales para BL-A04

- **Fecha:** 2026-12-17
- **Estado:** Autorizado por el responsable únicamente para BL-A04 local sin costo
- **Ámbito:** Knowledge & RAG (A04), con proveedor/modelo/dimensión definitivos pendientes

## Decisión autorizada

El responsable eligió **avanzar sin costo ahora**:

- BL-A04 se implementa en local con un **adaptador determinista de embeddings** (`deterministic-local-v1`, 1536 dimensiones) que no usa red ni APIs pagadas.
- La dimensión `1536` se usa como contrato técnico provisional compatible con el baseline del MVP para crear el índice nativo PgVector local.
- Las pruebas locales validan fragmentación, ciclo de vida documental, indexación durable mínima, revisión/desactivación, aislamiento por tenant, tratamiento de fallos y recuperación; **no validan calidad semántica real**.

## Continuación en A09

El 20 de diciembre se autorizó y verificó la [prueba local de embeddings reales](D-05-embeddings-openrouter-a09.md). El modo determinista continúa por defecto.

## Pendiente para cerrar D-05 en el piloto

Antes de A09/piloto debe confirmarse el proveedor/modelo/dimensión definitivos, su disponibilidad contractual, costo, tratamiento de datos y la calibración de fragmentación/topK/umbral con corpus sintético. Cualquier llamada pagada o cambio de proveedor requiere autorización específica con presupuesto.
