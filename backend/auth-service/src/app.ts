import { createServiceApp } from '@app/core/http';
import type { FastifyInstance, FastifyServerOptions } from 'fastify';
import { type AuthService, registerAuthRoutes } from './modules/auth/index.js';

export interface BuildAppOptions {
  serviceName?: string;
  logLevel?: string;
  fastifyOptions?: FastifyServerOptions;
  readinessCheck?: () => Promise<boolean>;
  authService?: AuthService;
}

export function buildApp(options: BuildAppOptions = {}): FastifyInstance {
  const {
    serviceName = 'auth-service',
    logLevel,
    fastifyOptions,
    readinessCheck,
    authService,
  } = options;

  const app = createServiceApp({
    serviceName,
    logLevel,
    fastifyOptions,
    readinessCheck,
  });

  if (authService) {
    registerAuthRoutes(app, authService);
  }

  return app;
}
