# `@app/core`

Shared infrastructure library for **backend microservices only** (do not import in frontend/browser apps).

Uses **npm workspaces** so any service under `backend/*` can import `@app/core/*` with full TypeScript types across Windows, OneDrive, Linux, CI, and Docker.

## Modules

- `@app/core/config` — `loadBaseServiceConfig`, `getEnv`, `requireEnv`, `getEnvNumber`, `getEnvBoolean`
- `@app/core/config-manager` — `createGlobalConfigManager`, `createConfigManager`, `resolveConfigManagerUrl`, `DEFAULT_GLOBAL_CONFIG_GROUP` (`"global config"`)
- `@app/core/db` — `createPostgresPoolFromGlobalConfig`, `createPostgresPoolFromConfigManager`, `createPostgresPool` (Neon Postgres over `pg.Pool` with SSL defaults, `query`, `withTransaction`, `ping`, `close`)
- `@app/core/errors` — `AppError`, `BadRequestError`, `UnauthorizedError`, `ForbiddenError`, `NotFoundError`, `ConflictError`, `registerErrorHandler`
- `@app/core/http` — `createServiceApp` (`/health`, optional `/ready`, error handler), `startServiceServer` (graceful shutdown)
- `@app/core/logger` — `createLoggerOptions`
- `@app/core/middleware` — `createAuthMiddlewareFromGlobalConfig`, `createAuthMiddleware`, `verifyJwtToken`, `extractBearerToken`, `requireRoles` (Fastify `preHandler` hooks supporting automatic `JWT_SECRET` loading from `"global config"`, local HS256 JWT verification, remote `auth-service` `/v1/auth/verify`, optional auth, and RBAC)
- `@app/core/upload` — `StorageProvider` interface, `validateUpload`, `LocalStorageProvider`
- `@app/core/types` — `ApiResponse`, `ApiErrorResponse`, `PaginatedResult`, `ServiceHealth`

## Two-Tier Config Model

1. **Global config (`"global config"` group):** fetched directly by `@app/core` (no service name needed). Holds shared infrastructure config such as `DATABASE_URL` (Neon Postgres) and `JWT_SECRET` (shared JWT verification secret). Override the group name via `GLOBAL_CONFIG_GROUP` if needed.
2. **Service-level config (e.g. `"order-service"` group):** each service passes its own name to `createConfigManager({ group: serviceName })` to load keys specific to that service (`PORT`, `HOST`, `LOG_LEVEL`, feature flags, etc.).

## Config Manager URL Resolution

1. Explicit `options.baseUrl`
2. `CONFIG_MANAGER_URL`
3. When `NODE_ENV=production`: `CONFIG_MANAGER_PROD_URL` or `ADMIN_SERVICE_URL` (throws if unset)
4. Otherwise (dev/test): `CONFIG_MANAGER_DEV_URL`, `ADMIN_SERVICE_URL`, or `http://127.0.0.1:3002`

## Usage in a Backend Service

```ts
import { createConfigManager } from '@app/core/config-manager';
import { createPostgresPoolFromGlobalConfig } from '@app/core/db';

// Loads shared DATABASE_URL directly from the "global config" group
const db = await createPostgresPoolFromGlobalConfig();

// Loads service-specific keys from the "order-service" group
const serviceConfig = createConfigManager({ group: 'order-service' });
await serviceConfig.load();
const port = serviceConfig.getNumber('PORT', 3001);
```
