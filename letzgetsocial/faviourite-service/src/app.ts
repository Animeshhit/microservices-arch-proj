import { createServiceApp } from '@app/core/http';
import type { AuthMiddleware } from '@app/core/middleware';
import type { FastifyInstance, FastifyServerOptions } from 'fastify';
import { type CommentService, registerCommentRoutes } from './modules/comments/index.js';
import { type FavouriteService, registerFavouriteRoutes } from './modules/favourites/index.js';
import { type LikeService, registerLikeRoutes } from './modules/likes/index.js';

export interface BuildAppOptions {
  serviceName?: string;
  logLevel?: string;
  fastifyOptions?: FastifyServerOptions;
  readinessCheck?: () => Promise<boolean>;
  favouriteService?: FavouriteService;
  commentService?: CommentService;
  likeService?: LikeService;
  auth?: AuthMiddleware;
}

export function buildApp(options: BuildAppOptions = {}): FastifyInstance {
  const {
    serviceName = 'faviourite-service',
    logLevel,
    fastifyOptions,
    readinessCheck,
    favouriteService,
    commentService,
    likeService,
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

  if (commentService && auth) {
    registerCommentRoutes(app, commentService, auth);
  }

  if (likeService && auth) {
    registerLikeRoutes(app, likeService, auth);
  }

  return app;
}
