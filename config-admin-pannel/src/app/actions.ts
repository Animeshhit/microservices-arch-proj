'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { adminFetch, AdminApiError, authFetch, fetchConfigs } from '@/lib/api';
import {
  clearAuthCookie,
  getAuthServiceUrl,
  setAuthCookie,
} from '@/lib/auth';
import type {
  AccountStatus,
  ActionResult,
  ApiFailure,
  ApiSuccess,
  AuthUserRecord,
  ConfigEntry,
  ConfigGroup,
  ConfigValue,
  LoginResponse,
} from '@/lib/types';

export async function loginAction(input: {
  email: string;
  password: string;
}): Promise<ActionResult<{ email: string; name: string; role: string }>> {
  const email = input.email.trim();
  const password = input.password;

  if (!email || !password) {
    return { ok: false, error: 'Email and password are required' };
  }

  const url = `${getAuthServiceUrl()}/v1/auth/login`;
  let response: Response;
  try {
    response = await fetch(url, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        accept: 'application/json',
      },
      body: JSON.stringify({ email, password }),
      cache: 'no-store',
      signal: AbortSignal.timeout(8000),
    });
  } catch (err) {
    const reason = err instanceof Error ? err.message : 'Unable to reach auth-service';
    return {
      ok: false,
      error: `Cannot connect to auth-service at ${getAuthServiceUrl()} (${reason})`,
    };
  }

  const payload = (await response.json().catch(() => null)) as
    | ApiSuccess<LoginResponse>
    | ApiFailure
    | null;

  if (!response.ok || !payload || !('success' in payload) || !payload.success) {
    const message =
      payload && 'error' in payload
        ? payload.error.message
        : `Login failed (HTTP ${response.status})`;
    return { ok: false, error: message };
  }

  await setAuthCookie(payload.data.token);

  return {
    ok: true,
    data: {
      email: payload.data.user.email,
      name: payload.data.user.name,
      role: payload.data.user.role,
    },
  };
}

export async function logoutAction(): Promise<never> {
  await clearAuthCookie();
  redirect('/login');
}

function toErrorMessage(err: unknown): string {
  if (err instanceof AdminApiError) return err.message;
  if (err instanceof Error) return err.message;
  return 'Unexpected error occurred';
}

function revalidateAll(groupId?: string): void {
  revalidatePath('/');
  revalidatePath('/groups');
  revalidatePath('/logs');
  if (groupId) {
    revalidatePath(`/groups/${groupId}`);
  }
}

export async function createGroupAction(input: {
  name: string;
  slug?: string;
  description?: string;
}): Promise<ActionResult<ConfigGroup>> {
  try {
    const body: Record<string, string> = { name: input.name.trim() };
    if (input.slug?.trim()) body.slug = input.slug.trim();
    if (input.description !== undefined) body.description = input.description.trim();

    const data = await adminFetch<ConfigGroup>('/v1/groups', {
      method: 'POST',
      body: JSON.stringify(body),
    });
    revalidateAll(data.id);
    return { ok: true, data };
  } catch (err) {
    return { ok: false, error: toErrorMessage(err) };
  }
}

export async function updateGroupAction(
  groupId: string,
  input: { name?: string; slug?: string; description?: string }
): Promise<ActionResult<ConfigGroup>> {
  try {
    const body: Record<string, string> = {};
    if (input.name !== undefined) body.name = input.name.trim();
    if (input.slug !== undefined && input.slug.trim()) body.slug = input.slug.trim();
    if (input.description !== undefined) body.description = input.description.trim();

    const data = await adminFetch<ConfigGroup>(
      `/v1/groups/${encodeURIComponent(groupId)}`,
      {
        method: 'PATCH',
        body: JSON.stringify(body),
      }
    );
    revalidateAll(groupId);
    return { ok: true, data };
  } catch (err) {
    return { ok: false, error: toErrorMessage(err) };
  }
}

export async function softDeleteGroupAction(
  groupId: string
): Promise<ActionResult<{ group: ConfigGroup; deletedConfigsCount: number }>> {
  try {
    const data = await adminFetch<{ group: ConfigGroup; deletedConfigsCount: number }>(
      `/v1/groups/${encodeURIComponent(groupId)}`,
      { method: 'DELETE' }
    );
    revalidateAll(groupId);
    return { ok: true, data };
  } catch (err) {
    return { ok: false, error: toErrorMessage(err) };
  }
}

export async function restoreGroupAction(
  groupId: string
): Promise<ActionResult<ConfigGroup>> {
  try {
    const data = await adminFetch<ConfigGroup>(
      `/v1/groups/${encodeURIComponent(groupId)}/restore`,
      { method: 'POST' }
    );
    revalidateAll(groupId);
    return { ok: true, data };
  } catch (err) {
    return { ok: false, error: toErrorMessage(err) };
  }
}

export async function createConfigAction(
  groupId: string,
  input: {
    key: string;
    value: ConfigValue;
    defaultValue: ConfigValue;
    description?: string;
    isSecret?: boolean;
  }
): Promise<ActionResult<ConfigEntry>> {
  try {
    const data = await adminFetch<ConfigEntry>(
      `/v1/groups/${encodeURIComponent(groupId)}/configs`,
      {
        method: 'POST',
        body: JSON.stringify({
          key: input.key.trim(),
          value: input.value,
          defaultValue: input.defaultValue,
          description: input.description?.trim() ?? '',
          isSecret: Boolean(input.isSecret),
        }),
      }
    );
    revalidateAll(groupId);
    return { ok: true, data };
  } catch (err) {
    return { ok: false, error: toErrorMessage(err) };
  }
}

export async function updateConfigAction(
  groupId: string,
  configId: string,
  input: {
    key?: string;
    value?: ConfigValue;
    defaultValue?: ConfigValue;
    description?: string;
    isSecret?: boolean;
  }
): Promise<ActionResult<ConfigEntry>> {
  try {
    const data = await adminFetch<ConfigEntry>(
      `/v1/groups/${encodeURIComponent(groupId)}/configs/${encodeURIComponent(configId)}`,
      {
        method: 'PATCH',
        body: JSON.stringify({
          ...(input.key !== undefined ? { key: input.key.trim() } : {}),
          ...(input.value !== undefined ? { value: input.value } : {}),
          ...(input.defaultValue !== undefined ? { defaultValue: input.defaultValue } : {}),
          ...(input.description !== undefined ? { description: input.description.trim() } : {}),
          ...(input.isSecret !== undefined ? { isSecret: input.isSecret } : {}),
        }),
      }
    );
    revalidateAll(groupId);
    return { ok: true, data };
  } catch (err) {
    return { ok: false, error: toErrorMessage(err) };
  }
}

export async function softDeleteConfigAction(
  groupId: string,
  configId: string
): Promise<ActionResult<ConfigEntry>> {
  try {
    const data = await adminFetch<ConfigEntry>(
      `/v1/groups/${encodeURIComponent(groupId)}/configs/${encodeURIComponent(configId)}`,
      { method: 'DELETE' }
    );
    revalidateAll(groupId);
    return { ok: true, data };
  } catch (err) {
    return { ok: false, error: toErrorMessage(err) };
  }
}

export async function restoreConfigAction(
  groupId: string,
  configId: string
): Promise<ActionResult<ConfigEntry>> {
  try {
    const data = await adminFetch<ConfigEntry>(
      `/v1/groups/${encodeURIComponent(groupId)}/configs/${encodeURIComponent(configId)}/restore`,
      { method: 'POST' }
    );
    revalidateAll(groupId);
    return { ok: true, data };
  } catch (err) {
    return { ok: false, error: toErrorMessage(err) };
  }
}

// ---------------- Auth Users & Microservice Accounts (admin@admin.com) ----------------

function revalidateUsers(): void {
  revalidatePath('/');
  revalidatePath('/users');
}

export async function registerAccountAction(input: {
  name: string;
  email: string;
  password: string;
  role: 'user' | 'service';
  serviceUrl?: string;
}): Promise<ActionResult<AuthUserRecord>> {
  try {
    const body: Record<string, string | null> = {
      name: input.name.trim(),
      email: input.email.trim(),
      password: input.password,
      role: input.role,
    };
    if (input.role === 'service') {
      body.serviceUrl = input.serviceUrl?.trim() ? input.serviceUrl.trim() : null;
    }

    const result = await authFetch<{ user: AuthUserRecord }>('/v1/auth/register', {
      method: 'POST',
      body: JSON.stringify(body),
    });
    revalidateUsers();
    return { ok: true, data: result.user };
  } catch (err) {
    return { ok: false, error: toErrorMessage(err) };
  }
}

export async function updateAccountAction(
  userId: string,
  input: {
    name?: string;
    email?: string;
    password?: string;
    serviceUrl?: string | null;
  }
): Promise<ActionResult<AuthUserRecord>> {
  try {
    const body: Record<string, string | null> = {};
    if (input.name !== undefined) body.name = input.name.trim();
    if (input.email !== undefined) body.email = input.email.trim();
    if (input.password !== undefined && input.password !== '') {
      body.password = input.password;
    }
    if (input.serviceUrl !== undefined) {
      body.serviceUrl = input.serviceUrl?.trim() ? input.serviceUrl.trim() : null;
    }

    const user = await authFetch<AuthUserRecord>(
      `/v1/auth/users/${encodeURIComponent(userId)}`,
      {
        method: 'PATCH',
        body: JSON.stringify(body),
      }
    );
    revalidateUsers();
    return { ok: true, data: user };
  } catch (err) {
    return { ok: false, error: toErrorMessage(err) };
  }
}

export async function softDeleteUserAction(
  userId: string
): Promise<ActionResult<AuthUserRecord>> {
  try {
    const user = await authFetch<AuthUserRecord>(
      `/v1/auth/users/${encodeURIComponent(userId)}`,
      { method: 'DELETE' }
    );
    revalidateUsers();
    return { ok: true, data: user };
  } catch (err) {
    return { ok: false, error: toErrorMessage(err) };
  }
}

export async function restoreUserAction(
  userId: string
): Promise<ActionResult<AuthUserRecord>> {
  try {
    const user = await authFetch<AuthUserRecord>(
      `/v1/auth/users/${encodeURIComponent(userId)}/restore`,
      { method: 'POST' }
    );
    revalidateUsers();
    return { ok: true, data: user };
  } catch (err) {
    return { ok: false, error: toErrorMessage(err) };
  }
}

export async function updateServiceStatusAction(
  serviceId: string,
  status: AccountStatus
): Promise<ActionResult<AuthUserRecord>> {
  try {
    const service = await authFetch<AuthUserRecord>(
      `/v1/auth/services/${encodeURIComponent(serviceId)}/status`,
      {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      }
    );
    revalidateUsers();
    return { ok: true, data: service };
  } catch (err) {
    return { ok: false, error: toErrorMessage(err) };
  }
}


export interface BulkConfigItem {
  key: string;
  value: ConfigValue;
  isSecret: boolean;
}

export interface BulkConfigResult {
  created: string[];
  updated: string[];
  failed: { key: string; error: string }[];
}

/**
 * Paste-to-add: creates each key in the group, or updates it when it already exists
 * (restoring it first if it was soft-deleted). One failing key does not stop the rest.
 */
export async function bulkUpsertConfigsAction(
  groupId: string,
  items: BulkConfigItem[]
): Promise<ActionResult<BulkConfigResult>> {
  if (items.length === 0) return { ok: false, error: 'Nothing to add' };
  if (items.length > 200) return { ok: false, error: 'Too many keys at once (max 200)' };

  const result: BulkConfigResult = { created: [], updated: [], failed: [] };
  const base = `/v1/groups/${encodeURIComponent(groupId)}/configs`;

  try {
    const existing = new Map(
      (await fetchConfigs(groupId, { includeDeleted: true })).map((e) => [e.key, e])
    );

    for (const item of items) {
      const key = item.key.trim();
      try {
        const current = existing.get(key);
        if (!current) {
          await adminFetch<ConfigEntry>(base, {
            method: 'POST',
            body: JSON.stringify({ key, value: item.value, isSecret: item.isSecret }),
          });
          result.created.push(key);
          continue;
        }
        const entryUrl = `${base}/${encodeURIComponent(current.id)}`;
        if (current.isDeleted) {
          await adminFetch<ConfigEntry>(`${entryUrl}/restore`, { method: 'POST' });
        }
        await adminFetch<ConfigEntry>(entryUrl, {
          method: 'PATCH',
          body: JSON.stringify({ value: item.value, isSecret: item.isSecret }),
        });
        result.updated.push(key);
      } catch (err) {
        result.failed.push({ key, error: toErrorMessage(err) });
      }
    }

    revalidateAll(groupId);
    return { ok: true, data: result };
  } catch (err) {
    return { ok: false, error: toErrorMessage(err) };
  }
}
