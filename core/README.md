# `@app/core`

Shared infrastructure library for backend microservices in this monorepo.

Uses **npm workspaces** (instead of manual Windows junctions) so any service under `backend/*` can import `@app/core/*` with full TypeScript types across Windows, OneDrive, Linux, CI, and Docker.

## Modules

- `@app/core/config` — `loadBaseServiceConfig`, `getEnv`, `requireEnv`, `getEnvNumber`, `getEnvBoolean`
- `@app/core/db` — `createPostgresPool` (configured for Neon Postgres over `pg.Pool` with SSL, `query`, `withTransaction`, `ping`, `close`)
- `@app/core/errors` — `AppError`, `BadRequestError`, `UnauthorizedError`, `ForbiddenError`, `NotFoundError`, `ConflictError`, `registerErrorHandler`
- `@app/core/http` — `createServiceApp` (`/health`, optional `/ready`, error handler), `startServiceServer` (graceful shutdown)
- `@app/core/logger` — `createLoggerOptions`
- `@app/core/upload` — `StorageProvider` interface, `validateUpload`, `LocalStorageProvider`
- `@app/core/types` — `ApiResponse`, `ApiErrorResponse`, `PaginatedResult`, `ServiceHealth`

## Adding `@app/core` to a New Service

1. Create `backend/<service-name>/package.json` with `"@app/core": "*"` in `dependencies`.
2. Run `npm install` from the **repo root**.
3. Build `@app/core` whenever you change it: `npm run build:core` (from repo root).
4. Import only the subpaths the service needs:

```ts
import { loadBaseServiceConfig } from '@app/core/config';
import { createPostgresPool } from '@app/core/db';
import { createServiceApp, startServiceServer } from '@app/core/http';
```
