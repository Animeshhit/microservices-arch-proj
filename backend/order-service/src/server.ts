import { getEnv } from '@app/core/config';
import {
  createConfigManager,
  createGlobalConfigManager,
} from '@app/core/config-manager';
import { createPostgresPoolFromGlobalConfig } from '@app/core/db';
import { startServiceServer } from '@app/core/http';
import { buildApp } from './app.js';

const serviceName = getEnv('SERVICE_NAME', 'order-service') ?? 'order-service';

// Shared infra config ("global config" group) holds DB URL and other cross-service keys.
const globalConfig = createGlobalConfigManager();
// Service-level config ("order-service" group) holds keys specific to this service.
const serviceConfig = createConfigManager({ group: serviceName });

await Promise.all([globalConfig.load(), serviceConfig.load()]);

const port = serviceConfig.getNumber('PORT', Number(process.env.PORT) || 3001) ?? 3001;
const host = serviceConfig.getString('HOST', process.env.HOST ?? '0.0.0.0') ?? '0.0.0.0';
const logLevel = serviceConfig.getString('LOG_LEVEL', process.env.LOG_LEVEL ?? 'info') ?? 'info';

// Core reads DATABASE_URL from the "global config" group directly (no service name needed).
const db = await createPostgresPoolFromGlobalConfig({
  configManager: globalConfig,
  applicationName: serviceName,
});

const app = buildApp({
  serviceName,
  logLevel,
  readinessCheck: () => db.ping(),
});

await startServiceServer({
  app,
  serviceName,
  port,
  host,
  onShutdown: () => db.close(),
});
