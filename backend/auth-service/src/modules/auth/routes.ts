import type { FastifyInstance } from 'fastify';
import { createAuthMiddleware } from '@app/core/middleware';
import type { AuthService } from './service.js';
import type { LoginInput, RegisterInput } from './types.js';

export function registerAuthRoutes(app: FastifyInstance, authService: AuthService): void {
  const auth = createAuthMiddleware({
    verifyToken: (token) => authService.verifyToken(token),
  });

  app.post<{ Body: RegisterInput }>(
    '/v1/auth/register',
    {
      schema: {
        body: {
          type: 'object',
          required: ['name', 'email', 'password'],
          additionalProperties: false,
          properties: {
            name: { type: 'string', minLength: 1, maxLength: 120 },
            email: { type: 'string', minLength: 3, maxLength: 255 },
            password: { type: 'string', minLength: 6, maxLength: 255 },
          },
        },
      },
    },
    async (request, reply) => {
      const result = await authService.register(request.body);
      return reply.status(201).send({ success: true, data: result });
    }
  );

  app.post<{ Body: LoginInput }>(
    '/v1/auth/login',
    {
      schema: {
        body: {
          type: 'object',
          required: ['email', 'password'],
          additionalProperties: false,
          properties: {
            email: { type: 'string', minLength: 3, maxLength: 255 },
            password: { type: 'string', minLength: 1, maxLength: 255 },
          },
        },
      },
    },
    async (request) => {
      const result = await authService.login(request.body);
      return { success: true, data: result };
    }
  );

  app.get('/v1/auth/me', { preHandler: [auth.authenticate] }, async (request) => {
    const user = await authService.getUserById(request.user!.sub);
    return { success: true, data: user };
  });

  app.get('/v1/auth/verify', { preHandler: [auth.authenticate] }, async (request) => {
    return {
      success: true,
      data: {
        valid: true,
        user: request.user,
      },
    };
  });
}
