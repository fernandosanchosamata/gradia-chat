import type { PostgresDatabase } from '../../infrastructure/postgres/database.js';

export interface ChatBudget {
  reserveChat(stage: 'semantic' | 'commercial'): Promise<boolean>;
  settleChat?(
    stage: 'semantic' | 'commercial',
    usage: {
      reportedCostUsd: number | null;
      inputTokens?: number | null;
      outputTokens?: number | null;
    },
  ): Promise<void>;
}

export interface LlmBudgetService extends ChatBudget {
  reserveEmbedding(): Promise<boolean>;
  settleEmbedding(actualCostUsd: number, inputTokens?: number | null): Promise<void>;
}

export interface LlmBudgetOptions {
  budgetKey?: string;
  /** null/undefined desactiva el límite; el registro de costos continúa activo. */
  maxUsd: number | null;
  chatReserveUsd: number;
  embeddingReserveUsd: number;
}

/**
 * Control presupuestario opcional y registro de costo real separados.
 * Con límite activo, cada llamada reserva una cota conservadora antes de
 * invocar al proveedor y se reconcilia con el costo reportado cuando existe.
 * Sin límite, no se bloquea ni se modifica el consumo histórico; sí se
 * registran los eventos de costo informados por el proveedor.
 */
export function createLlmBudgetService(
  db: PostgresDatabase,
  options: LlmBudgetOptions,
): LlmBudgetService {
  const key = options.budgetKey ?? 'staging-s0';
  const limitEnabled = options.maxUsd !== null && options.maxUsd !== undefined;
  if (limitEnabled && (!Number.isFinite(options.maxUsd) || (options.maxUsd as number) <= 0)) {
    throw new Error('llm_budget_invalid');
  }
  const maxUsd = limitEnabled ? (options.maxUsd as number) : null;

  async function reserve(amountUsd: number): Promise<boolean> {
    if (!Number.isFinite(amountUsd) || amountUsd <= 0) throw new Error('llm_budget_invalid');
    if (maxUsd === null) return true;
    const result = await db.pool.query(
      `insert into app.llm_budget_usage (budget_key, reserved_usd, spent_usd)
       values ($1, $2::numeric, 0)
       on conflict (budget_key) do update
         set reserved_usd = app.llm_budget_usage.reserved_usd + excluded.reserved_usd
       where app.llm_budget_usage.reserved_usd + app.llm_budget_usage.spent_usd + excluded.reserved_usd
             <= $3::numeric
       returning budget_key`,
      [key, amountUsd, maxUsd],
    );
    return result.rowCount === 1;
  }

  async function recordEvent(input: {
    kind: 'chat' | 'embedding';
    stage: string;
    reportedCostUsd: number | null;
    inputTokens?: number | null;
    outputTokens?: number | null;
  }): Promise<void> {
    const cost = input.reportedCostUsd !== null && Number.isFinite(input.reportedCostUsd) &&
      input.reportedCostUsd >= 0 ? input.reportedCostUsd : null;
    await db.pool.query(
      `insert into app.llm_cost_events
         (budget_key, kind, stage, reported_cost_usd, input_tokens, output_tokens)
       values ($1, $2, $3, $4::numeric, $5::int, $6::int)`,
      [key, input.kind, input.stage, cost, input.inputTokens ?? null, input.outputTokens ?? null],
    );
  }

  async function reconcile(reservedUsd: number, actualCostUsd: number | null): Promise<void> {
    if (maxUsd === null) return;
    if (actualCostUsd === null) return; // sin costo reportado se conserva la reserva conservadora
    await db.pool.query(
      `update app.llm_budget_usage
          set reserved_usd = greatest(reserved_usd - $2::numeric, 0),
              spent_usd = spent_usd + $3::numeric
        where budget_key = $1`,
      [key, reservedUsd, actualCostUsd],
    );
  }

  return {
    reserveChat: () => reserve(options.chatReserveUsd),
    async settleChat(stage, usage) {
      const reported = usage.reportedCostUsd !== null && Number.isFinite(usage.reportedCostUsd) &&
        usage.reportedCostUsd >= 0 ? usage.reportedCostUsd : null;
      await recordEvent({
        kind: 'chat', stage, reportedCostUsd: reported,
        inputTokens: usage.inputTokens ?? null, outputTokens: usage.outputTokens ?? null,
      });
      await reconcile(options.chatReserveUsd, reported);
    },
    reserveEmbedding: () => reserve(options.embeddingReserveUsd),
    async settleEmbedding(actualCostUsd, inputTokens) {
      const reported = Number.isFinite(actualCostUsd) && actualCostUsd >= 0 ? actualCostUsd : null;
      await recordEvent({
        kind: 'embedding', stage: 'embedding', reportedCostUsd: reported,
        inputTokens: inputTokens ?? null, outputTokens: 0,
      });
      await reconcile(options.embeddingReserveUsd, reported);
    },
  };
}
