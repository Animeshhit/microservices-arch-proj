import type { FastifyInstance } from 'fastify';
import type { AuthMiddleware } from '@app/core/middleware';
import type { FavouriteService } from './service.js';
import type {
  AddFavouriteInput,
  CheckFavouriteQuery,
  ListFavouritesQuery,
} from './types.js';

export function registerFavouriteRoutes(
  app: FastifyInstance,
  favouriteService: FavouriteService,
  auth: AuthMiddleware
): void {
  const guard = [auth.authenticate];

  app.get<{ Querystring: ListFavouritesQuery }>(
    '/v1/favourites',
    {
      preHandler: guard,
      schema: {
        querystring: {
          type: 'object',
          properties: {
            itemType: { type: 'string', minLength: 1, maxLength: 64 },
            page: { type: 'integer', minimum: 1 },
            limit: { type: 'integer', minimum: 1, maximum: 100 },
          },
        },
      },
    },
    async (request) => {
      const result = await favouriteService.list(request.user!.sub, request.query);
      return { success: true, data: result };
    }
  );

  app.post<{ Body: AddFavouriteInput }>(
    '/v1/favourites',
    {
      preHandler: guard,
      schema: {
        body: {
          type: 'object',
          required: ['itemType', 'itemId'],
          additionalProperties: false,
          properties: {
            itemType: { type: 'string', minLength: 1, maxLength: 64 },
            itemId: { type: 'string', minLength: 1, maxLength: 255 },
            metadata: { type: 'object', additionalProperties: true },
          },
        },
      },
    },
    async (request, reply) => {
      const favourite = await favouriteService.add(request.user!.sub, request.body);
      return reply.status(201).send({ success: true, data: favourite });
    }
  );

  app.get<{ Querystring: CheckFavouriteQuery }>(
    '/v1/favourites/check',
    {
      preHandler: guard,
      schema: {
        querystring: {
          type: 'object',
          required: ['itemType', 'itemId'],
          properties: {
            itemType: { type: 'string', minLength: 1, maxLength: 64 },
            itemId: { type: 'string', minLength: 1, maxLength: 255 },
          },
        },
      },
    },
    async (request) => {
      const result = await favouriteService.check(request.user!.sub, request.query);
      return { success: true, data: result };
    }
  );

  app.delete<{ Params: { id: string } }>(
    '/v1/favourites/:id',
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
      const removed = await favouriteService.removeById(request.user!.sub, request.params.id);
      return { success: true, data: removed };
    }
  );

  app.delete<{ Querystring: CheckFavouriteQuery }>(
    '/v1/favourites',
    {
      preHandler: guard,
      schema: {
        querystring: {
          type: 'object',
          required: ['itemType', 'itemId'],
          properties: {
            itemType: { type: 'string', minLength: 1, maxLength: 64 },
            itemId: { type: 'string', minLength: 1, maxLength: 255 },
          },
        },
      },
    },
    async (request) => {
      const removed = await favouriteService.removeByItem(request.user!.sub, request.query);
      return { success: true, data: removed };
    }
  );
}
