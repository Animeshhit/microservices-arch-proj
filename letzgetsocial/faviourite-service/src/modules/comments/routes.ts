import type { FastifyInstance } from 'fastify';
import type { AuthMiddleware } from '@app/core/middleware';
import type { CommentService } from './service.js';
import type {
  CreateCommentInput,
  DeleteCommentQuery,
  ListCommentsQuery,
  UpdateCommentInput,
} from './types.js';

export function registerCommentRoutes(
  app: FastifyInstance,
  commentService: CommentService,
  auth: AuthMiddleware
): void {
  // Uses optionalAuth so it works both with a JWT and directly with open post-image-service calls
  const guard = [auth.optionalAuth];

  app.post<{ Params: { postId: string }; Body: CreateCommentInput }>(
    '/v1/posts/:postId/comments',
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
          required: ['body'],
          additionalProperties: false,
          properties: {
            body: { type: 'string', minLength: 1, maxLength: 2000 },
            userId: { type: 'string', minLength: 1, maxLength: 128 },
            authorName: { type: 'string', minLength: 1, maxLength: 120 },
            parentId: { type: ['string', 'null'], format: 'uuid' },
          },
        },
      },
    },
    async (request, reply) => {
      const comment = await commentService.create(request.params.postId, request.body, {
        userId: request.user?.sub,
        authorName: request.user?.name,
      });
      return reply.status(201).send({ success: true, data: comment });
    }
  );

  app.get<{ Params: { postId: string }; Querystring: ListCommentsQuery }>(
    '/v1/posts/:postId/comments',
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
            includeDeleted: { type: 'boolean' },
            page: { type: 'integer', minimum: 1 },
            limit: { type: 'integer', minimum: 1, maximum: 100 },
          },
        },
      },
    },
    async (request) => {
      const result = await commentService.listByPost(request.params.postId, request.query);
      return { success: true, data: result };
    }
  );

  app.get<{ Params: { commentId: string }; Querystring: { includeDeleted?: boolean } }>(
    '/v1/comments/:commentId',
    {
      preHandler: guard,
      schema: {
        params: {
          type: 'object',
          required: ['commentId'],
          properties: {
            commentId: { type: 'string', format: 'uuid' },
          },
        },
        querystring: {
          type: 'object',
          properties: {
            includeDeleted: { type: 'boolean' },
          },
        },
      },
    },
    async (request) => {
      const comment = await commentService.getById(
        request.params.commentId,
        request.query.includeDeleted
      );
      return { success: true, data: comment };
    }
  );

  app.patch<{ Params: { commentId: string }; Body: UpdateCommentInput }>(
    '/v1/comments/:commentId',
    {
      preHandler: guard,
      schema: {
        params: {
          type: 'object',
          required: ['commentId'],
          properties: {
            commentId: { type: 'string', format: 'uuid' },
          },
        },
        body: {
          type: 'object',
          required: ['body'],
          additionalProperties: false,
          properties: {
            body: { type: 'string', minLength: 1, maxLength: 2000 },
          },
        },
      },
    },
    async (request) => {
      const updated = await commentService.update(request.params.commentId, request.body);
      return { success: true, data: updated };
    }
  );

  app.delete<{ Params: { commentId: string }; Querystring: DeleteCommentQuery }>(
    '/v1/comments/:commentId',
    {
      preHandler: guard,
      schema: {
        params: {
          type: 'object',
          required: ['commentId'],
          properties: {
            commentId: { type: 'string', format: 'uuid' },
          },
        },
        querystring: {
          type: 'object',
          properties: {
            deletedBy: { type: 'string', minLength: 1, maxLength: 128 },
          },
        },
      },
    },
    async (request) => {
      const deleted = await commentService.softDelete(
        request.params.commentId,
        request.user?.sub ?? request.query.deletedBy
      );
      return { success: true, data: deleted };
    }
  );

  app.post<{ Params: { commentId: string } }>(
    '/v1/comments/:commentId/restore',
    {
      preHandler: guard,
      schema: {
        params: {
          type: 'object',
          required: ['commentId'],
          properties: {
            commentId: { type: 'string', format: 'uuid' },
          },
        },
      },
    },
    async (request) => {
      const restored = await commentService.restore(request.params.commentId);
      return { success: true, data: restored };
    }
  );
}
