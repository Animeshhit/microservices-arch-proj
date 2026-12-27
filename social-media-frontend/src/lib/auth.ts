import { cookies } from "next/headers";
import { getServerEnv } from "./env";
import type { SessionUser } from "./types";

export const SESSION_COOKIE = "ripple_token";

interface AuthVerifyEnvelope {
  success: boolean;
  data?: {
    valid: boolean;
    user?: SessionUser;
  };
  error?: {
    message?: string;
  };
}

function parseJwtExpiry(token: string): number | null {
  try {
    const segment = token.split(".")[1];
    if (!segment) return null;
    const payload = JSON.parse(Buffer.from(segment, "base64url").toString("utf8")) as {
      exp?: unknown;
    };
    return typeof payload.exp === "number" ? payload.exp : null;
  } catch {
    return null;
  }
}

export async function setSessionCookie(token: string): Promise<void> {
  const env = getServerEnv();
  const store = await cookies();
  const exp = parseJwtExpiry(token);
  const maxAge = exp ? Math.max(60, Math.floor(exp - Date.now() / 1000)) : 60 * 60 * 24;

  store.set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: env.COOKIE_SECURE,
    path: "/",
    maxAge,
  });
}

export async function clearSessionCookie(): Promise<void> {
  const store = await cookies();
  store.delete(SESSION_COOKIE);
}

export async function getSessionToken(): Promise<string | null> {
  const store = await cookies();
  return store.get(SESSION_COOKIE)?.value ?? null;
}

export async function getSessionUser(): Promise<SessionUser | null> {
  const token = await getSessionToken();
  if (!token) return null;

  const env = getServerEnv();
  try {
    const response = await fetch(`${env.AUTH_SERVICE_URL}/v1/auth/verify`, {
      method: "GET",
      headers: {
        authorization: `Bearer ${token}`,
        accept: "application/json",
      },
      cache: "no-store",
      signal: AbortSignal.timeout(3500),
    });

    if (!response.ok) return null;
    const payload = (await response.json()) as AuthVerifyEnvelope;
    if (!payload.success || !payload.data?.valid || !payload.data.user) {
      return null;
    }
    return payload.data.user;
  } catch {
    return null;
  }
}
