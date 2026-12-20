import { Pool, type PoolClient, type PoolConfig, type QueryResult, type QueryResultRow } from 'pg';

export interface PostgresPoolOptions {
  connectionString: string;
  max?: number;
  idleTimeoutMillis?: number;
  connectionTimeoutMillis?: number;
  ssl?: PoolConfig['ssl'];
  applicationName?: string;
}

export interface PostgresClient {
  pool: Pool;
  query<T extends QueryResultRow = QueryResultRow>(
    text: string,
    params?: unknown[]
  ): Promise<QueryResult<T>>;
  withTransaction<T>(fn: (client: PoolClient) => Promise<T>): Promise<T>;
  ping(): Promise<boolean>;
  close(): Promise<void>;
}

function isLocalConnection(connectionString: string): boolean {
  try {
    const parsed = new URL(connectionString);
    const hostname = parsed.hostname.toLowerCase();
    return hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '::1';
  } catch {
    return false;
  }
}

export function createPostgresPool(options: PostgresPoolOptions): PostgresClient {
  const {
    connectionString,
    max = 10,
    idleTimeoutMillis = 30_000,
    connectionTimeoutMillis = 10_000,
    ssl,
    applicationName,
  } = options;

  const resolvedSsl: PoolConfig['ssl'] =
    ssl !== undefined
      ? ssl
      : isLocalConnection(connectionString)
        ? false
        : { rejectUnauthorized: true };

  const pool = new Pool({
    connectionString,
    max,
    idleTimeoutMillis,
    connectionTimeoutMillis,
    ssl: resolvedSsl,
    application_name: applicationName,
  });

  return {
    pool,

    async query<T extends QueryResultRow = QueryResultRow>(
      text: string,
      params?: unknown[]
    ): Promise<QueryResult<T>> {
      return pool.query<T>(text, params);
    },

    async withTransaction<T>(fn: (client: PoolClient) => Promise<T>): Promise<T> {
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        const result = await fn(client);
        await client.query('COMMIT');
        return result;
      } catch (err) {
        await client.query('ROLLBACK');
        throw err;
      } finally {
        client.release();
      }
    },

    async ping(): Promise<boolean> {
      const result = await pool.query<{ ok: number }>('SELECT 1 AS ok');
      return result.rows[0]?.ok === 1;
    },

    async close(): Promise<void> {
      await pool.end();
    },
  };
}

export type { Pool, PoolClient, PoolConfig, QueryResult, QueryResultRow };
