import {
  connectMongo,
  createAdminAuthMiddleware,
  loadConfig,
} from './core/index.js';
import {
  ConfigManagerService,
  ensureConfigManagerIndexes,
} from './modules/config-manager/index.js';
import { buildApp } from './app.js';

async function main(): Promise<void> {
  const config = loadConfig();

  const mongo = await connectMongo({
    uri: config.mongoUri,
    dbName: config.mongoDbName,
  });

  await ensureConfigManagerIndexes(mongo.db);
  const configManagerService = new ConfigManagerService(mongo.db);
  const authMiddleware = createAdminAuthMiddleware({
    secret: config.jwtSecret,
    db: mongo.db,
    globalConfigSlug: config.globalConfigSlug,
    authServiceUrl: config.authServiceUrl,
    adminEmail: config.adminEmail,
  });

  const app = buildApp({
    serviceName: config.serviceName,
    logLevel: config.logLevel,
    readinessCheck: () => mongo.ping(),
    configManagerService,
    authMiddleware,
  });

  app.log.info(
    { adminEmail: config.adminEmail },
    'Connected to MongoDB, ensured indexes, and enabled JWT auth middleware'
  );

  let shuttingDown = false;
  const shutdown = async (signal: NodeJS.Signals): Promise<void> => {
    if (shuttingDown) return;
    shuttingDown = true;

    app.log.info({ signal }, `Shutting down ${config.serviceName}`);
    try {
      await app.close();
      await mongo.close();
      process.exit(0);
    } catch (err) {
      app.log.error(err, `Error during ${config.serviceName} shutdown`);
      process.exit(1);
    }
  };

  process.on('SIGINT', () => {
    void shutdown('SIGINT');
  });
  process.on('SIGTERM', () => {
    void shutdown('SIGTERM');
  });

  try {
    await app.listen({ port: config.port, host: config.host });
  } catch (err) {
    app.log.error(err, `Failed to start ${config.serviceName}`);
    await mongo.close().catch(() => undefined);
    process.exit(1);
  }
}

main().catch((err: unknown) => {
  console.error('admin-service failed to start (MongoDB connection required):', err);
  process.exit(1);
});
