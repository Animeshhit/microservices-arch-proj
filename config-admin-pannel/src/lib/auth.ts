import { cookies } from 'next/headers';
import type { ApiFailure, ApiSuccess, SessionUser } from './types';

export const AUTH_COOKIE_NAME = 'config_admin_token';

export function getAuthServiceUrl(): string {
  return (process.env.AUTH_SERVICE_URL?.trim() || 'http://127.0.0.1:3003').replace(/\/+$/, '');
}

export function getAdminEmail(): string {
  return (process.env.ADMIN_EMAIL?.trim() || 'admin@admin.com').toLowerCase();
}

export function isAdminWriter(email?: string | null): boolean {
  if (!email) return false;
  return email.trim().toLowerCase() === getAdminEmail();
}

function parseJwtExpirySeconds(token: string): number | null {
  try {
    const parts = token.split('.');
    if (parts.length !== 3 || !parts[1]) return null;
    const payload = JSON.parse(
      Buffer.from(parts[1], 'base64url').toString('utf8')
    ) as { exp?: unknown };
    return typeof payload.exp === 'number' ? payload.exp : null;
  } catch {
    return null;
  }
}

export function computeCookieMaxAge(token: string): number {
  const exp = parseJwtExpirySeconds(token);
  if (!exp) return 60 * 60 * 24;
  const remaining = Math.floor(exp - Date.now() / 1000);
  return Math.max(60, remaining);
}

export async function getAuthToken(): Promise<string | null> {
  const store = await cookies();
  return store.get(AUTH_COOKIE_NAME)?.value ?? null;
}

export async function setAuthCookie(token: string): Promise<void> {
  const store = await cookies();
  store.set(AUTH_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.COOKIE_SECURE === 'true',
    path: '/',
    maxAge: computeCookieMaxAge(token),
  });
}

export async function clearAuthCookie(): Promise<void> {
  const store = await cookies();
  store.delete(AUTH_COOKIE_NAME);
}

export async function verifyTokenWithAuthService(
  token: string
): Promise<{ valid: true; user: SessionUser } | { valid: false; unreachable?: boolean; error?: string }> {
  const url = `${getAuthServiceUrl()}/v1/auth/verify`;
  try {
    const response = await fetch(url, {
      method: 'GET',
      headers: {
        authorization: `Bearer ${token}`,
        accept: 'application/json',
      },
      cache: 'no-store',
      signal: AbortSignal.timeout(4000),
    });

    const payload = (await response.json().catch(() => null)) as
      | ApiSuccess<{ valid: boolean; user: SessionUser }>
      | ApiFailure
      | null;

    if (!response.ok || !payload || !('success' in payload) || !payload.success) {
      return {
        valid: false,
        error:
          payload && 'error' in payload ? payload.error.message : 'Invalid or expired session',
      };
    }

    if (!payload.data?.valid || !payload.data.user) {
      return { valid: false, error: 'Invalid session payload' };
    }

    return { valid: true, user: payload.data.user };
  } catch (err) {
    return {
      valid: false,
      unreachable: true,
      error: err instanceof Error ? err.message : 'Auth service unreachable',
    };
  }
}

export async function getSessionUser(): Promise<SessionUser | null> {
  const token = await getAuthToken();
  if (!token) return null;

  const result = await verifyTokenWithAuthService(token);
  if (!result.valid) {
    return null;
  }
  return result.user;
}
