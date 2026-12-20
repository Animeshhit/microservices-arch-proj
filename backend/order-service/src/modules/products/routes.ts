import type { FastifyInstance } from 'fastify';
import { BadRequestError, ForbiddenError } from '@app/core/errors';
import type { AuthMiddleware } from '@app/core/middleware';
import type { UploadInput } from '@app/core/upload';
import {
  ALLOWED_IMAGE_TYPES,
  MAX_IMAGE_BYTES,
  MAX_IMAGES_PER_PRODUCT,
  type ProductService,
} from './service.js';
import type {
  CreateProductInput,
  ListProductsQuery,
  UpdateProductInput,
} from './types.js';

const idParams = {
  type: 'object',
  required: ['id'],
  properties: { id: { type: 'string', format: 'uuid' } },
} as const;

const productFields = {
  name: { type: 'string', minLength: 1, maxLength: 200 },
  sku: { type: ['string', 'null'], maxLength: 100 },
  description: { type: ['string', 'null'], maxLength: 5000 },
  price: { type: 'number', minimum: 0, maximum: 1_000_000_000 },
  currency: { type: 'string', pattern: '^[A-Za-z]{3}$' },
  stock: { type: 'integer', minimum: 0, maximum: 1_000_000_000 },
  status: { type: 'string', enum: ['draft', 'active', 'archived'] },
  // Schema-less: any JSON object, capped so one product cannot bloat the table.
  attributes: { type: 'object', maxProperties: 50, additionalProperties: true },
} as const;

export function registerProductRoutes(
  app: FastifyInstance,
  productService: ProductService,
  auth: AuthMiddleware
): void {
  // Reads: any authenticated principal. Writes: admin or user (not service accounts).
  const read = [auth.authenticate];
  const write = [auth.requireRoles('admin', 'user')];

  const assertAdmin = (role: string | undefined): void => {
    if (role !== 'admin') throw new ForbiddenError('Only admins can access deleted products');
  };

  app.post<{ Body: CreateProductInput }>(
    '/v1/products',
    {
      preHandler: write,
      schema: {
        body: {
          type: 'object',
          required: ['name'],
          additionalProperties: false,
          properties: productFields,
        },
      },
    },
    async (request, reply) => {
      const product = await productService.create(request.body, request.user?.sub ?? null);
      return reply.status(201).send({ success: true, data: product });
    }
  );

  app.get<{ Querystring: ListProductsQuery }>(
    '/v1/products',
    {
      preHandler: read,
      schema: {
        querystring: {
          type: 'object',
          additionalProperties: false,
          properties: {
            search: { type: 'string', maxLength: 200 },
            status: { type: 'string', enum: ['draft', 'active', 'archived'] },
            deleted: { type: 'string', enum: ['exclude', 'include', 'only'] },
            page: { type: 'integer', minimum: 1 },
            limit: { type: 'integer', minimum: 1, maximum: 100 },
            sort: { type: 'string', enum: ['createdAt', 'updatedAt', 'name', 'price', 'stock'] },
            order: { type: 'string', enum: ['asc', 'desc'] },
          },
        },
      },
    },
    async (request) => {
      if (request.query.deleted && request.query.deleted !== 'exclude') {
        assertAdmin(request.user?.role);
      }
      return { success: true, data: await productService.list(request.query) };
    }
  );

  app.get<{ Params: { id: string }; Querystring: { includeDeleted?: boolean } }>(
    '/v1/products/:id',
    {
      preHandler: read,
      schema: {
        params: idParams,
        querystring: {
          type: 'object',
          properties: { includeDeleted: { type: 'boolean' } },
        },
      },
    },
    async (request) => {
      const includeDeleted = request.query.includeDeleted === true;
      if (includeDeleted) assertAdmin(request.user?.role);
      return {
        success: true,
        data: await productService.get(request.params.id, { includeDeleted }),
      };
    }
  );

  app.patch<{ Params: { id: string }; Body: UpdateProductInput }>(
    '/v1/products/:id',
    {
      preHandler: write,
      schema: {
        params: idParams,
        body: { type: 'object', additionalProperties: false, properties: productFields },
      },
    },
    async (request) => ({
      success: true,
      data: await productService.update(request.params.id, request.body),
    })
  );

  // Soft delete
  app.delete<{ Params: { id: string } }>(
    '/v1/products/:id',
    { preHandler: write, schema: { params: idParams } },
    async (request) => ({
      success: true,
      data: await productService.softDelete(request.params.id),
    })
  );

  app.post<{ Params: { id: string } }>(
    '/v1/products/:id/restore',
    { preHandler: [auth.requireRoles('admin')], schema: { params: idParams } },
    async (request) => ({
      success: true,
      data: await productService.restore(request.params.id),
    })
  );

  // multipart/form-data, one or many file parts (any field name)
  app.post<{ Params: { id: string } }>(
    '/v1/products/:id/images',
    { preHandler: write, schema: { params: idParams } },
    async (request, reply) => {
      if (!request.isMultipart()) {
        throw new BadRequestError('Content-Type must be multipart/form-data');
      }
      const files: UploadInput[] = [];
      for await (const part of request.files({
        limits: { fileSize: MAX_IMAGE_BYTES, files: MAX_IMAGES_PER_PRODUCT },
      })) {
        if (!ALLOWED_IMAGE_TYPES.includes(part.mimetype)) {
          // Drain so the request can finish cleanly, then reject.
          part.file.resume();
          throw new BadRequestError(`Unsupported image type: ${part.mimetype}`, {
            allowedMimeTypes: ALLOWED_IMAGE_TYPES,
          });
        }
        files.push({
          buffer: await part.toBuffer(), // throws 413 if the file exceeds the limit
          originalName: part.filename || 'image',
          mimeType: part.mimetype,
        });
      }
      const product = await productService.addImages(request.params.id, files);
      return reply.status(201).send({ success: true, data: product });
    }
  );

  app.delete<{ Params: { id: string; imageId: string } }>(
    '/v1/products/:id/images/:imageId',
    {
      preHandler: write,
      schema: {
        params: {
          type: 'object',
          required: ['id', 'imageId'],
          properties: {
            id: { type: 'string', format: 'uuid' },
            imageId: { type: 'string', format: 'uuid' },
          },
        },
      },
    },
    async (request) => ({
      success: true,
      data: await productService.removeImage(request.params.id, request.params.imageId),
    })
  );
}
