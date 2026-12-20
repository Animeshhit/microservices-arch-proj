import { createServiceApp } from '@app/core/http';
import type { FastifyInstance, FastifyServerOptions } from 'fastify';

export interface BuildAppOptions {
  serviceName?: string;
  logLevel?: string;
  fastifyOptions?: FastifyServerOptions;
  readinessCheck?: () => Promise<boolean>;
}

export function buildApp(options: BuildAppOptions = {}): FastifyInstance {
  const {
    serviceName = 'admin-service',
    logLevel,
    fastifyOptions,
    readinessCheck,
  } = options;

  const app = createServiceApp({
    serviceName,
    logLevel,
    fastifyOptions,
    readinessCheck,
  });

  // Register admin-service routes here

  return app;
}
