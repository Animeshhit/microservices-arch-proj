import type { FastifyInstance } from 'fastify';
import type { PostService } from './service.js';
import type {
  CreatePostInput,
  DeletePostQuery,
  GetPostQuery,
  ListPostsQuery,
  UpdatePostInput,
} from './types.js';

export function registerPostRoutes(
  app: FastifyInstance,
  postService: PostService
): void {
  // All routes are intentionally open (no JWT) for now.

  app.post<{ Body: CreatePostInput }>(
    '/v1/posts',
    {
      schema: {
        body: {
          type: 'object',
          required: ['title', 'content'],
          additionalProperties: false,
          properties: {
            userId: { type: 'string', minLength: 1, maxLength: 128 },
            title: { type: 'string', minLength: 1, maxLength: 200 },
            content: { type: 'string', minLength: 1, maxLength: 10000 },
            visibility: { type: 'string', enum: ['public', 'followers', 'private'] },
          },
        },
      },
    },
    async (request, reply) => {
      const post = await postService.create(request.body);
      return reply.status(201).send({ success: true, data: post });
    }
  );

  app.get<{ Querystring: ListPostsQuery }>(
    '/v1/posts',
    {
      schema: {
        querystring: {
          type: 'object',
          properties: {
            userId: { type: 'string', minLength: 1, maxLength: 128 },
            visibility: { type: 'string', enum: ['public', 'followers', 'private'] },
            includeDeleted: { type: 'boolean' },
            page: { type: 'integer', minimum: 1 },
            limit: { type: 'integer', minimum: 1, maximum: 100 },
          },
        },
      },
    },
    async (request) => {
      const result = await postService.list(request.query);
      return { success: true, data: result };
    }
  );

  app.get<{ Params: { postId: string }; Querystring: GetPostQuery }>(
    '/v1/posts/:postId',
    {
      schema: {
        params: {
          type: 'object',
          required: ['postId'],
          properties: {
            postId: { type: 'string', format: 'uuid' },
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
      const post = await postService.getById(
        request.params.postId,
        request.query.includeDeleted
      );
      return { success: true, data: post };
    }
  );

  app.patch<{ Params: { postId: string }; Body: UpdatePostInput }>(
    '/v1/posts/:postId',
    {
      schema: {
        params: {
          type: 'object',
          required: ['postId'],
          properties: {
            postId: { type: 'string', format: 'uuid' },
          },
        },
        body: {
          type: 'object',
          additionalProperties: false,
          properties: {
            title: { type: 'string', minLength: 1, maxLength: 200 },
            content: { type: 'string', minLength: 1, maxLength: 10000 },
            visibility: { type: 'string', enum: ['public', 'followers', 'private'] },
          },
        },
      },
    },
    async (request) => {
      const post = await postService.update(request.params.postId, request.body);
      return { success: true, data: post };
    }
  );

  app.delete<{ Params: { postId: string }; Querystring: DeletePostQuery }>(
    '/v1/posts/:postId',
    {
      schema: {
        params: {
          type: 'object',
          required: ['postId'],
          properties: {
            postId: { type: 'string', format: 'uuid' },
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
      const deleted = await postService.softDelete(
        request.params.postId,
        request.query.deletedBy
      );
      return { success: true, data: deleted };
    }
  );

  app.post<{ Params: { postId: string } }>(
    '/v1/posts/:postId/restore',
    {
      schema: {
        params: {
          type: 'object',
          required: ['postId'],
          properties: {
            postId: { type: 'string', format: 'uuid' },
          },
        },
      },
    },
    async (request) => {
      const restored = await postService.restore(request.params.postId);
      return { success: true, data: restored };
    }
  );
}
