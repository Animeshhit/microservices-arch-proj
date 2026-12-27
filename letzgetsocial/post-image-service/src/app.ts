import { createServiceApp } from '@app/core/http';
import type { FastifyInstance, FastifyServerOptions } from 'fastify';
import { type PostImageService, registerPostImageRoutes } from './modules/post-images/index.js';
import { type PostService, registerPostRoutes } from './modules/posts/index.js';

export interface BuildAppOptions {
  serviceName?: string;
  logLevel?: string;
  fastifyOptions?: FastifyServerOptions;
  readinessCheck?: () => Promise<boolean>;
  postImageService?: PostImageService;
  postService?: PostService;
}

export function buildApp(options: BuildAppOptions = {}): FastifyInstance {
  const {
    serviceName = 'post-image-service',
    logLevel,
    fastifyOptions,
    readinessCheck,
    postImageService,
    postService,
  } = options;

  const app = createServiceApp({
    serviceName,
    logLevel,
    fastifyOptions,
    readinessCheck,
  });

  if (postService) {
    registerPostRoutes(app, postService);
  }

  if (postImageService) {
    registerPostImageRoutes(app, postImageService);
  }

  return app;
}
