import { PrismaPg } from '@prisma/adapter-pg';
import type { PoolConfig } from 'pg';
import type { ConfigManagerClient } from '../config-manager/index.js';
import { isLocalConnection } from '../db/index.js';

export interface PrismaPgAdapterOptions {
  connectionString: string;
  max?: number;
  idleTimeoutMillis?: number;
  connectionTimeoutMillis?: number;
  ssl?: PoolConfig['ssl'];
  applicationName?: string;
}

/**
 * Driver adapter for `new PrismaClient({ adapter })`. Same pool/SSL defaults as `createPostgresPool`:
 * plain TCP for local databases, verified TLS for everything else (e.g. Neon).
 */
export function createPrismaPgAdapter(options: PrismaPgAdapterOptions): PrismaPg {
  const {
    connectionString,
    max = 10,
    idleTimeoutMillis = 30_000,
    connectionTimeoutMillis = 10_000,
    ssl,
    applicationName,
  } = options;

  return new PrismaPg({
    connectionString,
    max,
    idleTimeoutMillis,
    connectionTimeoutMillis,
    ssl: ssl !== undefined ? ssl : isLocalConnection(connectionString) ? false : { rejectUnauthorized: true },
    application_name: applicationName,
  });
}

/** Loads the config group if needed and returns its Postgres URL (key defaults to `DATABASE_URL`). */
export async function resolveDatabaseUrl(
  configManager: ConfigManagerClient,
  key = 'DATABASE_URL'
): Promise<string> {
  if (!configManager.isLoaded()) {
    await configManager.load();
  }
  return configManager.getDatabaseUrl(key);
}
