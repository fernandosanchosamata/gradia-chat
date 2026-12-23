import type { PostgresDatabase } from '../../infrastructure/postgres/database.js';

export interface ChatBudget {
  reserveChat(stage: 'semantic' | 'commercial'): Promise<boolean>;
}

export interface LlmBudgetService extends ChatBudget {
  reserveEmbedding(): Promise<boolean>;
  settleEmbedding(actualCostUsd: number): Promise<void>;
}

export interface LlmBudgetOptions {
  budgetKey?: string;
  maxUsd: number;
  chatReserveUsd: number;
  embeddingReserveUsd: number;
}

/**
 * Límite duro de consumo compartido entre instancias. Cada llamada reserva un
 * importe conservador antes de invocar al proveedor; si la suma supera el tope
 * autorizado se bloquea sin realizar la llamada. Las reservas de chat no se
 * liberan (cota superior garantizada); las de embeddings se liquidan con el
 * costo informado por el proveedor.
 */
export function createLlmBudgetService(
  db: PostgresDatabase,
  options: LlmBudgetOptions,
): LlmBudgetService {
  const key = options.budgetKey ?? 'staging-s0';
  if (!Number.isFinite(options.maxUsd) || options.maxUsd <= 0) {
    throw new Error('llm_budget_invalid');
  }

  async function reserve(amountUsd: number): Promise<boolean> {
    if (!Number.isFinite(amountUsd) || amountUsd <= 0) throw new Error('llm_budget_invalid');
    const result = await db.pool.query(
      `insert into app.llm_budget_usage (budget_key, reserved_usd, spent_usd)
       values ($1, $2::numeric, 0)
       on conflict (budget_key) do update
         set reserved_usd = app.llm_budget_usage.reserved_usd + excluded.reserved_usd
       where app.llm_budget_usage.reserved_usd + app.llm_budget_usage.spent_usd + excluded.reserved_usd
             <= $3::numeric
       returning budget_key`,
      [key, amountUsd, options.maxUsd],
    );
    return result.rowCount === 1;
  }

  return {
    reserveChat: () => reserve(options.chatReserveUsd),
    reserveEmbedding: () => reserve(options.embeddingReserveUsd),
    async settleEmbedding(actualCostUsd: number) {
      const actual = Number.isFinite(actualCostUsd) && actualCostUsd >= 0 ? actualCostUsd : 0;
      await db.pool.query(
        `update app.llm_budget_usage
            set reserved_usd = greatest(reserved_usd - $2::numeric, 0),
                spent_usd = spent_usd + $3::numeric
          where budget_key = $1`,
        [key, options.embeddingReserveUsd, actual],
      );
    },
  };
}
