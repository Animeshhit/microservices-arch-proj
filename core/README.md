# `@app/core`

Shared infrastructure library for **backend microservices only** (do not import in frontend/browser apps).

Uses **npm workspaces** so any service under `backend/*` can import `@app/core/*` with full TypeScript types across Windows, OneDrive, Linux, CI, and Docker.

## Modules

- `@app/core/config` — `loadBaseServiceConfig`, `getEnv`, `requireEnv`, `getEnvNumber`, `getEnvBoolean`
- `@app/core/config-manager` — `createGlobalConfigManager`, `createConfigManager`, `resolveConfigManagerUrl`, `DEFAULT_GLOBAL_CONFIG_GROUP` (`"global config"`)
- `@app/core/db` — `createPostgresPoolFromGlobalConfig`, `createPostgresPoolFromConfigManager`, `createPostgresPool` (Neon Postgres over `pg.Pool` with SSL defaults, `query`, `withTransaction`, `ping`, `close`)
- `@app/core/errors` — `AppError`, `BadRequestError`, `UnauthorizedError`, `ForbiddenError`, `NotFoundError`, `ConflictError`, `registerErrorHandler`
- `@app/core/http` — `createServiceApp` (`/health` + `/v1/health`, optional `/ready` + `/v1/ready` returning `database: connected|disconnected`, error handler), `startServiceServer` (graceful shutdown)
- `@app/core/logger` — `createLoggerOptions`
- `@app/core/middleware` — `createAuthMiddlewareFromGlobalConfig`, `createAuthMiddleware`, `verifyJwtToken`, `extractBearerToken`, `requireRoles` (Fastify `preHandler` hooks supporting automatic `JWT_SECRET` loading from `"global config"`, local HS256 JWT verification, remote `auth-service` `/v1/auth/verify`, optional auth, and RBAC)
- `@app/core/upload` — `StorageProvider` interface, `validateUpload`, `LocalStorageProvider`
- `@app/core/storage` — `createNeonStorage`, `createNeonStorageFromGlobalConfig`, `NeonStorageProvider` (Neon Object Storage / S3-compatible, implements `StorageProvider`; private buckets with presigned read URLs, so persist only the object `key`)
- `@app/core/types` — `ApiResponse`, `ApiErrorResponse`, `PaginatedResult`, `ServiceHealth`

## Two-Tier Config Model

1. **Global config (`"global config"` group):** fetched directly by `@app/core` (no service name needed). Holds shared infrastructure config such as `DATABASE_URL` (Neon Postgres) and `JWT_SECRET` (shared JWT verification secret). Override the group name via `GLOBAL_CONFIG_GROUP` if needed.
2. **Service-level config (e.g. `"order-service"` group):** each service passes its own name to `createConfigManager({ group: serviceName })` to load keys specific to that service (`PORT`, `HOST`, `LOG_LEVEL`, feature flags, etc.).

## Config Manager URL Resolution

1. Explicit `options.baseUrl`
2. `CONFIG_MANAGER_URL`
3. When `NODE_ENV=production`: `CONFIG_MANAGER_PROD_URL` or `ADMIN_SERVICE_URL` (throws if unset)
4. Otherwise (dev/test): `CONFIG_MANAGER_DEV_URL`, `ADMIN_SERVICE_URL`, or `http://127.0.0.1:3002`

## Service-Account Login Flow

Every backend microservice (except `auth-service`, which bootstraps from its own `.env` to avoid a circular dependency) logs in to `auth-service` (`POST /v1/auth/login`) using `SERVICE_EMAIL` and `SERVICE_PASSWORD` (or `CONFIG_MANAGER_EMAIL` / `CONFIG_MANAGER_PASSWORD`), receives a JWT, and sends `Authorization: Bearer <jwt>` to `admin-service`. On a `401` (expired token), `@app/core/config-manager` re-logs in once automatically and retries.

Because `admin-service` restricts writes to `admin@admin.com`, regular service users automatically get **read-only** config access (`200` on `GET`, `403` on writes).

## Usage in a Backend Service

```ts
import { createConfigManager, createGlobalConfigManager } from '@app/core/config-manager';
import { createPostgresPoolFromGlobalConfig } from '@app/core/db';

// Logs in once using SERVICE_EMAIL / SERVICE_PASSWORD and fetches "global config"
const globalConfig = createGlobalConfigManager();
await globalConfig.load();

// Loads shared DATABASE_URL directly from "global config"
const db = await createPostgresPoolFromGlobalConfig({ configManager: globalConfig });

// Reuses the same JWT to load service-specific keys from "order-service"
const serviceConfig = createConfigManager({
  group: 'order-service',
  token: globalConfig.getToken() ?? undefined,
});
await serviceConfig.load();
const port = serviceConfig.getNumber('PORT', 3001);
```

## Object Storage (Neon)

Bucket is declared in the root `neon.ts` (`uploads`, private) and created with `neon deploy`, which also writes
`AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`, `AWS_ENDPOINT_URL_S3`, `AWS_REGION` to `.env.local`.
Add those four keys to the `"global config"` group in the config manager (admin-service) so every service shares them.
Optionally set `STORAGE_BUCKET` in the global group or a service's own group (the service decides the default).
Services never read these from `.env`; only auth-service and admin-service use `.env` (env fallback is opt-in via
`fallbackToEnv: true`).

```ts
import { createNeonStorageFromGlobalConfig } from '@app/core/storage';

const storage = await createNeonStorageFromGlobalConfig({
  configManager: globalConfig,                 // reuse the already-loaded global config
  bucket: 'uploads',
  maxSizeBytes: 5 * 1024 * 1024,
  allowedMimeTypes: ['image/png', 'image/jpeg'],
});

const saved = await storage.save({ buffer, originalName: 'a.png', mimeType: 'image/png', folder: 'products/123' });
// saved.key  -> store this in your DB
const url = await storage.url(saved.key);      // presigned GET, 1h by default
await storage.delete(saved.key);
```

See `backend/order-service/src/modules/products` for a full example (soft-deleted products with images).
