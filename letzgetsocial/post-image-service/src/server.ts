import { getEnv } from '@app/core/config';
import {
  createConfigManager,
  createGlobalConfigManager,
} from '@app/core/config-manager';
import { createPostgresPoolFromGlobalConfig } from '@app/core/db';
import { startServiceServer } from '@app/core/http';
import { createAuthMiddlewareFromGlobalConfig } from '@app/core/middleware';
import { LocalStorageProvider } from '@app/core/upload';
import { buildApp } from './app.js';
import {
  PostImageService,
  ensurePostImagesSchema,
} from './modules/post-images/index.js';

const serviceName = getEnv('SERVICE_NAME', 'post-image-service') ?? 'post-image-service';

// 1. Logs in to auth-service using SERVICE_EMAIL / SERVICE_PASSWORD to obtain a JWT,
//    then fetches "global-config" from admin-service using that JWT.
const globalConfig = createGlobalConfigManager();
await globalConfig.load();

// 2. Reuses the same JWT to load this service's own config group from admin-service.
const serviceConfig = createConfigManager({
  group: serviceName,
  token: globalConfig.getToken() ?? undefined,
});
await serviceConfig.load();

const port = serviceConfig.getNumber('PORT', Number(process.env.PORT) || 3005) ?? 3005;
const host = serviceConfig.getString('HOST', process.env.HOST ?? '0.0.0.0') ?? '0.0.0.0';
const logLevel = serviceConfig.getString('LOG_LEVEL', process.env.LOG_LEVEL ?? 'info') ?? 'info';
const uploadDir =
  serviceConfig.getString('UPLOAD_DIR', process.env.UPLOAD_DIR ?? './uploads') ?? './uploads';
const uploadPublicBaseUrl =
  serviceConfig.getString(
    'UPLOAD_PUBLIC_BASE_URL',
    process.env.UPLOAD_PUBLIC_BASE_URL ?? '/uploads'
  ) ?? '/uploads';
const maxUploadSizeBytes =
  serviceConfig.getNumber(
    'MAX_UPLOAD_SIZE_BYTES',
    Number(process.env.MAX_UPLOAD_SIZE_BYTES) || 10 * 1024 * 1024
  ) ?? 10 * 1024 * 1024;

// 3. Connects to PostgreSQL using DATABASE_URL from "global-config".
const db = await createPostgresPoolFromGlobalConfig({
  configManager: globalConfig,
  applicationName: serviceName,
});

await ensurePostImagesSchema(db);

// 4. Creates JWT middleware using JWT_SECRET from "global-config".
const auth = await createAuthMiddlewareFromGlobalConfig({
  configManager: globalConfig,
});

// 5. Configures image storage provider using @app/core/upload.
const storage = new LocalStorageProvider({
  baseDir: uploadDir,
  publicBaseUrl: uploadPublicBaseUrl,
  maxSizeBytes: maxUploadSizeBytes,
  allowedMimeTypes: ['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/avif'],
});

const postImageService = new PostImageService({ db, storage });

const app = buildApp({
  serviceName,
  logLevel,
  readinessCheck: () => db.ping(),
  postImageService,
  auth,
});

await startServiceServer({
  app,
  serviceName,
  port,
  host,
  onShutdown: () => db.close(),
});
