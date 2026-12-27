import type { FastifyInstance } from 'fastify';
import type { AuthMiddleware } from '@app/core/middleware';
import type { PostImageService } from './service.js';
import type { ListImagesQuery, UploadPostImageInput } from './types.js';

export function registerPostImageRoutes(
  app: FastifyInstance,
  postImageService: PostImageService,
  auth: AuthMiddleware
): void {
  const guard = [auth.authenticate];

  app.post<{ Params: { postId: string }; Body: UploadPostImageInput }>(
    '/v1/posts/:postId/images',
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
          required: ['originalName', 'mimeType', 'dataBase64'],
          additionalProperties: false,
          properties: {
            originalName: { type: 'string', minLength: 1, maxLength: 255 },
            mimeType: { type: 'string', minLength: 3, maxLength: 100 },
            dataBase64: { type: 'string', minLength: 1 },
            caption: { type: ['string', 'null'], maxLength: 500 },
            sortOrder: { type: 'integer', minimum: 0 },
          },
        },
      },
    },
    async (request, reply) => {
      const image = await postImageService.upload(
        request.user!.sub,
        request.params.postId,
        request.body
      );
      return reply.status(201).send({ success: true, data: image });
    }
  );

  app.get<{ Params: { postId: string } }>(
    '/v1/posts/:postId/images',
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
      },
    },
    async (request) => {
      const items = await postImageService.listByPost(request.params.postId);
      return { success: true, data: items };
    }
  );

  app.get<{ Querystring: ListImagesQuery }>(
    '/v1/images',
    {
      preHandler: guard,
      schema: {
        querystring: {
          type: 'object',
          properties: {
            page: { type: 'integer', minimum: 1 },
            limit: { type: 'integer', minimum: 1, maximum: 100 },
          },
        },
      },
    },
    async (request) => {
      const result = await postImageService.listByUser(request.user!.sub, request.query);
      return { success: true, data: result };
    }
  );

  app.get<{ Params: { id: string } }>(
    '/v1/images/:id',
    {
      preHandler: guard,
      schema: {
        params: {
          type: 'object',
          required: ['id'],
          properties: {
            id: { type: 'string', format: 'uuid' },
          },
        },
      },
    },
    async (request) => {
      const image = await postImageService.getById(request.params.id);
      return { success: true, data: image };
    }
  );

  app.delete<{ Params: { id: string } }>(
    '/v1/images/:id',
    {
      preHandler: guard,
      schema: {
        params: {
          type: 'object',
          required: ['id'],
          properties: {
            id: { type: 'string', format: 'uuid' },
          },
        },
      },
    },
    async (request) => {
      const removed = await postImageService.remove(request.user!.sub, request.params.id);
      return { success: true, data: removed };
    }
  );
}
