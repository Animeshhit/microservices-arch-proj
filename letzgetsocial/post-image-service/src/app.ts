import { createServiceApp } from '@app/core/http';
import type { AuthMiddleware } from '@app/core/middleware';
import type { FastifyInstance, FastifyServerOptions } from 'fastify';
import { type PostImageService, registerPostImageRoutes } from './modules/post-images/index.js';

export interface BuildAppOptions {
  serviceName?: string;
  logLevel?: string;
  fastifyOptions?: FastifyServerOptions;
  readinessCheck?: () => Promise<boolean>;
  postImageService?: PostImageService;
  auth?: AuthMiddleware;
}

export function buildApp(options: BuildAppOptions = {}): FastifyInstance {
  const {
    serviceName = 'post-image-service',
    logLevel,
    fastifyOptions,
    readinessCheck,
    postImageService,
    auth,
  } = options;

  const app = createServiceApp({
    serviceName,
    logLevel,
    fastifyOptions,
    readinessCheck,
  });

  if (postImageService && auth) {
    registerPostImageRoutes(app, postImageService, auth);
  }

  return app;
}
