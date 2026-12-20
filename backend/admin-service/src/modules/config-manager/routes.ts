import type { FastifyInstance, FastifyRequest } from 'fastify';
import type { AdminAuthMiddleware } from '../../core/index.js';
import type { ConfigManagerService } from './service.js';
import type {
  Actor,
  CreateConfigInput,
  CreateGroupInput,
  ListConfigsQuery,
  ListGroupsQuery,
  ListLogsQuery,
  UpdateConfigInput,
  UpdateGroupInput,
} from './types.js';

// Empty JSON Schema accepts any JSON value (string, number, boolean, object, array, null)
// without AJV coercing numbers/booleans into strings or triggering strict-mode union warnings.
const configValueSchema = {};

const groupParamsSchema = {
  type: 'object',
  required: ['groupId'],
  properties: {
    groupId: { type: 'string', minLength: 1 },
  },
};

const configParamsSchema = {
  type: 'object',
  required: ['groupId', 'configId'],
  properties: {
    groupId: { type: 'string', minLength: 1 },
    configId: { type: 'string', minLength: 1 },
  },
};

const logsQuerySchema = {
  type: 'object',
  properties: {
    groupId: { type: 'string', minLength: 1 },
    entityId: { type: 'string', minLength: 1 },
    entityType: { type: 'string', enum: ['group', 'config'] },
    action: { type: 'string', enum: ['create', 'update', 'soft_delete', 'restore'] },
    page: { type: 'integer', minimum: 1 },
    limit: { type: 'integer', minimum: 1, maximum: 100 },
  },
};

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

  app.post<{ Body: CreateGroupInput }>(
    '/v1/groups',
    {
      preHandler: writeGuard,
      schema: {
        body: {
          type: 'object',
          required: ['name'],
          additionalProperties: false,
          properties: {
            name: { type: 'string', minLength: 1, maxLength: 120 },
            slug: { type: 'string', minLength: 1, maxLength: 120 },
            description: { type: 'string', maxLength: 500 },
          },
        },
      },
    },
    async (request, reply) => {
      const group = await service.createGroup(request.body, actorOf(request));
      return reply.status(201).send({ success: true, data: group });
    }
  );

  app.get<{ Querystring: ListGroupsQuery }>(
    '/v1/groups',
    {
      preHandler: readGuard,
      schema: {
        querystring: {
          type: 'object',
          properties: {
            includeDeleted: { type: 'boolean' },
            search: { type: 'string' },
          },
        },
      },
    },
    async (request) => {
      const groups = await service.listGroups(request.query);
      return { success: true, data: groups };
    }
  );

  app.get<{ Params: { groupId: string }; Querystring: { includeDeleted?: boolean } }>(
    '/v1/groups/:groupId',
    {
      preHandler: readGuard,
      schema: {
        params: groupParamsSchema,
        querystring: {
          type: 'object',
          properties: {
            includeDeleted: { type: 'boolean' },
          },
        },
      },
    },
    async (request) => {
      const group = await service.getGroupById(
        request.params.groupId,
        request.query.includeDeleted
      );
      return { success: true, data: group };
    }
  );

  app.patch<{ Params: { groupId: string }; Body: UpdateGroupInput }>(
    '/v1/groups/:groupId',
    {
      preHandler: writeGuard,
      schema: {
        params: groupParamsSchema,
        body: {
          type: 'object',
          additionalProperties: false,
          properties: {
            name: { type: 'string', minLength: 1, maxLength: 120 },
            slug: { type: 'string', minLength: 1, maxLength: 120 },
            description: { type: 'string', maxLength: 500 },
          },
        },
      },
    },
    async (request) => {
      const group = await service.updateGroup(
        request.params.groupId,
        request.body,
        actorOf(request)
      );
      return { success: true, data: group };
    }
  );

  app.delete<{ Params: { groupId: string } }>(
    '/v1/groups/:groupId',
    {
      preHandler: writeGuard,
      schema: {
        params: groupParamsSchema,
      },
    },
    async (request) => {
      const result = await service.softDeleteGroup(
        request.params.groupId,
        actorOf(request)
      );
      return { success: true, data: result };
    }
  );

  app.post<{ Params: { groupId: string } }>(
    '/v1/groups/:groupId/restore',
    {
      preHandler: writeGuard,
      schema: {
        params: groupParamsSchema,
      },
    },
    async (request) => {
      const group = await service.restoreGroup(
        request.params.groupId,
        actorOf(request)
      );
      return { success: true, data: group };
    }
  );

  // ---------------- Config Key-Value Entries under a Group ----------------

  app.post<{ Params: { groupId: string }; Body: CreateConfigInput }>(
    '/v1/groups/:groupId/configs',
    {
      preHandler: writeGuard,
      schema: {
        params: groupParamsSchema,
        body: {
          type: 'object',
          required: ['key'],
          additionalProperties: false,
          properties: {
            key: { type: 'string', minLength: 1, maxLength: 200 },
            value: configValueSchema,
            defaultValue: configValueSchema,
            description: { type: 'string', maxLength: 500 },
            isSecret: { type: 'boolean' },
          },
        },
      },
    },
    async (request, reply) => {
      const entry = await service.createConfig(
        request.params.groupId,
        request.body,
        actorOf(request)
      );
      return reply.status(201).send({ success: true, data: entry });
    }
  );

  app.get<{ Params: { groupId: string }; Querystring: ListConfigsQuery }>(
    '/v1/groups/:groupId/configs',
    {
      preHandler: readGuard,
      schema: {
        params: groupParamsSchema,
        querystring: {
          type: 'object',
          properties: {
            includeDeleted: { type: 'boolean' },
            search: { type: 'string' },
          },
        },
      },
    },
    async (request) => {
      const entries = await service.listConfigs(request.params.groupId, request.query);
      return { success: true, data: entries };
    }
  );

  app.get<{ Params: { groupId: string } }>(
    '/v1/groups/:groupId/map',
    {
      preHandler: readGuard,
      schema: {
        params: groupParamsSchema,
      },
    },
    async (request) => {
      const mapped = await service.getGroupConfigMap(request.params.groupId);
      return { success: true, data: mapped };
    }
  );

  app.get<{
    Params: { groupId: string; configId: string };
    Querystring: { includeDeleted?: boolean };
  }>(
    '/v1/groups/:groupId/configs/:configId',
    {
      preHandler: readGuard,
      schema: {
        params: configParamsSchema,
        querystring: {
          type: 'object',
          properties: {
            includeDeleted: { type: 'boolean' },
          },
        },
      },
    },
    async (request) => {
      const entry = await service.getConfigById(
        request.params.groupId,
        request.params.configId,
        request.query.includeDeleted
      );
      return { success: true, data: entry };
    }
  );

  app.patch<{
    Params: { groupId: string; configId: string };
    Body: UpdateConfigInput;
  }>(
    '/v1/groups/:groupId/configs/:configId',
    {
      preHandler: writeGuard,
      schema: {
        params: configParamsSchema,
        body: {
          type: 'object',
          additionalProperties: false,
          properties: {
            key: { type: 'string', minLength: 1, maxLength: 200 },
            value: configValueSchema,
            defaultValue: configValueSchema,
            description: { type: 'string', maxLength: 500 },
            isSecret: { type: 'boolean' },
          },
        },
      },
    },
    async (request) => {
      const entry = await service.updateConfig(
        request.params.groupId,
        request.params.configId,
        request.body,
        actorOf(request)
      );
      return { success: true, data: entry };
    }
  );

  app.delete<{ Params: { groupId: string; configId: string } }>(
    '/v1/groups/:groupId/configs/:configId',
    {
      preHandler: writeGuard,
      schema: {
        params: configParamsSchema,
      },
    },
    async (request) => {
      const entry = await service.softDeleteConfig(
        request.params.groupId,
        request.params.configId,
        actorOf(request)
      );
      return { success: true, data: entry };
    }
  );

  app.post<{ Params: { groupId: string; configId: string } }>(
    '/v1/groups/:groupId/configs/:configId/restore',
    {
      preHandler: writeGuard,
      schema: {
        params: configParamsSchema,
      },
    },
    async (request) => {
      const entry = await service.restoreConfig(
        request.params.groupId,
        request.params.configId,
        actorOf(request)
      );
      return { success: true, data: entry };
    }
  );

  // ---------------- Audit / Change Logs ----------------

  app.get<{ Querystring: ListLogsQuery }>(
    '/v1/logs',
    {
      preHandler: readGuard,
      schema: {
        querystring: logsQuerySchema,
      },
    },
    async (request) => {
      const logs = await service.listLogs(request.query);
      return { success: true, data: logs };
    }
  );

  app.get<{ Params: { groupId: string }; Querystring: ListLogsQuery }>(
    '/v1/groups/:groupId/logs',
    {
      preHandler: readGuard,
      schema: {
        params: groupParamsSchema,
        querystring: logsQuerySchema,
      },
    },
    async (request) => {
      const logs = await service.listLogs({
        ...request.query,
        groupId: request.params.groupId,
      });
      return { success: true, data: logs };
    }
  );

  app.get<{
    Params: { groupId: string; configId: string };
    Querystring: ListLogsQuery;
  }>(
    '/v1/groups/:groupId/configs/:configId/logs',
    {
      preHandler: readGuard,
      schema: {
        params: configParamsSchema,
        querystring: logsQuerySchema,
      },
    },
    async (request) => {
      const logs = await service.listLogs({
        ...request.query,
        groupId: request.params.groupId,
        entityType: 'config',
        entityId: request.params.configId,
      });
      return { success: true, data: logs };
    }
  );
}
