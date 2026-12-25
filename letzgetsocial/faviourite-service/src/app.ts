import { createServiceApp } from '@app/core/http';
import type { AuthMiddleware } from '@app/core/middleware';
import type { FastifyInstance, FastifyServerOptions } from 'fastify';
import { type FavouriteService, registerFavouriteRoutes } from './modules/favourites/index.js';

export interface BuildAppOptions {
  serviceName?: string;
  logLevel?: string;
  fastifyOptions?: FastifyServerOptions;
  readinessCheck?: () => Promise<boolean>;
  favouriteService?: FavouriteService;
  auth?: AuthMiddleware;
}

export function buildApp(options: BuildAppOptions = {}): FastifyInstance {
  const {
    serviceName = 'faviourite-service',
    logLevel,
    fastifyOptions,
    readinessCheck,
    favouriteService,
    auth,
  } = options;

  const app = createServiceApp({
    serviceName,
    logLevel,
    fastifyOptions,
    readinessCheck,
  });

  if (favouriteService && auth) {
    registerFavouriteRoutes(app, favouriteService, auth);
  }

  return app;
}
