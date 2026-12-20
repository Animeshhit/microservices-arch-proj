import Fastify from 'fastify';

export function buildApp(options = {}) {
  const app = Fastify({
    logger: {
      level: process.env.LOG_LEVEL || 'info',
    },
    ...options,
  });

  app.get('/health', async () => {
    return { status: 'ok', service: 'order-service' };
  });

  return app;
}
