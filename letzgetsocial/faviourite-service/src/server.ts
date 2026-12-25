import { getEnv } from '@app/core/config';
import {
  createConfigManager,
  createGlobalConfigManager,
} from '@app/core/config-manager';
import { createPostgresPoolFromGlobalConfig } from '@app/core/db';
import { startServiceServer } from '@app/core/http';
import { createAuthMiddlewareFromGlobalConfig } from '@app/core/middleware';
import { buildApp } from './app.js';
import {
  FavouriteService,
  ensureFavouritesSchema,
} from './modules/favourites/index.js';

const serviceName = getEnv('SERVICE_NAME', 'faviourite-service') ?? 'faviourite-service';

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

const port = serviceConfig.getNumber('PORT', Number(process.env.PORT) || 3004) ?? 3004;
const host = serviceConfig.getString('HOST', process.env.HOST ?? '0.0.0.0') ?? '0.0.0.0';
const logLevel = serviceConfig.getString('LOG_LEVEL', process.env.LOG_LEVEL ?? 'info') ?? 'info';

// 3. Connects to PostgreSQL using DATABASE_URL from "global-config".
const db = await createPostgresPoolFromGlobalConfig({
  configManager: globalConfig,
  applicationName: serviceName,
});

await ensureFavouritesSchema(db);

// 4. Creates JWT middleware using JWT_SECRET from "global-config".
const auth = await createAuthMiddlewareFromGlobalConfig({
  configManager: globalConfig,
});

const favouriteService = new FavouriteService({ db });

const app = buildApp({
  serviceName,
  logLevel,
  readinessCheck: () => db.ping(),
  favouriteService,
  auth,
});

await startServiceServer({
  app,
  serviceName,
  port,
  host,
  onShutdown: () => db.close(),
});
