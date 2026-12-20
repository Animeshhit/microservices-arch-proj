import type { FastifyServerOptions } from 'fastify';

export function createLoggerOptions(
  serviceName: string,
  level = 'info'
): NonNullable<FastifyServerOptions['logger']> {
  return {
    level,
    base: {
      service: serviceName,
    },
  };
}
