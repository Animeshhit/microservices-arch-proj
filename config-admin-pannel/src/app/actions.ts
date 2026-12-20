'use server';

import { revalidatePath } from 'next/cache';
import { adminFetch, AdminApiError } from '@/lib/api';
import type {
  ActionResult,
  ConfigEntry,
  ConfigGroup,
  ConfigValue,
} from '@/lib/types';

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
