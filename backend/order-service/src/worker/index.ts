import { AppError } from '@app/core/errors';
import { createPrismaPgAdapter, resolveDatabaseUrl } from '@app/core/prisma';
import type { ApiErrorResponse, ServiceHealth } from '@app/core/types';
import { Hono, type Context } from 'hono';
import { HTTPException } from 'hono/http-exception';
import { PrismaClient } from '../generated/worker/client.js';
import { ensureProductSchema, ProductService, type ProductPrisma } from '../modules/products/index.js';
import { productRoutes, type RouteEnv } from './routes.js';
import { getRuntime, type Env, type Runtime } from './runtime.js';

export type { Env } from './runtime.js';

type AppContext = Context<RouteEnv & { Bindings: Env }>;

// Workers freezes Date.now() during global scope, so capture the start on the first request.
let startedAt: number | undefined;
let schemaReady = false;

const app = new Hono<RouteEnv & { Bindings: Env }>();

app.use('*', async (_c, next) => {
  startedAt ??= Date.now();
  await next();
});

/**
 * pg sockets cannot be shared between requests on Workers, so each request gets its own
 * single-connection Prisma client (URL from the config manager via @app/core) and disconnects afterwards.
 */
async function openDb(runtime: Runtime): Promise<PrismaClient> {
  return new PrismaClient({
    adapter: createPrismaPgAdapter({
      connectionString: await resolveDatabaseUrl(runtime.globalConfig),
      max: 1,
      applicationName: runtime.serviceName,
    }),
  });
}

function closeLater(c: AppContext, prisma: PrismaClient): void {
  c.executionCtx.waitUntil(prisma.$disconnect().catch(() => undefined));
}

const serviceNameOf = (c: AppContext): string => c.env.SERVICE_NAME?.trim() || 'order-service';

// Same paths as the Fastify service (auth-service and the admin panel probe the `/v1` ones).
const health = (c: AppContext) => {
  const body: ServiceHealth = {
    status: 'ok',
    service: serviceNameOf(c),
    uptime: (Date.now() - (startedAt ?? Date.now())) / 1000,
    timestamp: new Date().toISOString(),
  };
  return c.json(body);
};
app.get('/health', health);
app.get('/v1/health', health);

const ready = async (c: AppContext) => {
  let db: PrismaClient | undefined;
  try {
    db = await openDb(await getRuntime(c.env));
    await db.$queryRaw`SELECT 1`;
    return c.json({ status: 'ok', service: serviceNameOf(c), database: 'connected' });
  } catch (err) {
    console.error('Readiness check failed', err);
    return c.json(
      { status: 'degraded', service: serviceNameOf(c), database: 'disconnected' },
      503
    );
  } finally {
    if (db) closeLater(c, db);
  }
};
app.get('/ready', ready);
app.get('/v1/ready', ready);

app.route(
  '/v1/products',
  productRoutes({
    bootstrap: async (c, next) => {
      c.set('runtime', await getRuntime(c.env as Env));
      await next();
    },
    prepare: async (c, next) => {
      const runtime = c.var.runtime;
      const db = await openDb(runtime);
      try {
        // Idempotent DDL, once per isolate.
        if (!schemaReady) {
          await ensureProductSchema(db);
          schemaReady = true;
        }
        c.set('products', new ProductService({
          prisma: db as unknown as ProductPrisma,
          storage: runtime.storage,
        }));
        await next();
      } finally {
        closeLater(c as unknown as AppContext, db);
      }
    },
  })
);

const errorBody = (code: string, message: string, details?: unknown): ApiErrorResponse => ({
  success: false,
  error: { code, message, ...(details !== undefined ? { details } : {}) },
});

app.onError((err, c) => {
  if (err instanceof AppError) {
    return c.json(errorBody(err.code, err.message, err.details), err.statusCode as 400);
  }
  if (err instanceof HTTPException) {
    return c.json(errorBody('REQUEST_ERROR', err.message), err.status as 400);
  }
  console.error('Unhandled server error', err);
  return c.json(errorBody('INTERNAL_ERROR', 'Internal server error'), 500);
});

app.notFound((c) => c.json(errorBody('NOT_FOUND', 'Route not found'), 404));

export default app;
