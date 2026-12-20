import type { FastifyInstance, FastifyRequest } from 'fastify';
import { type AdminAuthMiddleware, parseWith } from '../../core/index.js';
import type { ConfigManagerService } from './service.js';
import type { Actor } from './types.js';
import {
  configParamsSchema,
  createConfigSchema,
  createGroupSchema,
  groupParamsSchema,
  includeDeletedQuerySchema,
  listConfigsQuerySchema,
  listGroupsQuerySchema,
  listLogsQuerySchema,
  updateConfigSchema,
  updateGroupSchema,
} from './validation.js';

function actorOf(request: FastifyRequest): Actor | null {
  return request.user ? { email: request.user.email, name: request.user.name } : null;
}

export function registerConfigManagerRoutes(
  app: FastifyInstance,
  service: ConfigManagerService,
  auth: AdminAuthMiddleware
): void {
  const readGuard = [auth.authenticate];
  const writeGuard = [auth.requireAdminEmail];

  // ---------------- Groups CRUD (soft delete only) ----------------

  app.post('/v1/groups', { preHandler: writeGuard }, async (request, reply) => {
    const body = parseWith(createGroupSchema, request.body);
    const group = await service.createGroup(body, actorOf(request));
    return reply.status(201).send({ success: true, data: group });
  });

  app.get('/v1/groups', { preHandler: readGuard }, async (request) => {
    const groups = await service.listGroups(parseWith(listGroupsQuerySchema, request.query));
    return { success: true, data: groups };
  });

  app.get('/v1/groups/:groupId', { preHandler: readGuard }, async (request) => {
    const { groupId } = parseWith(groupParamsSchema, request.params);
    const { includeDeleted } = parseWith(includeDeletedQuerySchema, request.query);
    const group = await service.getGroupById(groupId, includeDeleted);
    return { success: true, data: group };
  });

  app.patch('/v1/groups/:groupId', { preHandler: writeGuard }, async (request) => {
    const { groupId } = parseWith(groupParamsSchema, request.params);
    const body = parseWith(updateGroupSchema, request.body);
    const group = await service.updateGroup(groupId, body, actorOf(request));
    return { success: true, data: group };
  });

  app.delete('/v1/groups/:groupId', { preHandler: writeGuard }, async (request) => {
    const { groupId } = parseWith(groupParamsSchema, request.params);
    const result = await service.softDeleteGroup(groupId, actorOf(request));
    return { success: true, data: result };
  });

  app.post('/v1/groups/:groupId/restore', { preHandler: writeGuard }, async (request) => {
    const { groupId } = parseWith(groupParamsSchema, request.params);
    const group = await service.restoreGroup(groupId, actorOf(request));
    return { success: true, data: group };
  });

  // ---------------- Config Key-Value Entries under a Group ----------------

  app.post('/v1/groups/:groupId/configs', { preHandler: writeGuard }, async (request, reply) => {
    const { groupId } = parseWith(groupParamsSchema, request.params);
    const body = parseWith(createConfigSchema, request.body);
    const entry = await service.createConfig(groupId, body, actorOf(request));
    return reply.status(201).send({ success: true, data: entry });
  });

  app.get('/v1/groups/:groupId/configs', { preHandler: readGuard }, async (request) => {
    const { groupId } = parseWith(groupParamsSchema, request.params);
    const entries = await service.listConfigs(
      groupId,
      parseWith(listConfigsQuerySchema, request.query)
    );
    return { success: true, data: entries };
  });

  app.get('/v1/groups/:groupId/map', { preHandler: readGuard }, async (request) => {
    const { groupId } = parseWith(groupParamsSchema, request.params);
    const mapped = await service.getGroupConfigMap(groupId);
    return { success: true, data: mapped };
  });

  app.get('/v1/groups/:groupId/configs/:configId', { preHandler: readGuard }, async (request) => {
    const { groupId, configId } = parseWith(configParamsSchema, request.params);
    const { includeDeleted } = parseWith(includeDeletedQuerySchema, request.query);
    const entry = await service.getConfigById(groupId, configId, includeDeleted);
    return { success: true, data: entry };
  });

  app.patch(
    '/v1/groups/:groupId/configs/:configId',
    { preHandler: writeGuard },
    async (request) => {
      const { groupId, configId } = parseWith(configParamsSchema, request.params);
      const body = parseWith(updateConfigSchema, request.body);
      const entry = await service.updateConfig(groupId, configId, body, actorOf(request));
      return { success: true, data: entry };
    }
  );

  app.delete(
    '/v1/groups/:groupId/configs/:configId',
    { preHandler: writeGuard },
    async (request) => {
      const { groupId, configId } = parseWith(configParamsSchema, request.params);
      const entry = await service.softDeleteConfig(groupId, configId, actorOf(request));
      return { success: true, data: entry };
    }
  );

  app.post(
    '/v1/groups/:groupId/configs/:configId/restore',
    { preHandler: writeGuard },
    async (request) => {
      const { groupId, configId } = parseWith(configParamsSchema, request.params);
      const entry = await service.restoreConfig(groupId, configId, actorOf(request));
      return { success: true, data: entry };
    }
  );

  // ---------------- Audit / Change Logs ----------------

  app.get('/v1/logs', { preHandler: readGuard }, async (request) => {
    const logs = await service.listLogs(parseWith(listLogsQuerySchema, request.query));
    return { success: true, data: logs };
  });

  app.get('/v1/groups/:groupId/logs', { preHandler: readGuard }, async (request) => {
    const { groupId } = parseWith(groupParamsSchema, request.params);
    const logs = await service.listLogs({
      ...parseWith(listLogsQuerySchema, request.query),
      groupId,
    });
    return { success: true, data: logs };
  });

  app.get(
    '/v1/groups/:groupId/configs/:configId/logs',
    { preHandler: readGuard },
    async (request) => {
      const { groupId, configId } = parseWith(configParamsSchema, request.params);
      const logs = await service.listLogs({
        ...parseWith(listLogsQuerySchema, request.query),
        groupId,
        entityType: 'config',
        entityId: configId,
      });
      return { success: true, data: logs };
    }
  );
}
