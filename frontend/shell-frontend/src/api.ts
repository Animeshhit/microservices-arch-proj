import type { ApiFailure, ApiSuccess } from './types';

export const API_BASE = '/api';
const AUTH_BASE = `${API_BASE}/auth`;

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number
  ) {
    super(message);
  }
}

interface RequestOptions {
  method?: 'GET' | 'POST';
  body?: unknown;
  token?: string | null;
}

let onUnauthorized: (() => void) | null = null;

/** Called when an authenticated request gets a 401 (expired/invalid token). */
export function setUnauthorizedHandler(handler: (() => void) | null): void {
  onUnauthorized = handler;
}

export async function authRequest<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const { method = 'GET', body, token } = options;

  let response: Response;
  try {
    response = await fetch(`${AUTH_BASE}${path}`, {
      method,
      headers: {
        accept: 'application/json',
        ...(body !== undefined ? { 'content-type': 'application/json' } : {}),
        ...(token ? { authorization: `Bearer ${token}` } : {}),
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new ApiError('Cannot reach the auth service', 0);
  }

  const payload = (await response.json().catch(() => null)) as
    | ApiSuccess<T>
    | ApiFailure
    | null;

  if (!response.ok || !payload || !payload.success) {
    if (response.status === 401 && token) onUnauthorized?.();
    const message = payload && !payload.success ? payload.error.message : 'Request failed';
    throw new ApiError(message, response.status);
  }

  return payload.data;
}
