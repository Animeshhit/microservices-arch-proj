import type { FastifyInstance } from 'fastify';
import type { PostImageService } from './service.js';
import type {
  CompletePostImageUploadInput,
  DeleteImageQuery,
  ListImagesQuery,
  ListPostImagesQuery,
  PresignPostImageInput,
  UploadPostImageInput,
} from './types.js';

export function registerPostImageRoutes(
  app: FastifyInstance,
  postImageService: PostImageService
): void {
  // All routes are intentionally open (no JWT) for now.

  app.post<{ Params: { postId: string }; Body: PresignPostImageInput }>(
    '/v1/posts/:postId/images/presign',
    {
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
          required: ['originalName', 'mimeType'],
          additionalProperties: false,
          properties: {
            userId: { type: 'string', minLength: 1, maxLength: 128 },
            originalName: { type: 'string', minLength: 1, maxLength: 255 },
            mimeType: { type: 'string', minLength: 3, maxLength: 100 },
            sizeBytes: { type: 'integer', minimum: 1 },
            expiresIn: { type: 'integer', minimum: 60, maximum: 3600 },
          },
        },
      },
    },
    async (request) => {
      const result = await postImageService.presignUpload(
        request.params.postId,
        request.body
      );
      return { success: true, data: result };
    }
  );

  app.post<{ Params: { postId: string }; Body: CompletePostImageUploadInput }>(
    '/v1/posts/:postId/images/complete',
    {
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
          required: ['storageKey', 'originalName', 'mimeType', 'sizeBytes'],
          additionalProperties: false,
          properties: {
            userId: { type: 'string', minLength: 1, maxLength: 128 },
            storageKey: { type: 'string', minLength: 1, maxLength: 500 },
            originalName: { type: 'string', minLength: 1, maxLength: 255 },
            mimeType: { type: 'string', minLength: 3, maxLength: 100 },
            sizeBytes: { type: 'integer', minimum: 1 },
            caption: { type: ['string', 'null'], maxLength: 500 },
            sortOrder: { type: 'integer', minimum: 0 },
          },
        },
      },
    },
    async (request, reply) => {
      const image = await postImageService.completeUpload(
        request.params.postId,
        request.body
      );
      return reply.status(201).send({ success: true, data: image });
    }
  );

  app.post<{ Params: { postId: string }; Body: UploadPostImageInput }>(
    '/v1/posts/:postId/images',
    {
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
            userId: { type: 'string', minLength: 1, maxLength: 128 },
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
      const image = await postImageService.upload(request.params.postId, request.body);
      return reply.status(201).send({ success: true, data: image });
    }
  );

  app.get<{ Params: { postId: string }; Querystring: ListPostImagesQuery }>(
    '/v1/posts/:postId/images',
    {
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
          },
        },
      },
    },
    async (request) => {
      const items = await postImageService.listByPost(request.params.postId, request.query);
      return { success: true, data: items };
    }
  );

  app.get<{ Querystring: ListImagesQuery }>(
    '/v1/images',
    {
      schema: {
        querystring: {
          type: 'object',
          properties: {
            userId: { type: 'string', minLength: 1, maxLength: 128 },
            includeDeleted: { type: 'boolean' },
            page: { type: 'integer', minimum: 1 },
            limit: { type: 'integer', minimum: 1, maximum: 100 },
          },
        },
      },
    },
    async (request) => {
      const result = await postImageService.list(request.query);
      return { success: true, data: result };
    }
  );

  app.get<{ Params: { id: string }; Querystring: ListPostImagesQuery }>(
    '/v1/images/:id',
    {
      schema: {
        params: {
          type: 'object',
          required: ['id'],
          properties: {
            id: { type: 'string', format: 'uuid' },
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
      const image = await postImageService.getById(
        request.params.id,
        request.query.includeDeleted
      );
      return { success: true, data: image };
    }
  );

  app.delete<{ Params: { id: string }; Querystring: DeleteImageQuery }>(
    '/v1/images/:id',
    {
      schema: {
        params: {
          type: 'object',
          required: ['id'],
          properties: {
            id: { type: 'string', format: 'uuid' },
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
      const removed = await postImageService.softDelete(
        request.params.id,
        request.query.deletedBy
      );
      return { success: true, data: removed };
    }
  );

  app.post<{ Params: { id: string } }>(
    '/v1/images/:id/restore',
    {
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
      const restored = await postImageService.restore(request.params.id);
      return { success: true, data: restored };
    }
  );
}
