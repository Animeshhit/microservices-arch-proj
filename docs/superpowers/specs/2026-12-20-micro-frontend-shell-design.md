# Micro-frontend shell — design

## Intent
One web entry point for the platform. A `shell-frontend` owns login, session and layout (sidebar/header). Feature UIs are separate apps under `frontend/`, built and deployed independently, and loaded into the shell at runtime. The user logs in once; every feature UI shows inside the shell.

## Goals
- `frontend/shell-frontend`: login page, session handling, layout, route `/apps/:name/*` that loads a remote.
- A small, stack-agnostic **remote contract** so any client-rendered frontend (React, Vue, Svelte, vanilla) can plug in.
- One sample remote proving it end to end.
- Auth reuses existing `auth-service` (`POST /v1/auth/login`, `GET /v1/auth/verify`, `GET /v1/auth/me`). No backend auth changes.

## Non-goals
- Server-side rendering inside the shell; Next.js apps as remotes (not supported by Module Federation).
- Replacing or merging `config-admin-pannel` (stays as the standalone admin tool).
- Refresh tokens, an httpOnly-cookie BFF, a shared design system.

## Anti-goals
- A remote that needs its own login code.
- A shell rebuild/redeploy every time a remote ships (remote URLs are config, remote code loads at runtime).

## Constraints
- Existing JWT has ~1d expiry, no refresh endpoint (`JWT_EXPIRES_IN=1d`).
- Services listen on 3001 (order), 3002 (admin), 3003 (auth); browser calls must avoid CORS.
- Root `package.json` workspaces cover backend only.

## Approaches
- **A. Same-origin proxy + iframe** — any stack, shell chrome kept, cookie auth works; iframe isolation, deep-link sync needed.
- **B. Same-origin proxy, no iframe (multi-zones)** — simple; shell chrome lost unless every app copies it, full reloads between apps.
- **C. Module Federation (chosen by you)** — seamless in-page embedding, shared session in JS; effectively client-rendered apps only, no Next.js remotes, heavier tooling.

## Design (calls marked *my call*)
**Layout**
```
frontend/
  shell-frontend/     rspack + React + TypeScript + React Router, @module-federation/enhanced (host)
  sample-frontend/    React remote exposing ./app
```
*My call:* frontend apps are **not** added to root `workspaces` — each has its own `package.json` and lockfile so it deploys independently (same as `admin-service`).

**Remote contract** — each remote exposes `./app` with:
```ts
export function mount(el: HTMLElement, ctx: ShellContext): () => void; // returns unmount
interface ShellContext {
  basename: string;                 // "/apps/<name>"
  user: { sub: string; email: string; name: string; role: string };
  getToken(): string;               // current JWT
  apiBase: string;                  // "/api"
  navigate(to: string): void;       // navigate the shell
}
```
*My call:* remotes **bundle their own framework** (no shared React singleton). Slightly bigger bundles, but any stack works and versions never clash.

**Registry** — `shell-frontend/public/remotes.json`: `[{ name, label, entry, requiredRoles? }]`, fetched at boot; sidebar and routes are generated from it. Adding a remote = editing this file.

**Auth flow (shell)**
1. `/login` posts to `/api/auth/v1/auth/login`; on success stores the JWT.
2. On boot, a stored token is checked with `/v1/auth/verify`; invalid/expired → `/login`.
3. All routes except `/login` are guarded. Any API 401 logs the user out and returns to `/login?next=…`.
4. Role-restricted remotes (`requiredRoles`) are hidden and blocked for other roles.

*My call:* **token lives in memory + `sessionStorage`** (survives refresh, per tab). Trade-off to know: remotes run in the same JS context as the shell, so a compromised remote could read the token. Mitigation: only trusted remotes listed in `remotes.json`. The more secure alternative (httpOnly cookie through a BFF) is deferred.

*My call:* **API access via same-origin proxy** — shell dev server (and the production web server) forwards `/api/auth/*` → 3003, `/api/admin/*` → 3002, `/api/order/*` → 3001, so no CORS changes to services. Remotes call `ctx.apiBase`.

**Ports (dev)** — shell 4000, sample remote 4001.

**Scripts** — root scripts `dev:shell`, `dev:sample-frontend` (via `npm --prefix`), same pattern as `dev:admin`.

## Success
- Logging in at the shell as a seeded user shows the sample remote in the shell's layout, displaying the user from `ctx.user` and the result of `GET /v1/auth/me` via `ctx.apiBase`.
- Visiting `/apps/sample` logged out redirects to `/login`, then back after login.
- Stopping the sample remote shows a contained error in the shell content area, not a blank app.
- `npm run typecheck`-style check passes for both frontends.

## Left to the builder
Styling (plain CSS or Tailwind), exact rspack/MF config, error-boundary and loading UI, production proxy config (nginx or similar).
