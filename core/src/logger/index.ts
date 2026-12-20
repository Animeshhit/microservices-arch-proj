import type { FastifyServerOptions } from 'fastify';

export interface LoggerConfig {
  serviceName: string;
  level?: string;
}

export function createLoggerOptions(config: LoggerConfig): NonNullable<FastifyServerOptions['logger']> {
  return {
    level: config.level ?? process.env.LOG_LEVEL ?? 'info',
    base: {
      service: config.serviceName,
    },
  };
}
