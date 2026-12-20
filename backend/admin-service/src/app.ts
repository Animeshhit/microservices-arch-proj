import Fastify, { type FastifyInstance, type FastifyServerOptions } from 'fastify';
import {
  type AdminAuthMiddleware,
  createLoggerOptions,
  registerErrorHandlers,
} from './core/index.js';
import {
  type ConfigManagerService,
  registerConfigManagerRoutes,
} from './modules/config-manager/index.js';

export interface BuildAppOptions {
  serviceName?: string;
  logLevel?: string;
  fastifyOptions?: FastifyServerOptions;
  readinessCheck: () => Promise<boolean>;
  configManagerService?: ConfigManagerService;
  authMiddleware?: AdminAuthMiddleware;
}

export function buildApp(options: BuildAppOptions): FastifyInstance {
  const {
    serviceName = 'admin-service',
    logLevel = 'info',
    fastifyOptions = {},
    readinessCheck,
    configManagerService,
    authMiddleware,
  } = options;

  const app = Fastify({
    logger: createLoggerOptions(serviceName, logLevel),
    ...fastifyOptions,
  });

  registerErrorHandlers(app);

  app.get('/v1/health', async () => {
    return {
      status: 'ok',
      service: serviceName,
      uptime: process.uptime(),
      timestamp: new Date().toISOString(),
    };
  });

  app.get('/v1/ready', async (_request, reply) => {
    try {
      const ready = await readinessCheck();
      if (!ready) {
        return reply.status(503).send({
          status: 'degraded',
          service: serviceName,
          database: 'disconnected',
        });
      }
      return reply.status(200).send({
        status: 'ok',
        service: serviceName,
        database: 'connected',
      });
    } catch (err) {
      app.log.error(err, 'MongoDB readiness check failed');
      return reply.status(503).send({
        status: 'degraded',
        service: serviceName,
        database: 'disconnected',
      });
    }
  });

  if (configManagerService) {
    if (!authMiddleware) {
      throw new Error('authMiddleware is required when configManagerService is registered');
    }
    registerConfigManagerRoutes(app, configManagerService, authMiddleware);
  }

  return app;
}
