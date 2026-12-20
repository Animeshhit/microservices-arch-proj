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

export function isLocalConnection(connectionString: string): boolean {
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

export interface PostgresFromConfigManagerOptions
  extends Omit<PostgresPoolOptions, 'connectionString'> {
  /**
   * Key name inside the service's config group holding the Neon Postgres URL (default: "DATABASE_URL").
   */
  key?: string;
}

export async function createPostgresPoolFromConfigManager(
  configManager: import('../config-manager/index.js').ConfigManagerClient,
  options: PostgresFromConfigManagerOptions = {}
): Promise<PostgresClient> {
  const { key = 'DATABASE_URL', applicationName, ...poolOptions } = options;

  if (!configManager.isLoaded()) {
    await configManager.load();
  }

  const connectionString = configManager.getDatabaseUrl(key);

  return createPostgresPool({
    ...poolOptions,
    connectionString,
    applicationName: applicationName ?? configManager.group,
  });
}

export interface PostgresFromGlobalConfigOptions
  extends PostgresFromConfigManagerOptions {
  /**
   * Optional pre-created global config manager client to reuse (avoids an extra HTTP fetch).
   */
  configManager?: import('../config-manager/index.js').ConfigManagerClient;
  /**
   * Optional override for the global config group name (default: "global config" or GLOBAL_CONFIG_GROUP).
   */
  globalGroup?: string;
  /**
   * Optional explicit admin-service base URL override.
   */
  baseUrl?: string;
  /**
   * Optional API key override sent as `x-api-key`.
   */
  apiKey?: string;
}

export async function createPostgresPoolFromGlobalConfig(
  options: PostgresFromGlobalConfigOptions = {}
): Promise<PostgresClient> {
  const {
    configManager,
    globalGroup,
    baseUrl,
    apiKey,
    ...poolOptions
  } = options;

  const { createGlobalConfigManager } = await import('../config-manager/index.js');
  const client =
    configManager ??
    createGlobalConfigManager({
      group: globalGroup,
      baseUrl,
      apiKey,
    });

  return createPostgresPoolFromConfigManager(client, poolOptions);
}

export type { Pool, PoolClient, PoolConfig, QueryResult, QueryResultRow };
