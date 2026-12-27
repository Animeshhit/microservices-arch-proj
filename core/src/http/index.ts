import Fastify, {
  type FastifyInstance,
  type FastifyServerOptions,
  type RouteHandlerMethod,
} from 'fastify';
import { registerErrorHandler } from '../errors/index.js';
import { createLoggerOptions, flushElkLogs } from '../logger/index.js';
import type { ServiceHealth } from '../types/index.js';

export interface CreateServiceAppOptions {
  serviceName: string;
  logLevel?: string;
  fastifyOptions?: FastifyServerOptions;
  readinessCheck?: () => Promise<boolean>;
}

export function createServiceApp(options: CreateServiceAppOptions): FastifyInstance {
  const { serviceName, logLevel, fastifyOptions = {}, readinessCheck } = options;

  const app = Fastify({
    logger: createLoggerOptions({ serviceName, level: logLevel }),
    ...fastifyOptions,
  });

  registerErrorHandler(app);

  // Served at both `/health` and `/v1/health` (auth-service and the admin panel probe the `/v1` paths).
  const healthHandler = async (): Promise<ServiceHealth> => {
    return {
      status: 'ok',
      service: serviceName,
      uptime: process.uptime(),
      timestamp: new Date().toISOString(),
    };
  };
  app.get('/health', healthHandler);
  app.get('/v1/health', healthHandler);

  if (readinessCheck) {
    const readyHandler: RouteHandlerMethod = async (_request, reply) => {
      try {
        const ready = await readinessCheck();
        if (!ready) {
          return reply
            .status(503)
            .send({ status: 'degraded', service: serviceName, database: 'disconnected' });
        }
        return reply
          .status(200)
          .send({ status: 'ok', service: serviceName, database: 'connected' });
      } catch (err) {
        app.log.error(err, 'Readiness check failed');
        return reply
          .status(503)
          .send({ status: 'degraded', service: serviceName, database: 'disconnected' });
      }
    };
    app.get('/ready', readyHandler);
    app.get('/v1/ready', readyHandler);
  }

  return app;
}

export interface StartServiceServerOptions {
  app: FastifyInstance;
  serviceName: string;
  port: number;
  host?: string;
  onShutdown?: () => Promise<void>;
}

export async function startServiceServer(options: StartServiceServerOptions): Promise<void> {
  const { app, serviceName, port, host = '0.0.0.0', onShutdown } = options;
  let shuttingDown = false;

  const shutdown = async (signal: NodeJS.Signals): Promise<void> => {
    if (shuttingDown) return;
    shuttingDown = true;

    app.log.info({ signal }, `Shutting down ${serviceName}`);
    try {
      await app.close();
      if (onShutdown) {
        await onShutdown();
      }
      await flushElkLogs();
      process.exit(0);
    } catch (err) {
      app.log.error(err, `Error during ${serviceName} shutdown`);
      await flushElkLogs();
      process.exit(1);
    }
  };

  process.on('SIGINT', () => {
    void shutdown('SIGINT');
  });
  process.on('SIGTERM', () => {
    void shutdown('SIGTERM');
  });

  try {
    await app.listen({ port, host });
  } catch (err) {
    app.log.error(err);
    process.exit(1);
  }
}
