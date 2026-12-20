import { createServiceApp } from '@app/core/http';
import type { AuthMiddleware } from '@app/core/middleware';
import multipart from '@fastify/multipart';
import type { FastifyInstance, FastifyServerOptions } from 'fastify';
import {
  MAX_IMAGE_BYTES,
  MAX_IMAGES_PER_PRODUCT,
  registerProductRoutes,
  type ProductService,
} from './modules/products/index.js';

export interface BuildAppOptions {
  serviceName?: string;
  logLevel?: string;
  fastifyOptions?: FastifyServerOptions;
  readinessCheck?: () => Promise<boolean>;
  auth?: AuthMiddleware;
  productService?: ProductService;
}

export function buildApp(options: BuildAppOptions = {}): FastifyInstance {
  const {
    serviceName = 'order-service',
    logLevel,
    fastifyOptions,
    readinessCheck,
    auth,
    productService,
  } = options;

  const app = createServiceApp({
    serviceName,
    logLevel,
    fastifyOptions,
    readinessCheck,
  });

  if (productService && auth) {
    app.register(multipart, {
      limits: { fileSize: MAX_IMAGE_BYTES, files: MAX_IMAGES_PER_PRODUCT },
    });
    registerProductRoutes(app, productService, auth);
  }

  return app;
}
