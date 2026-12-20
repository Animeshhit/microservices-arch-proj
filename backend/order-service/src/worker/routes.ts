import { AppError, BadRequestError, ForbiddenError, UnauthorizedError } from '@app/core/errors';
import { verifyJwtToken, type AuthUserClaims } from '@app/core/middleware';
import { Hono, type Context, type MiddlewareHandler } from 'hono';
import { z } from 'zod';
import {
  ALLOWED_IMAGE_TYPES,
  MAX_IMAGE_BYTES,
  MAX_IMAGES_PER_PRODUCT,
  type ProductService,
} from '../modules/products/index.js';
import type { Runtime } from './runtime.js';

export type AuthUser = AuthUserClaims;

export interface RouteEnv {
  Variables: { runtime: Runtime; user: AuthUser; products: ProductService };
}

// ---------------- Validation (mirrors the Fastify JSON schemas) ----------------

const status = z.enum(['draft', 'active', 'archived']);

const productFields = {
  name: z.string().min(1).max(200),
  sku: z.string().max(100).nullable(),
  description: z.string().max(5000).nullable(),
  price: z.number().min(0).max(1_000_000_000),
  currency: z.string().regex(/^[A-Za-z]{3}$/),
  stock: z.number().int().min(0).max(1_000_000_000),
  status,
  // Schema-less, capped so one product cannot bloat the table.
  attributes: z
    .record(z.string(), z.unknown())
    .refine((value) => Object.keys(value).length <= 50, 'attributes: at most 50 properties'),
};

const createSchema = z.object(productFields).partial().required({ name: true });
const updateSchema = z.object(productFields).partial();
const idParam = z.uuid();

const listQuerySchema = z.object({
  search: z.string().max(200).optional(),
  status: status.optional(),
  deleted: z.enum(['exclude', 'include', 'only']).optional(),
  page: z.coerce.number().int().min(1).optional(),
  limit: z.coerce.number().int().min(1).max(100).optional(),
  sort: z.enum(['createdAt', 'updatedAt', 'name', 'price', 'stock']).optional(),
  order: z.enum(['asc', 'desc']).optional(),
});

function parse<T extends z.ZodType>(schema: T, data: unknown): z.infer<T> {
  const result = schema.safeParse(data);
  if (!result.success) {
    const first = result.error.issues[0];
    const where = first?.path.length ? `${first.path.join('.')}: ` : '';
    throw new AppError(`${where}${first?.message ?? 'Invalid request'}`, 400, 'VALIDATION_ERROR', result.error.issues);
  }
  return result.data;
}

async function readJson(c: Context): Promise<unknown> {
  try {
    return await c.req.json();
  } catch {
    throw new BadRequestError('Request body must be valid JSON');
  }
}

// ---------------- Auth (core's verifyJwtToken) ----------------

/** Authenticates the bearer token, then (optionally) enforces one of `roles`. */
function auth(...roles: string[]): MiddlewareHandler<RouteEnv> {
  return async (c, next) => {
    const header = c.req.header('authorization');
    if (!header) throw new UnauthorizedError('Missing Authorization header');
    const [scheme, token] = header.split(' ');
    if (scheme?.toLowerCase() !== 'bearer' || !token?.trim()) {
      throw new UnauthorizedError('Authorization header must use Bearer <token> format');
    }

    // HS256 verification with the shared JWT_SECRET from the config manager (core's verifier).
    const user = verifyJwtToken(token.trim(), c.var.runtime.jwtSecret);
    if (roles.length > 0 && !roles.includes(user.role)) {
      throw new ForbiddenError('Insufficient permissions');
    }
    c.set('user', user);
    await next();
  };
}

const assertAdmin = (role: string): void => {
  if (role !== 'admin') throw new ForbiddenError('Only admins can access deleted products');
};

// ---------------- Routes ----------------

export interface ProductRouteHooks {
  /** Loads config via @app/core and exposes `runtime` (needed to verify the token). */
  bootstrap: MiddlewareHandler<RouteEnv>;
  /** Runs only after authentication succeeds: opens the DB and exposes `products`. */
  prepare: MiddlewareHandler<RouteEnv>;
}

export function productRoutes({ bootstrap, prepare }: ProductRouteHooks): Hono<RouteEnv> {
  const app = new Hono<RouteEnv>();
  // bootstrap -> authenticate -> prepare, so unauthenticated traffic never touches the database.
  const guard = (...roles: string[]): MiddlewareHandler<RouteEnv> => {
    const authenticate = auth(...roles);
    return async (c, next) => {
      await bootstrap(c, async () => {
        await authenticate(c, async () => {
          await prepare(c, next);
        });
      });
    };
  };

  // Reads: any authenticated principal. Writes: admin or user (not service accounts).
  const read = guard();
  const write = guard('admin', 'user');
  const adminOnly = guard('admin');

  app.post('/', write, async (c) => {
    const body = parse(createSchema, await readJson(c));
    const product = await c.var.products.create(body, c.var.user.sub);
    return c.json({ success: true, data: product }, 201);
  });

  app.get('/', read, async (c) => {
    const query = parse(listQuerySchema, c.req.query());
    if (query.deleted && query.deleted !== 'exclude') assertAdmin(c.var.user.role);
    return c.json({ success: true, data: await c.var.products.list(query) });
  });

  app.get('/:id', read, async (c) => {
    const id = parse(idParam, c.req.param('id'));
    const { includeDeleted: raw } = parse(
      z.object({ includeDeleted: z.enum(['true', 'false']).optional() }),
      c.req.query()
    );
    const includeDeleted = raw === 'true';
    if (includeDeleted) assertAdmin(c.var.user.role);
    return c.json({ success: true, data: await c.var.products.get(id, { includeDeleted }) });
  });

  app.patch('/:id', write, async (c) => {
    const id = parse(idParam, c.req.param('id'));
    const body = parse(updateSchema, await readJson(c));
    return c.json({ success: true, data: await c.var.products.update(id, body) });
  });

  // Soft delete
  app.delete('/:id', write, async (c) => {
    const id = parse(idParam, c.req.param('id'));
    return c.json({ success: true, data: await c.var.products.softDelete(id) });
  });

  app.post('/:id/restore', adminOnly, async (c) => {
    const id = parse(idParam, c.req.param('id'));
    return c.json({ success: true, data: await c.var.products.restore(id) });
  });

  // multipart/form-data, one or many file parts (any field name)
  app.post('/:id/images', write, async (c) => {
    const id = parse(idParam, c.req.param('id'));
    if (!c.req.header('content-type')?.toLowerCase().includes('multipart/form-data')) {
      throw new BadRequestError('Content-Type must be multipart/form-data');
    }

    const form = await c.req.formData().catch(() => {
      throw new BadRequestError('Malformed multipart body');
    });
    const parts = [...form.values()].filter((value): value is File => typeof value !== 'string');

    if (parts.length > MAX_IMAGES_PER_PRODUCT) {
      throw new BadRequestError(`At most ${MAX_IMAGES_PER_PRODUCT} files per request`);
    }
    const files = [];
    for (const part of parts) {
      if (!ALLOWED_IMAGE_TYPES.includes(part.type)) {
        throw new BadRequestError(`Unsupported image type: ${part.type}`, {
          allowedMimeTypes: ALLOWED_IMAGE_TYPES,
        });
      }
      if (part.size > MAX_IMAGE_BYTES) {
        throw new AppError(
          `File exceeds maximum allowed size of ${MAX_IMAGE_BYTES} bytes`,
          413,
          'PAYLOAD_TOO_LARGE'
        );
      }
      files.push({
        buffer: Buffer.from(await part.arrayBuffer()),
        originalName: part.name || 'image',
        mimeType: part.type,
      });
    }

    const product = await c.var.products.addImages(id, files);
    return c.json({ success: true, data: product }, 201);
  });

  app.delete('/:id/images/:imageId', write, async (c) => {
    const id = parse(idParam, c.req.param('id'));
    const imageId = parse(idParam, c.req.param('imageId'));
    return c.json({ success: true, data: await c.var.products.removeImage(id, imageId) });
  });

  return app;
}
