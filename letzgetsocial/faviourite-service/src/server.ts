import { getEnv } from '@app/core/config';
import {
  createConfigManager,
  createGlobalConfigManager,
} from '@app/core/config-manager';
import { createPostgresPoolFromGlobalConfig } from '@app/core/db';
import { startServiceServer } from '@app/core/http';
import { configureElkLoggerFromGlobalConfig } from '@app/core/logger';
import { createAuthMiddlewareFromGlobalConfig } from '@app/core/middleware';
import { buildApp } from './app.js';
import { PostLinkClient } from './lib/post-client.js';
import { CommentService, ensureCommentsSchema } from './modules/comments/index.js';
import {
  FavouriteService,
  ensureFavouritesSchema,
} from './modules/favourites/index.js';
import { LikeService, ensureLikesSchema } from './modules/likes/index.js';

const serviceName = getEnv('SERVICE_NAME', 'faviourite-service') ?? 'faviourite-service';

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

const port = serviceConfig.getNumber('PORT', Number(process.env.PORT) || 3004) ?? 3004;
const host = serviceConfig.getString('HOST', process.env.HOST ?? '0.0.0.0') ?? '0.0.0.0';
const logLevel = serviceConfig.getString('LOG_LEVEL', process.env.LOG_LEVEL ?? 'info') ?? 'info';
const postImageServiceUrl =
  serviceConfig.getString(
    'POST_IMAGE_SERVICE_URL',
    process.env.POST_IMAGE_SERVICE_URL ?? 'http://127.0.0.1:3005'
  ) ?? 'http://127.0.0.1:3005';

// 3. Connects to PostgreSQL using DATABASE_URL from "global-config".
const db = await createPostgresPoolFromGlobalConfig({
  configManager: globalConfig,
  applicationName: serviceName,
});

await Promise.all([
  ensureFavouritesSchema(db),
  ensureCommentsSchema(db),
  ensureLikesSchema(db),
]);

// 4. Creates JWT middleware using JWT_SECRET from "global-config".
const auth = await createAuthMiddlewareFromGlobalConfig({
  configManager: globalConfig,
});

// 5. Links comments and likes to posts in post-image-service.
const postClient = new PostLinkClient({ baseUrl: postImageServiceUrl });

const favouriteService = new FavouriteService({ db });
const commentService = new CommentService({ db, postClient });
const likeService = new LikeService({ db, postClient });

const app = buildApp({
  serviceName,
  logLevel,
  readinessCheck: () => db.ping(),
  favouriteService,
  commentService,
  likeService,
  auth,
});

await startServiceServer({
  app,
  serviceName,
  port,
  host,
  onShutdown: () => db.close(),
});
