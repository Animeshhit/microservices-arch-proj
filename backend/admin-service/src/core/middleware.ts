import type { FastifyRequest, preHandlerHookHandler } from 'fastify';
import jwt from 'jsonwebtoken';
import type { Db, ObjectId } from 'mongodb';
import { ForbiddenError, UnauthorizedError } from './errors.js';

export interface AuthUserClaims {
  sub: string;
  email: string;
  name: string;
  role: string;
}

declare module 'fastify' {
  interface FastifyRequest {
    user?: AuthUserClaims;
  }
}

export interface AdminAuthMiddlewareOptions {
  /**
   * HS256 JWT secret override (takes precedence over MongoDB global-config and authServiceUrl).
   */
  secret?: string;
  /**
   * MongoDB instance used to look up JWT_SECRET from the global-config group when `secret` is not set.
   */
  db?: Db;
  /**
   * Slug of the global config group in MongoDB (default: "global-config").
   */
  globalConfigSlug?: string;
  /**
   * Key name inside the global config group holding the JWT secret (default: "JWT_SECRET").
   */
  jwtSecretKey?: string;
  /**
   * Optional auth-service URL fallback (calls GET /v1/auth/verify when no secret is configured).
   */
  authServiceUrl?: string;
  /**
   * Email allowed to perform write operations (default: "admin@admin.com").
   */
  adminEmail?: string;
  /**
   * Custom token verifier (useful for unit tests).
   */
  verifyToken?: (token: string) => AuthUserClaims | Promise<AuthUserClaims>;
  /**
   * Cache TTL in ms for MongoDB JWT_SECRET lookup (default: 15000).
   */
  secretCacheTtlMs?: number;
  /**
   * Remote verification timeout in ms (default: 5000).
   */
  timeoutMs?: number;
}

export interface AdminAuthMiddleware {
  authenticate: preHandlerHookHandler;
  requireAdminEmail: preHandlerHookHandler;
}

interface VerifyApiResponse {
  success: boolean;
  data?: {
    valid: boolean;
    user?: AuthUserClaims;
  };
  error?: {
    message?: string;
  };
}

function isValidClaims(value: unknown): value is AuthUserClaims {
  if (!value || typeof value !== 'object') return false;
  const candidate = value as Record<string, unknown>;
  return (
    typeof candidate.sub === 'string' &&
    typeof candidate.email === 'string' &&
    typeof candidate.name === 'string' &&
    typeof candidate.role === 'string'
  );
}

export function extractBearerToken(request: FastifyRequest): string {
  const header = request.headers.authorization;
  if (!header) {
    throw new UnauthorizedError('Missing Authorization header');
  }
  const [scheme, token] = header.split(' ');
  if (scheme?.toLowerCase() !== 'bearer' || !token?.trim()) {
    throw new UnauthorizedError('Authorization header must use Bearer <token> format');
  }
  return token.trim();
}

export function verifyJwtToken(token: string, secret: string): AuthUserClaims {
  try {
    const decoded = jwt.verify(token, secret, { algorithms: ['HS256'] });
    if (!isValidClaims(decoded)) {
      throw new UnauthorizedError('Invalid authentication token payload');
    }
    return {
      sub: decoded.sub,
      email: decoded.email,
      name: decoded.name,
      role: decoded.role,
    };
  } catch (err) {
    if (err instanceof UnauthorizedError) {
      throw err;
    }
    if (err instanceof jwt.TokenExpiredError) {
      throw new UnauthorizedError('Authentication token has expired');
    }
    throw new UnauthorizedError('Invalid authentication token');
  }
}

async function verifyRemoteToken(
  token: string,
  authServiceUrl: string,
  timeoutMs: number
): Promise<AuthUserClaims> {
  const baseUrl = authServiceUrl.trim().replace(/\/+$/, '');
  const url = `${baseUrl}/v1/auth/verify`;

  let response: Response;
  try {
    response = await fetch(url, {
      method: 'GET',
      headers: {
        authorization: `Bearer ${token}`,
        accept: 'application/json',
      },
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch (err) {
    const reason = err instanceof Error ? err.message : String(err);
    throw new UnauthorizedError(`Unable to verify authentication token: ${reason}`);
  }

  const payload = (await response.json().catch(() => null)) as VerifyApiResponse | null;
  if (
    !response.ok ||
    !payload?.success ||
    !payload.data?.valid ||
    !isValidClaims(payload.data.user)
  ) {
    throw new UnauthorizedError(
      payload?.error?.message ?? 'Invalid or expired authentication token'
    );
  }

  return payload.data.user;
}

export function createAdminAuthMiddleware(
  options: AdminAuthMiddlewareOptions
): AdminAuthMiddleware {
  const adminEmail = (options.adminEmail ?? 'admin@admin.com').trim().toLowerCase();
  const globalConfigSlug = (options.globalConfigSlug ?? 'global-config').trim().toLowerCase();
  const jwtSecretKey = options.jwtSecretKey ?? 'JWT_SECRET';
  const secretCacheTtlMs = options.secretCacheTtlMs ?? 15_000;
  const timeoutMs = options.timeoutMs ?? 5_000;

  let cachedSecret: string | null = null;
  let cachedSecretAt = 0;

  async function resolveMongoJwtSecret(): Promise<string | null> {
    if (!options.db) return null;

    const now = Date.now();
    if (cachedSecret && now - cachedSecretAt < secretCacheTtlMs) {
      return cachedSecret;
    }

    const group = await options.db
      .collection<{ _id: ObjectId; slug: string; isDeleted: boolean }>('config_groups')
      .findOne({ slug: globalConfigSlug, isDeleted: false });

    if (!group) return null;

    const entry = await options.db
      .collection<{ value: unknown; defaultValue: unknown; isDeleted: boolean }>('config_entries')
      .findOne({ groupId: group._id, key: jwtSecretKey, isDeleted: false });

    const effective = entry
      ? entry.value !== undefined && entry.value !== null
        ? entry.value
        : entry.defaultValue
      : null;

    if (typeof effective === 'string' && effective.trim() !== '') {
      cachedSecret = effective.trim();
      cachedSecretAt = now;
      return cachedSecret;
    }

    return null;
  }

  async function resolveClaims(token: string): Promise<AuthUserClaims> {
    if (options.verifyToken) {
      return options.verifyToken(token);
    }

    if (options.secret?.trim()) {
      return verifyJwtToken(token, options.secret.trim());
    }

    const mongoSecret = await resolveMongoJwtSecret();
    if (mongoSecret) {
      return verifyJwtToken(token, mongoSecret);
    }

    if (options.authServiceUrl?.trim()) {
      return verifyRemoteToken(token, options.authServiceUrl.trim(), timeoutMs);
    }

    throw new UnauthorizedError(
      `JWT verification is not configured. Set JWT_SECRET in admin-service .env, add "${jwtSecretKey}" to "${globalConfigSlug}", or set AUTH_SERVICE_URL.`
    );
  }

  const verifyRequest = async (request: FastifyRequest): Promise<void> => {
    const token = extractBearerToken(request);
    request.user = await resolveClaims(token);
  };

  const authenticate: preHandlerHookHandler = async (request: FastifyRequest): Promise<void> => {
    await verifyRequest(request);
  };

  const requireAdminEmail: preHandlerHookHandler = async (
    request: FastifyRequest
  ): Promise<void> => {
    await verifyRequest(request);
    if (!request.user) {
      throw new UnauthorizedError('Authentication required');
    }
    if (request.user.email.trim().toLowerCase() !== adminEmail) {
      throw new ForbiddenError(`Write access is restricted to ${adminEmail}`);
    }
  };

  return {
    authenticate,
    requireAdminEmail,
  };
}
