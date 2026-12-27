import type { FastifyInstance } from 'fastify';
import type { AuthMiddleware } from '@app/core/middleware';
import type { LikeService } from './service.js';
import type { BatchStatsInput, LikeBodyInput } from './types.js';

export function registerLikeRoutes(
  app: FastifyInstance,
  likeService: LikeService,
  auth: AuthMiddleware
): void {
  // Uses optionalAuth so it works both with a JWT and directly with open post-image-service calls
  const guard = [auth.optionalAuth];

  app.post<{ Params: { postId: string }; Body: LikeBodyInput }>(
    '/v1/posts/:postId/likes',
    {
      preHandler: guard,
      schema: {
        params: {
          type: 'object',
          required: ['postId'],
          properties: {
            postId: { type: 'string', minLength: 1, maxLength: 128 },
          },
        },
        body: {
          type: 'object',
          additionalProperties: false,
          properties: {
            userId: { type: 'string', minLength: 1, maxLength: 128 },
          },
        },
      },
    },
    async (request, reply) => {
      const userId = request.user?.sub ?? request.body?.userId ?? 'anonymous';
      const result = await likeService.like(request.params.postId, userId);
      return reply.status(201).send({ success: true, data: result });
    }
  );

  app.delete<{ Params: { postId: string }; Querystring: { userId?: string } }>(
    '/v1/posts/:postId/likes',
    {
      preHandler: guard,
      schema: {
        params: {
          type: 'object',
          required: ['postId'],
          properties: {
            postId: { type: 'string', minLength: 1, maxLength: 128 },
          },
        },
        querystring: {
          type: 'object',
          properties: {
            userId: { type: 'string', minLength: 1, maxLength: 128 },
          },
        },
      },
    },
    async (request) => {
      const userId = request.user?.sub ?? request.query.userId ?? 'anonymous';
      const result = await likeService.unlike(request.params.postId, userId);
      return { success: true, data: result };
    }
  );

  app.post<{ Params: { postId: string }; Body: LikeBodyInput }>(
    '/v1/posts/:postId/likes/toggle',
    {
      preHandler: guard,
      schema: {
        params: {
          type: 'object',
          required: ['postId'],
          properties: {
            postId: { type: 'string', minLength: 1, maxLength: 128 },
          },
        },
        body: {
          type: 'object',
          additionalProperties: false,
          properties: {
            userId: { type: 'string', minLength: 1, maxLength: 128 },
          },
        },
      },
    },
    async (request) => {
      const userId = request.user?.sub ?? request.body?.userId ?? 'anonymous';
      const result = await likeService.toggle(request.params.postId, userId);
      return { success: true, data: result };
    }
  );

  app.get<{ Params: { postId: string }; Querystring: { userId?: string } }>(
    '/v1/posts/:postId/likes',
    {
      preHandler: guard,
      schema: {
        params: {
          type: 'object',
          required: ['postId'],
          properties: {
            postId: { type: 'string', minLength: 1, maxLength: 128 },
          },
        },
        querystring: {
          type: 'object',
          properties: {
            userId: { type: 'string', minLength: 1, maxLength: 128 },
          },
        },
      },
    },
    async (request) => {
      const userId = request.user?.sub ?? request.query.userId;
      const result = await likeService.getSummary(request.params.postId, userId);
      return { success: true, data: result };
    }
  );

  app.get<{ Params: { postId: string }; Querystring: { userId?: string } }>(
    '/v1/posts/:postId/stats',
    {
      preHandler: guard,
      schema: {
        params: {
          type: 'object',
          required: ['postId'],
          properties: {
            postId: { type: 'string', minLength: 1, maxLength: 128 },
          },
        },
        querystring: {
          type: 'object',
          properties: {
            userId: { type: 'string', minLength: 1, maxLength: 128 },
          },
        },
      },
    },
    async (request) => {
      const userId = request.user?.sub ?? request.query.userId;
      const stats = await likeService.getPostStats(request.params.postId, userId);
      return { success: true, data: stats };
    }
  );

  app.post<{ Body: BatchStatsInput }>(
    '/v1/posts/stats/batch',
    {
      preHandler: guard,
      schema: {
        body: {
          type: 'object',
          required: ['postIds'],
          additionalProperties: false,
          properties: {
            postIds: {
              type: 'array',
              maxItems: 100,
              items: { type: 'string', minLength: 1, maxLength: 128 },
            },
            userId: { type: 'string', minLength: 1, maxLength: 128 },
          },
        },
      },
    },
    async (request) => {
      const userId = request.user?.sub ?? request.body.userId;
      const stats = await likeService.getBatchStats(request.body.postIds, userId);
      return { success: true, data: stats };
    }
  );
}
