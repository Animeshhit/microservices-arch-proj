import { loadBaseServiceConfig } from '@app/core/config';
import { createPostgresPool } from '@app/core/db';
import { startServiceServer } from '@app/core/http';
import { buildApp } from './app.js';

const config = loadBaseServiceConfig({
  serviceName: 'order-service',
  port: 3001,
});

const db = config.databaseUrl
  ? createPostgresPool({
      connectionString: config.databaseUrl,
      applicationName: config.serviceName,
    })
  : undefined;

const app = buildApp({
  serviceName: config.serviceName,
  logLevel: config.logLevel,
  readinessCheck: db ? () => db.ping() : undefined,
});

await startServiceServer({
  app,
  serviceName: config.serviceName,
  port: config.port,
  host: config.host,
  onShutdown: db ? () => db.close() : undefined,
});
