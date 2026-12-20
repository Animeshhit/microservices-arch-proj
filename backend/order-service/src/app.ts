import Fastify, {
  type FastifyInstance,
  type FastifyServerOptions,
} from 'fastify';

export function buildApp(options: FastifyServerOptions = {}): FastifyInstance {
  const app = Fastify({
    logger: {
      level: process.env.LOG_LEVEL ?? 'info',
    },
    ...options,
  });

  app.get('/health', async () => {
    return { status: 'ok', service: 'order-service' };
  });

  return app;
}
