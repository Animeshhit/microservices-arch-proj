import type { FastifyInstance } from 'fastify';
import { BadRequestError, ForbiddenError } from '@app/core/errors';
import type { AuthMiddleware } from '@app/core/middleware';
import type { UploadInput } from '@app/core/upload';
import { parseWith } from '@app/core/validation';
import {
  ALLOWED_IMAGE_TYPES,
  MAX_IMAGE_BYTES,
  MAX_IMAGES_PER_PRODUCT,
  type ProductService,
} from './service.js';
import {
  createProductSchema,
  getProductQuerySchema,
  listProductsQuerySchema,
  productIdParamsSchema,
  productImageParamsSchema,
  updateProductSchema,
} from './validation.js';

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

  app.post('/v1/products', { preHandler: write }, async (request, reply) => {
    const body = parseWith(createProductSchema, request.body);
    const product = await productService.create(body, request.user?.sub ?? null);
    return reply.status(201).send({ success: true, data: product });
  });

  app.get('/v1/products', { preHandler: read }, async (request) => {
    const query = parseWith(listProductsQuerySchema, request.query);
    if (query.deleted && query.deleted !== 'exclude') {
      assertAdmin(request.user?.role);
    }
    return { success: true, data: await productService.list(query) };
  });

  app.get('/v1/products/:id', { preHandler: read }, async (request) => {
    const { id } = parseWith(productIdParamsSchema, request.params);
    const includeDeleted = parseWith(getProductQuerySchema, request.query).includeDeleted === true;
    if (includeDeleted) assertAdmin(request.user?.role);
    return { success: true, data: await productService.get(id, { includeDeleted }) };
  });

  app.patch('/v1/products/:id', { preHandler: write }, async (request) => {
    const { id } = parseWith(productIdParamsSchema, request.params);
    const body = parseWith(updateProductSchema, request.body);
    return { success: true, data: await productService.update(id, body) };
  });

  // Soft delete
  app.delete('/v1/products/:id', { preHandler: write }, async (request) => {
    const { id } = parseWith(productIdParamsSchema, request.params);
    return { success: true, data: await productService.softDelete(id) };
  });

  app.post('/v1/products/:id/restore', { preHandler: [auth.requireRoles('admin')] }, async (request) => {
    const { id } = parseWith(productIdParamsSchema, request.params);
    return { success: true, data: await productService.restore(id) };
  });

  // multipart/form-data, one or many file parts (any field name)
  app.post('/v1/products/:id/images', { preHandler: write }, async (request, reply) => {
    const { id } = parseWith(productIdParamsSchema, request.params);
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
    const product = await productService.addImages(id, files);
    return reply.status(201).send({ success: true, data: product });
  });

  app.delete('/v1/products/:id/images/:imageId', { preHandler: write }, async (request) => {
    const { id, imageId } = parseWith(productImageParamsSchema, request.params);
    return { success: true, data: await productService.removeImage(id, imageId) };
  });
}
