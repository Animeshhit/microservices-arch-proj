# Microservices Platform

A small microservices platform: a **micro-frontend shell** (login + layout) that loads feature UIs at runtime,
three backend services (**auth**, **admin/config-manager**, **order**), and a standalone **config admin panel**.
All services get their secrets and settings from one place, the config manager (`admin-service`).

## Live deployments

| Component | What it is | Hosted on | URL |
|---|---|---|---|
| **shell-frontend** | Host app: login, layout, `/api/*` proxy | Cloudflare Worker (static assets + Worker) | https://shell-frontend.scm-mang.workers.dev |
| **order-react** | Remote UI (Orders), loaded by the shell | Cloudflare Worker (static assets only) | https://order-react.scm-mang.workers.dev (`/remoteEntry.js`) |
| **order-service** | Products API | Cloudflare Worker (Hono) | https://order-service.scm-mang.workers.dev |
| **auth-service** | Login, JWT, users | Render (Node/Fastify) | https://auth-service-mfwk.onrender.com |
| **admin-service** | Config manager (groups, configs, logs) | Render (Node/Fastify) | https://admin-service-ykst.onrender.com |
| **config-admin-pannel** | Next.js admin UI for admin-service | Not deployed (local only, `:3000`) | – |

| Data store | Used by | Hosted on |
|---|---|---|
| Neon Postgres (project `winter-water-55025970`, branch `production`) | auth-service, order-service | Neon |
| Neon Object Storage, bucket `uploads` (private, S3-compatible) | order-service (product images) | Neon |
| MongoDB `cluster0.j1vubzs.mongodb.net` | admin-service (config groups, logs) | MongoDB Atlas |

> The `workers.dev` account subdomain is `scm-mang`. Render services can cold-start after idle time, so the first request may be slow.

Quick checks:

```powershell
curl https://shell-frontend.scm-mang.workers.dev/api/order/health
curl https://order-service.scm-mang.workers.dev/v1/ready
curl https://auth-service-mfwk.onrender.com/health
curl https://admin-service-ykst.onrender.com/v1/health
```

## System diagram (production)

```
                               Browser
                                  |
                                  |  https://shell-frontend.scm-mang.workers.dev
                                  v
 +---------------------------------------------------------------------------+
 |  Cloudflare Worker: shell-frontend                                        |
 |                                                                           |
 |   /*          --> static assets (React SPA, SPA fallback to index.html)   |
 |   /api/auth/* --> proxy ------------------------------+                   |
 |   /api/admin/*--> proxy -------------------+          |                   |
 |   /api/order/*--> service binding --+      |          |                   |
 +-------------------------------------|------|----------|-------------------+
        ^                              |      |          |
        | loads at runtime             |      |          |
        | (Module Federation)          |      |          |
        |                              v      v          v
 +------+-----------------+   +----------------+  +--------------+  +--------------+
 | Cloudflare Worker:     |   | CF Worker:     |  | Render:      |  | Render:      |
 | order-react (remote)   |   | order-service  |  | admin-service|  | auth-service |
 | /remoteEntry.js        |   | (Hono+Prisma)  |  | (Fastify)    |  | (Fastify)    |
 +------------------------+   +---+-------+----+  +------+-------+  +------+-------+
                                  |       |              |                 |
              1. login (service   |       |              | MongoDB         | Neon
                 account) --------+-------+------------------------------->+ Postgres
              2. read config      |       |              v                 |   (auth_users)
                 (DATABASE_URL,   |       |         +---------+            |
                  JWT_SECRET,     +-------+-------->| MongoDB |            |
                  AWS_*)                  |         |  Atlas  |            |
                                          |         +---------+            |
                         3. SQL (products)|                                |
                         4. images (S3)   v                                |
                                +--------------------+                     |
                                | Neon Postgres      |<--------------------+
                                | Neon Object Storage|
                                +--------------------+
```

## How a request flows

### 1. Login

```
Browser          shell Worker            auth-service            Neon Postgres
   | POST /api/auth/v1/auth/login |            |                       |
   |----------------------------->| POST /v1/auth/login                 |
   |                              |----------->| SELECT auth_users      |
   |                              |            |----------------------->|
   |                              |            | bcrypt check, sign JWT |
   |<-----------------------------|<-----------| { token, user }        |
   | store JWT (memory + sessionStorage)                                 |
```

On refresh the shell re-checks the stored token with `GET /v1/auth/verify`; an invalid token or any API `401`
sends the user back to `/login`.

### 2. Using the Orders UI

```
Browser                shell Worker             order-react          order-service        Neon
  | open /apps/order       |                         |                    |                 |
  |----------------------->| SPA (assets)            |                    |                 |
  |<-----------------------|                         |                    |                 |
  | fetch remoteEntry.js (from remotes.production.json) ----->|            |                 |
  |<-------------------------------------------------| mount(el, ctx)     |                 |
  | GET /api/order/v1/products  (Bearer JWT)         |                    |                 |
  |----------------------->| service binding ----------------------------->| verify JWT      |
  |                        |                         |                    | (HS256 secret)  |
  |                        |                         |                    |---- SQL ------->|
  |<-----------------------|<-----------------------------------------------| { data }       |
```

- The shell hands each remote a context: `basename`, `user`, `getToken()`, `apiBase` (`/api`), `navigate()`.
  Remotes bundle their own React, so any framework works.
- Remote URLs live in [`frontend/shell-frontend/public/remotes.production.json`](frontend/shell-frontend/public/remotes.production.json)
  (dev: `remotes.json`). Adding a remote = adding an entry; the shell is not rebuilt for remote code changes.
- Because the browser only talks to the shell origin, there are no CORS changes on any service.

### 3. Config management (how services boot)

Only `auth-service` and `admin-service` read a local `.env`. Every other service pulls its config at startup:

```
order-service boot
  1. POST auth-service /v1/auth/login   (SERVICE_EMAIL / SERVICE_PASSWORD)  --> JWT
  2. GET  admin-service /v1/groups/...  (Bearer JWT)
        "global config"  -> DATABASE_URL, JWT_SECRET, AWS_* (Neon storage)
        "order-service"  -> PORT, HOST, LOG_LEVEL, flags
  3. Build Prisma client / storage client from that config
  (401 on config call -> re-login once, retry)
```

- `admin-service` allows **writes only for `ADMIN_EMAIL`** (`admin@admin.com` by default). Service accounts get
  read-only access (`200` on GET, `403` on writes).
- `auth-service` boots from its own env so there is no circular dependency with `admin-service`.
- On Cloudflare, the order Worker only needs `ADMIN_SERVICE_URL`, `AUTH_SERVICE_URL`, `SERVICE_EMAIL`,
  `SERVICE_PASSWORD` (Worker secrets). Config is fetched once per isolate, and a fresh single-connection Prisma
  client is opened per request (Workers cannot share sockets across requests).

## Repository layout

```
.
├── core/                      @app/core: shared backend library (config manager client, JWT middleware,
│                              Postgres/Prisma helpers, Neon storage, errors, validation, logger)
├── backend/
│   ├── auth-service/          Fastify + Prisma + bcrypt + JWT           (port 3003)
│   ├── admin-service/         Fastify + MongoDB config manager          (port 3002)
│   └── order-service/         Products API: Fastify (Node) AND Hono (Worker) entrypoints (port 3001)
├── frontend/
│   ├── shell-frontend/        Module Federation host (rspack, React, React Router)  (port 4000)
│   └── order-react/           Module Federation remote "order", exposes ./app       (port 4001)
├── config-admin-pannel/       Next.js UI for admin-service (config groups, users, logs)  (port 3000)
├── neon.ts                    Neon config (private `uploads` bucket)
└── docs/superpowers/specs/    Design notes (micro-frontend shell)
```

## Services

| Service | Stack | Key endpoints | Auth |
|---|---|---|---|
| auth-service | Fastify, Prisma, Postgres | `POST /v1/auth/login`, `GET /v1/auth/me`, `GET /v1/auth/verify`, `POST /v1/auth/register` (admin), `/v1/auth/users/*` (admin), `GET /v1/auth/services/health`, `GET /health` | Public login; admin role for user management |
| admin-service | Fastify, MongoDB | `/v1/groups`, `/v1/groups/:id/configs`, `/v1/groups/:id/map`, `/v1/logs`, `GET /v1/health`, `GET /v1/ready` | JWT; writes only for `ADMIN_EMAIL` |
| order-service | Hono (Worker) / Fastify (Node), Prisma, Postgres, Neon Storage | `/v1/products` CRUD, `POST /v1/products/:id/restore` (admin), `POST/DELETE /v1/products/:id/images`, `GET /health`, `GET /v1/ready` | JWT (HS256, shared secret); reads: any user, writes: `admin`/`user`; deleted items: admin |

All API responses use `{ success: true, data }` or `{ success: false, error: { code, message, details? } }`.

## Running locally

```
Browser :4000 (shell) --proxy--> /api/auth  -> :3003 auth-service
                       \         /api/admin -> :3002 admin-service
                        \        /api/order -> :3001 order-service
                         `-- loads remote from :4001 (order-react)
Admin panel :3000 (Next.js) --server-side--> :3002 admin-service
```

Start order matters: **auth (3003) → admin (3002) → order (3001) → frontends**.

```powershell
npm install
npm run dev:auth          # :3003
npm run dev:admin         # :3002
npm run dev:order         # :3001  (Node/Fastify)
npm run dev:order-react   # :4001
npm run dev:shell         # :4000
```

Copy each `.env.example` to `.env` first. Local Mongo/Neon connection strings go in `backend/admin-service/.env`
and `backend/auth-service/.env`; everything else is loaded from the config manager.
Admin panel: `cd config-admin-pannel && npm run dev`.

Useful: `npm run build`, `npm run typecheck` (root, builds `@app/core` first).

## Environment variables

Real values are never committed (`.env*` is git-ignored). Copy the `.env.example` in each folder and fill it in.
Values below are placeholders. Production URLs are in [Live deployments](#live-deployments).

### auth-service: `backend/auth-service/.env` (Render env in prod)

| Variable | Example / purpose |
|---|---|
| `SERVICE_NAME` | `auth-service` |
| `NODE_ENV` | `development` / `production` |
| `PORT`, `HOST` | `3003`, `0.0.0.0` |
| `LOG_LEVEL` | `info` |
| `DATABASE_URL` | Neon Postgres connection string (pooled) |
| `JWT_SECRET` | HS256 signing secret. **Must equal** `JWT_SECRET` in the config manager's `global config` group |
| `JWT_EXPIRES_IN` | `1d` |
| `BCRYPT_SALT_ROUNDS` | `10` |
| `SEED_ADMIN_NAME`, `SEED_ADMIN_EMAIL`, `SEED_ADMIN_PASSWORD` | Default admin seeded on first boot. Change before production |

### admin-service: `backend/admin-service/.env` (Render env in prod)

| Variable | Example / purpose |
|---|---|
| `SERVICE_NAME`, `NODE_ENV`, `PORT` (`3002`), `HOST`, `LOG_LEVEL` | Base service settings |
| `MONGODB_URI` | MongoDB Atlas connection string (`mongodb+srv://<user>:<password>@<cluster>/`) |
| `MONGODB_DB_NAME` | Optional, overrides the DB name in the URI |
| `JWT_SECRET` | Optional. If omitted, read from its own MongoDB `global-config` group |
| `AUTH_SERVICE_URL` | Fallback token verification: `https://auth-service-mfwk.onrender.com` |
| `GLOBAL_CONFIG_SLUG` | Slug of the global group (default `global-config`) |
| `ADMIN_EMAIL` | The only email allowed to write (default `admin@admin.com`) |

### order-service: Node (`backend/order-service/.env`)

| Variable | Example / purpose |
|---|---|
| `SERVICE_NAME`, `NODE_ENV` | `order-service`, `development` |
| `AUTH_SERVICE_URL` | `http://127.0.0.1:3003` locally |
| `SERVICE_EMAIL`, `SERVICE_PASSWORD` | Service-account login (register this user in auth-service first) |
| `CONFIG_MANAGER_URL` | Admin-service URL. Or per environment: `CONFIG_MANAGER_DEV_URL`, `CONFIG_MANAGER_PROD_URL` |
| `GLOBAL_CONFIG_GROUP` | Optional, default `global config` |
| `PORT`, `HOST`, `LOG_LEVEL` | Fallbacks used only if absent from the `order-service` config group |

### order-service: Cloudflare Worker

- **Plain vars** (committed in `wrangler.jsonc`): `NODE_ENV=production`, `SERVICE_NAME=order-service`.
- **Secrets** (from the git-ignored `backend/order-service/.env.cloudflare`, uploaded with `npx wrangler secret bulk .env.cloudflare`):

```
ADMIN_SERVICE_URL=https://admin-service-ykst.onrender.com
AUTH_SERVICE_URL=https://auth-service-mfwk.onrender.com
SERVICE_EMAIL=<service account email>
SERVICE_PASSWORD=<service account password>
```

### shell-frontend: Cloudflare Worker

Secrets from the git-ignored `frontend/shell-frontend/.env.cloudflare`:

```
ADMIN_SERVICE_URL=https://admin-service-ykst.onrender.com
AUTH_SERVICE_URL=https://auth-service-mfwk.onrender.com
```

Order traffic uses the `ORDER_SERVICE` service binding, not a URL. For local dev, the rspack proxy reads
`AUTH_SERVICE_URL`, `ADMIN_SERVICE_URL`, `ORDER_SERVICE_URL` (defaults `127.0.0.1:3003/3002/3001`) and `PORT` (default `4000`).
`order-react` reads `PORT` (default `4001`).

### config-admin-pannel: `config-admin-pannel/.env.local`

| Variable | Purpose |
|---|---|
| `ADMIN_SERVICE_URL` | Server-side only, never sent to the browser (`http://127.0.0.1:3002`) |
| `AUTH_SERVICE_URL` | Server-side only |
| `ADMIN_EMAIL` | Shows the write-enabled indicator (admin-service enforces it) |
| `COOKIE_SECURE` | `true` when served over HTTPS |

### Config manager content (stored in admin-service, not in `.env`)

| Group | Keys |
|---|---|
| `global config` | `DATABASE_URL` (Neon Postgres), `JWT_SECRET`, `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`, `AWS_ENDPOINT_URL_S3`, `AWS_REGION`, optional `STORAGE_BUCKET` |
| `order-service` | `PORT`, `HOST`, `LOG_LEVEL`, feature flags |

The four `AWS_*` values are written to the root `.env.local` by `neon deploy`. Copy them into `global config`.

## Deploying

| Target | Command (from folder) | Notes |
|---|---|---|
| order-service Worker | `backend/order-service`: `npm run deploy:worker` | Secrets: `npx wrangler secret bulk .env.cloudflare` (`ADMIN_SERVICE_URL`, `AUTH_SERVICE_URL`, `SERVICE_EMAIL`, `SERVICE_PASSWORD`) |
| order-react remote | `frontend/order-react`: `npm run deploy` | `_headers` adds `Access-Control-Allow-Origin: *` so the shell can load `remoteEntry.js` |
| shell-frontend Worker | `frontend/shell-frontend`: `npm run deploy` | `build:prod` swaps in `remotes.production.json`. Secrets: `ADMIN_SERVICE_URL`, `AUTH_SERVICE_URL`. Service binding `ORDER_SERVICE` → `order-service` Worker (deploy order-service first) |
| auth-service / admin-service | Render web services (configured in the Render dashboard, not in this repo) | The `package.json` scripts are `build` and `start`; env per each `.env.example` |

`.env*`, `.dev.vars`, `.wrangler/` and generated Prisma clients are git-ignored. Never commit service-account
passwords or connection strings.

## Known gaps

- `config-admin-pannel` has no production deployment.
- JWT lives in `sessionStorage`; a compromised remote could read it, so only list trusted remotes. JWT lifetime is
  ~1 day with no refresh endpoint.
- Render cold starts (if the plan idles services) add latency to the first login/config call, which also delays the
  first order-service request after an idle period.
