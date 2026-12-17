import pg from 'pg';
import type { AppConfig } from '../../config/config.js';

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isUuid(value: string): boolean {
  return UUID_PATTERN.test(value);
}

export class PostgresDatabase {
  readonly pool: pg.Pool;
  #closed = false;

  constructor(config: AppConfig['database']) {
    this.pool = new pg.Pool({
      connectionString: config.connectionString,
      ssl: config.ssl,
      max: config.poolMax,
      idleTimeoutMillis: 10_000,
      connectionTimeoutMillis: config.connectionTimeoutMs,
      statement_timeout: config.statementTimeoutMs,
      query_timeout: config.statementTimeoutMs,
      application_name: config.applicationName,
    });
  }

  async transaction<T>(work: (client: pg.PoolClient) => Promise<T>): Promise<T> {
    const client = await this.pool.connect();
    try {
      await client.query('begin');
      const result = await work(client);
      await client.query('commit');
      return result;
    } catch (error) {
      try {
        await client.query('rollback');
      } catch {
        // Se conserva el error original; la conexión se devuelve al pool para que lo descarte.
      }
      throw error;
    } finally {
      client.release();
    }
  }

  /**
   * Ejecuta todas las consultas de dominio en una misma transacción/conexión con
   * el contexto de tenant fijado localmente (`set_config(..., true)`).
   */
  async withTenant<T>(tenantId: string, work: (client: pg.PoolClient) => Promise<T>): Promise<T> {
    if (!isUuid(tenantId)) {
      throw new Error('tenant_id inválido para el contexto transaccional');
    }
    return this.transaction(async (client) => {
      await client.query("select set_config('app.tenant_id', $1, true)", [tenantId]);
      return work(client);
    });
  }

  async ping(): Promise<void> {
    await this.pool.query('select 1');
  }

  async close(): Promise<void> {
    if (this.#closed) return;
    this.#closed = true;
    await this.pool.end();
  }
}
