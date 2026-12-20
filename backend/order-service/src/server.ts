import { getEnv } from '@app/core/config';
import {
  createConfigManager,
  createGlobalConfigManager,
} from '@app/core/config-manager';
import { createPostgresPoolFromGlobalConfig } from '@app/core/db';
import { createAuthMiddlewareFromGlobalConfig } from '@app/core/middleware';
import { createNeonStorageFromGlobalConfig } from '@app/core/storage';
import { startServiceServer } from '@app/core/http';
import { buildApp } from './app.js';
import { ensureProductSchema, ProductService } from './modules/products/index.js';

const serviceName = getEnv('SERVICE_NAME', 'order-service') ?? 'order-service';

// Logs in to auth-service using SERVICE_EMAIL / SERVICE_PASSWORD to obtain a JWT,
// then fetches "global config" from admin-service using that JWT.
const globalConfig = createGlobalConfigManager();
await globalConfig.load();

// Reuse the same JWT (while keeping SERVICE_EMAIL/SERVICE_PASSWORD for 401 re-login on refresh).
const serviceConfig = createConfigManager({
  group: serviceName,
  token: globalConfig.getToken() ?? undefined,
});
await serviceConfig.load();

const port = serviceConfig.getNumber('PORT', Number(process.env.PORT) || 3001) ?? 3001;
const host = serviceConfig.getString('HOST', process.env.HOST ?? '0.0.0.0') ?? '0.0.0.0';
const logLevel = serviceConfig.getString('LOG_LEVEL', process.env.LOG_LEVEL ?? 'info') ?? 'info';

// Core reads DATABASE_URL from the "global config" group directly (no service name needed).
const db = await createPostgresPoolFromGlobalConfig({
  configManager: globalConfig,
  applicationName: serviceName,
});

await ensureProductSchema(db);

// JWT verification uses JWT_SECRET from "global config" (the same secret auth-service signs with).
const auth = await createAuthMiddlewareFromGlobalConfig({ configManager: globalConfig });

// Neon Object Storage (private bucket, presigned URLs). Credentials come from the config manager only.
const storage = await createNeonStorageFromGlobalConfig({
  configManager: globalConfig,
  // Bucket name: "STORAGE_BUCKET" in the order-service group, else the global group, else "uploads".
  bucket:
    serviceConfig.getString('STORAGE_BUCKET') ?? globalConfig.getString('STORAGE_BUCKET') ?? 'uploads',
});

const app = buildApp({
  serviceName,
  logLevel,
  readinessCheck: () => db.ping(),
  auth,
  productService: new ProductService({ db, storage }),
});

await startServiceServer({
  app,
  serviceName,
  port,
  host,
  onShutdown: () => db.close(),
});
