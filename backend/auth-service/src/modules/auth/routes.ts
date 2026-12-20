import type { FastifyInstance, preHandlerHookHandler } from 'fastify';
import { ForbiddenError, UnauthorizedError } from '@app/core/errors';
import { createAuthMiddleware } from '@app/core/middleware';
import type { AuthService } from './service.js';
import type {
  ListUsersQuery,
  LoginInput,
  RegisterInput,
  UpdateServiceStatusInput,
  UpdateUserInput,
} from './types.js';

export function registerAuthRoutes(app: FastifyInstance, authService: AuthService): void {
  const auth = createAuthMiddleware({
    verifyToken: (token) => authService.verifyToken(token),
  });

  const adminEmail = authService.getAdminEmail();

  const requireAdmin: preHandlerHookHandler = async (request) => {
    if (!request.user) {
      throw new UnauthorizedError('Authentication required');
    }
    if (request.user.email.trim().toLowerCase() !== adminEmail) {
      throw new ForbiddenError(`This action is restricted to ${adminEmail}`);
    }
  };

  const adminGuard = [auth.authenticate, requireAdmin];

  // ---------------- Public Route ----------------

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

  // ---------------- Authenticated JWT Routes (any valid user/service) ----------------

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

  // ---------------- Admin-Only Routes (admin@admin.com token required) ----------------

  app.post<{ Body: RegisterInput }>(
    '/v1/auth/register',
    {
      preHandler: adminGuard,
      schema: {
        body: {
          type: 'object',
          required: ['name', 'email', 'password'],
          additionalProperties: false,
          properties: {
            name: { type: 'string', minLength: 1, maxLength: 120 },
            email: { type: 'string', minLength: 3, maxLength: 255 },
            password: { type: 'string', minLength: 6, maxLength: 255 },
            role: { type: 'string', enum: ['user', 'service'] },
            serviceUrl: { type: ['string', 'null'], maxLength: 500 },
          },
        },
      },
    },
    async (request, reply) => {
      const result = await authService.register(request.body);
      return reply.status(201).send({ success: true, data: result });
    }
  );

  app.get<{ Querystring: ListUsersQuery }>(
    '/v1/auth/users',
    {
      preHandler: adminGuard,
      schema: {
        querystring: {
          type: 'object',
          properties: {
            role: { type: 'string', enum: ['admin', 'user', 'service'] },
            includeDeleted: { type: 'boolean' },
            search: { type: 'string' },
          },
        },
      },
    },
    async (request) => {
      const result = await authService.listUsers(request.query);
      return { success: true, data: result };
    }
  );

  app.get<{ Params: { userId: string } }>(
    '/v1/auth/users/:userId',
    {
      preHandler: adminGuard,
      schema: {
        params: {
          type: 'object',
          required: ['userId'],
          properties: {
            userId: { type: 'string', format: 'uuid' },
          },
        },
      },
    },
    async (request) => {
      const user = await authService.getUserById(request.params.userId);
      return { success: true, data: user };
    }
  );

  app.patch<{ Params: { userId: string }; Body: UpdateUserInput }>(
    '/v1/auth/users/:userId',
    {
      preHandler: adminGuard,
      schema: {
        params: {
          type: 'object',
          required: ['userId'],
          properties: {
            userId: { type: 'string', format: 'uuid' },
          },
        },
        body: {
          type: 'object',
          additionalProperties: false,
          properties: {
            name: { type: 'string', minLength: 1, maxLength: 120 },
            email: { type: 'string', minLength: 3, maxLength: 255 },
            password: { type: 'string', minLength: 6, maxLength: 255 },
            serviceUrl: { type: ['string', 'null'], maxLength: 500 },
          },
        },
      },
    },
    async (request) => {
      const user = await authService.updateUser(request.params.userId, request.body);
      return { success: true, data: user };
    }
  );

  app.delete<{ Params: { userId: string } }>(
    '/v1/auth/users/:userId',
    {
      preHandler: adminGuard,
      schema: {
        params: {
          type: 'object',
          required: ['userId'],
          properties: {
            userId: { type: 'string', format: 'uuid' },
          },
        },
      },
    },
    async (request) => {
      const user = await authService.softDeleteUser(request.params.userId);
      return { success: true, data: user };
    }
  );

  app.post<{ Params: { userId: string } }>(
    '/v1/auth/users/:userId/restore',
    {
      preHandler: adminGuard,
      schema: {
        params: {
          type: 'object',
          required: ['userId'],
          properties: {
            userId: { type: 'string', format: 'uuid' },
          },
        },
      },
    },
    async (request) => {
      const user = await authService.restoreUser(request.params.userId);
      return { success: true, data: user };
    }
  );

  app.patch<{ Params: { serviceId: string }; Body: UpdateServiceStatusInput }>(
    '/v1/auth/services/:serviceId/status',
    {
      preHandler: adminGuard,
      schema: {
        params: {
          type: 'object',
          required: ['serviceId'],
          properties: {
            serviceId: { type: 'string', format: 'uuid' },
          },
        },
        body: {
          type: 'object',
          required: ['status'],
          additionalProperties: false,
          properties: {
            status: { type: 'string', enum: ['active', 'inactive', 'disabled'] },
          },
        },
      },
    },
    async (request) => {
      const service = await authService.updateServiceStatus(
        request.params.serviceId,
        request.body.status
      );
      return { success: true, data: service };
    }
  );

  // ---------------- Public Service Health & Status Route ----------------

  app.get('/v1/auth/services/health', async () => {
    const health = await authService.getServicesHealth();
    return { success: true, data: health };
  });
}
