import type { FastifyInstance, preHandlerHookHandler } from 'fastify';
import { ForbiddenError, UnauthorizedError } from '@app/core/errors';
import { createAuthMiddleware } from '@app/core/middleware';
import { parseWith } from '@app/core/validation';
import type { AuthService } from './service.js';
import {
  listUsersQuerySchema,
  loginSchema,
  registerSchema,
  serviceIdParamsSchema,
  updateServiceStatusSchema,
  updateUserSchema,
  userIdParamsSchema,
} from './validation.js';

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

  app.post('/v1/auth/login', async (request) => {
    const result = await authService.login(parseWith(loginSchema, request.body));
    return { success: true, data: result };
  });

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

  app.post('/v1/auth/register', { preHandler: adminGuard }, async (request, reply) => {
    const result = await authService.register(parseWith(registerSchema, request.body));
    return reply.status(201).send({ success: true, data: result });
  });

  app.get('/v1/auth/users', { preHandler: adminGuard }, async (request) => {
    const result = await authService.listUsers(parseWith(listUsersQuerySchema, request.query));
    return { success: true, data: result };
  });

  app.get('/v1/auth/users/:userId', { preHandler: adminGuard }, async (request) => {
    const { userId } = parseWith(userIdParamsSchema, request.params);
    const user = await authService.getUserById(userId);
    return { success: true, data: user };
  });

  app.patch('/v1/auth/users/:userId', { preHandler: adminGuard }, async (request) => {
    const { userId } = parseWith(userIdParamsSchema, request.params);
    const body = parseWith(updateUserSchema, request.body);
    const user = await authService.updateUser(userId, body);
    return { success: true, data: user };
  });

  app.delete('/v1/auth/users/:userId', { preHandler: adminGuard }, async (request) => {
    const { userId } = parseWith(userIdParamsSchema, request.params);
    const user = await authService.softDeleteUser(userId);
    return { success: true, data: user };
  });

  app.post('/v1/auth/users/:userId/restore', { preHandler: adminGuard }, async (request) => {
    const { userId } = parseWith(userIdParamsSchema, request.params);
    const user = await authService.restoreUser(userId);
    return { success: true, data: user };
  });

  app.patch(
    '/v1/auth/services/:serviceId/status',
    { preHandler: adminGuard },
    async (request) => {
      const { serviceId } = parseWith(serviceIdParamsSchema, request.params);
      const { status } = parseWith(updateServiceStatusSchema, request.body);
      const service = await authService.updateServiceStatus(serviceId, status);
      return { success: true, data: service };
    }
  );

  // ---------------- Public Service Health & Status Route ----------------

  app.get('/v1/auth/services/health', async () => {
    const health = await authService.getServicesHealth();
    return { success: true, data: health };
  });
}
