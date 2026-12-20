import type { FastifyRequest, preHandlerHookHandler } from 'fastify';
import jwt from 'jsonwebtoken';
import { ForbiddenError, UnauthorizedError } from '../errors/index.js';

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

export interface AuthMiddlewareOptions {
  /**
   * HS256 JWT secret for local token verification (fastest, no network call).
   */
  secret?: string;
  /**
   * Base URL of auth-service (calls GET /v1/auth/verify when `secret` is not set).
   * Falls back to process.env.AUTH_SERVICE_URL when neither `verifyToken` nor `secret` is provided.
   */
  authServiceUrl?: string;
  /**
   * Custom verification function (takes precedence over `secret` and `authServiceUrl`).
   */
  verifyToken?: (token: string) => AuthUserClaims | Promise<AuthUserClaims>;
  /**
   * Request timeout in ms when verifying remotely against auth-service (default: 5000).
   */
  timeoutMs?: number;
}

export interface AuthMiddleware {
  authenticate: preHandlerHookHandler;
  optionalAuth: preHandlerHookHandler;
  requireRoles: (...roles: string[]) => preHandlerHookHandler;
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
  if (!response.ok || !payload?.success || !payload.data?.valid || !isValidClaims(payload.data.user)) {
    throw new UnauthorizedError(payload?.error?.message ?? 'Invalid or expired authentication token');
  }

  return payload.data.user;
}

export function requireRoles(...roles: string[]): preHandlerHookHandler {
  const allowed = new Set(roles);
  return async (request: FastifyRequest): Promise<void> => {
    if (!request.user) {
      throw new UnauthorizedError('Authentication required');
    }
    if (allowed.size > 0 && !allowed.has(request.user.role)) {
      throw new ForbiddenError('Insufficient permissions');
    }
  };
}

export function createAuthMiddleware(options: AuthMiddlewareOptions = {}): AuthMiddleware {
  const timeoutMs = options.timeoutMs ?? 5_000;
  const remoteUrl = options.authServiceUrl?.trim() || process.env.AUTH_SERVICE_URL?.trim();

  let resolveClaims: (token: string) => Promise<AuthUserClaims>;

  if (options.verifyToken) {
    const customVerify = options.verifyToken;
    resolveClaims = async (token) => customVerify(token);
  } else if (options.secret?.trim()) {
    const secret = options.secret.trim();
    resolveClaims = async (token) => verifyJwtToken(token, secret);
  } else if (remoteUrl) {
    resolveClaims = async (token) => verifyRemoteToken(token, remoteUrl, timeoutMs);
  } else {
    throw new Error(
      'createAuthMiddleware requires one of: verifyToken, secret, or authServiceUrl (or AUTH_SERVICE_URL env var).'
    );
  }

  const verifyRequest = async (request: FastifyRequest): Promise<void> => {
    const token = extractBearerToken(request);
    request.user = await resolveClaims(token);
  };

  const authenticate: preHandlerHookHandler = async (request: FastifyRequest): Promise<void> => {
    await verifyRequest(request);
  };

  const optionalAuth: preHandlerHookHandler = async (request: FastifyRequest): Promise<void> => {
    if (!request.headers.authorization) {
      return;
    }
    await verifyRequest(request);
  };

  return {
    authenticate,
    optionalAuth,
    requireRoles: (...roles: string[]) => {
      const allowed = new Set(roles);
      return async (request: FastifyRequest): Promise<void> => {
        await verifyRequest(request);
        if (!request.user) {
          throw new UnauthorizedError('Authentication required');
        }
        if (allowed.size > 0 && !allowed.has(request.user.role)) {
          throw new ForbiddenError('Insufficient permissions');
        }
      };
    },
  };
}
export interface AuthMiddlewareFromGlobalConfigOptions {
  /**
   * Optional pre-created global config manager client to reuse (avoids an extra HTTP fetch).
   */
  configManager?: import('../config-manager/index.js').ConfigManagerClient;
  /**
   * Key name inside the global config group holding the HS256 JWT secret (default: "JWT_SECRET").
   */
  secretKey?: string;
  /**
   * Optional override for the global config group name (default: "global config" or GLOBAL_CONFIG_GROUP).
   */
  globalGroup?: string;
  /**
   * Optional explicit admin-service base URL override.
   */
  baseUrl?: string;
  /**
   * Optional API key override sent as `x-api-key`.
   */
  apiKey?: string;
  /**
   * Allow fallback to process.env[secretKey] if absent in global config (default: false).
   */
  fallbackToEnv?: boolean;
}

export async function createAuthMiddlewareFromGlobalConfig(
  options: AuthMiddlewareFromGlobalConfigOptions = {}
): Promise<AuthMiddleware> {
  const {
    configManager,
    secretKey = 'JWT_SECRET',
    globalGroup,
    baseUrl,
    apiKey,
    fallbackToEnv = false,
  } = options;

  const { createGlobalConfigManager } = await import('../config-manager/index.js');
  const client =
    configManager ??
    createGlobalConfigManager({
      group: globalGroup,
      baseUrl,
      apiKey,
    });

  if (!client.isLoaded()) {
    await client.load();
  }

  const secret =
    client.getString(secretKey) ??
    (fallbackToEnv ? process.env[secretKey]?.trim() || undefined : undefined);

  if (!secret) {
    throw new Error(
      `Missing required config key "${secretKey}" in group "${client.group}" for JWT middleware.`
    );
  }

  return createAuthMiddleware({ secret });
}
