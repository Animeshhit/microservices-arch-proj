import { getEnv } from '@app/core/config';
import {
  createConfigManager,
  createGlobalConfigManager,
} from '@app/core/config-manager';
import { createPostgresPoolFromGlobalConfig } from '@app/core/db';
import { startServiceServer } from '@app/core/http';
import { configureElkLoggerFromGlobalConfig } from '@app/core/logger';
import { createNeonStorageFromGlobalConfig } from '@app/core/storage';
import { buildApp } from './app.js';
import {
  PostImageService,
  ensurePostImagesSchema,
} from './modules/post-images/index.js';
import { PostService, ensurePostsSchema } from './modules/posts/index.js';

const serviceName = getEnv('SERVICE_NAME', 'post-image-service') ?? 'post-image-service';

// 1. Logs in to auth-service using SERVICE_EMAIL / SERVICE_PASSWORD to obtain a JWT,
//    then fetches "global-config" from admin-service using that JWT.
const globalConfig = createGlobalConfigManager();
await globalConfig.load();
configureElkLoggerFromGlobalConfig(globalConfig);

// 2. Reuses the same JWT to load this service's own config group from admin-service.
const serviceConfig = createConfigManager({
  group: serviceName,
  token: globalConfig.getToken() ?? undefined,
});
await serviceConfig.load();

const port = serviceConfig.getNumber('PORT', Number(process.env.PORT) || 3005) ?? 3005;
const host = serviceConfig.getString('HOST', process.env.HOST ?? '0.0.0.0') ?? '0.0.0.0';
const logLevel = serviceConfig.getString('LOG_LEVEL', process.env.LOG_LEVEL ?? 'info') ?? 'info';
const maxUploadSizeBytes =
  serviceConfig.getNumber(
    'MAX_UPLOAD_SIZE_BYTES',
    Number(process.env.MAX_UPLOAD_SIZE_BYTES) || 10 * 1024 * 1024
  ) ?? 10 * 1024 * 1024;
const urlExpiresIn =
  serviceConfig.getNumber(
    'URL_EXPIRES_IN',
    Number(process.env.URL_EXPIRES_IN) || 3600
  ) ?? 3600;
const bucketOverride =
  serviceConfig.getString('STORAGE_BUCKET', process.env.STORAGE_BUCKET) || undefined;

// 3. Connects to PostgreSQL using DATABASE_URL from "global-config".
const db = await createPostgresPoolFromGlobalConfig({
  configManager: globalConfig,
  applicationName: serviceName,
});

await ensurePostsSchema(db);
await ensurePostImagesSchema(db);

// 4. Configures core Neon Object Storage media upload system from "global-config".
//    Reads STORAGE_BUCKET, AWS_ENDPOINT_URL_S3, AWS_ACCESS_KEY_ID, AWS_SECRET_ACCESS_KEY, AWS_REGION.
const storage = await createNeonStorageFromGlobalConfig({
  configManager: globalConfig,
  bucket: bucketOverride,
  urlExpiresIn,
  maxSizeBytes: maxUploadSizeBytes,
  allowedMimeTypes: ['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/avif'],
});

const postImageService = new PostImageService({ db, storage });
const postService = new PostService({ db, postImageService });

// All routes are intentionally open (no JWT middleware) for now.
const app = buildApp({
  serviceName,
  logLevel,
  readinessCheck: () => db.ping(),
  postImageService,
  postService,
});

await startServiceServer({
  app,
  serviceName,
  port,
  host,
  onShutdown: () => db.close(),
});
