/**
 * Replaces the rspack dev-server proxy in production: the browser only talks to the shell's origin.
 *   /api/auth/*  -> AUTH_SERVICE_URL
 *   /api/admin/* -> ADMIN_SERVICE_URL
 *   /api/order/* -> ORDER_SERVICE (service binding to the order-service Worker)
 * Everything else is served from the static assets (see `assets` in wrangler.jsonc).
 */
const UPSTREAM_VARS = { auth: 'AUTH_SERVICE_URL', admin: 'ADMIN_SERVICE_URL' };

const jsonError = (status, code, message) =>
  new Response(JSON.stringify({ success: false, error: { code, message } }), {
    status,
    headers: { 'content-type': 'application/json' },
  });

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const match = /^\/api\/(auth|admin|order)(\/.*)?$/.exec(url.pathname);
    if (!match) return env.ASSETS.fetch(request);

    const [, service, rest = '/'] = match;
    const path = `${rest}${url.search}`;

    if (service === 'order') {
      // The hostname is irrelevant for a service binding; only the path and request matter.
      return env.ORDER_SERVICE.fetch(new Request(`https://order-service${path}`, request));
    }

    const base = env[UPSTREAM_VARS[service]]?.trim().replace(/\/+$/, '');
    if (!base) {
      return jsonError(502, 'BAD_GATEWAY', `${UPSTREAM_VARS[service]} is not configured`);
    }
    try {
      return await fetch(new Request(`${base}${path}`, request));
    } catch {
      return jsonError(502, 'BAD_GATEWAY', `Cannot reach the ${service} service`);
    }
  },
};
