import type { ConfigValue } from './types';

export type ValueKind = 'string' | 'number' | 'boolean' | 'json' | 'null';

export function detectValueKind(value: ConfigValue): ValueKind {
  if (value === null || value === undefined) return 'null';
  if (typeof value === 'boolean') return 'boolean';
  if (typeof value === 'number') return 'number';
  if (typeof value === 'object') return 'json';
  return 'string';
}

export function valueToInputString(value: ConfigValue): string {
  if (value === null || value === undefined) return '';
  if (typeof value === 'object') return JSON.stringify(value, null, 2);
  return String(value);
}

export function parseTypedValue(
  raw: string,
  kind: ValueKind
): { ok: true; value: ConfigValue } | { ok: false; error: string } {
  if (kind === 'null') {
    return { ok: true, value: null };
  }
  if (kind === 'string') {
    return { ok: true, value: raw };
  }
  if (kind === 'number') {
    const trimmed = raw.trim();
    if (!trimmed) return { ok: false, error: 'Enter a valid number' };
    const parsed = Number(trimmed);
    if (!Number.isFinite(parsed)) {
      return { ok: false, error: `"${trimmed}" is not a valid number` };
    }
    return { ok: true, value: parsed };
  }
  if (kind === 'boolean') {
    const normalized = raw.trim().toLowerCase();
    if (normalized === 'true' || normalized === '1') return { ok: true, value: true };
    if (normalized === 'false' || normalized === '0') return { ok: true, value: false };
    return { ok: false, error: 'Choose true or false' };
  }
  try {
    const parsed = JSON.parse(raw);
    if (parsed !== null && typeof parsed === 'object') {
      return { ok: true, value: parsed as Record<string, unknown> | unknown[] };
    }
    return { ok: false, error: 'JSON value must be an object or array' };
  } catch {
    return { ok: false, error: 'Invalid JSON syntax' };
  }
}

export function formatValuePreview(value: ConfigValue): string {
  if (value === null || value === undefined) return 'null';
  if (typeof value === 'string') return value;
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  return JSON.stringify(value);
}

export function formatDateTime(iso: string | null): string {
  if (!iso) return '—';
  try {
    return new Intl.DateTimeFormat('en-US', {
      month: 'short',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

/** Prefer the actor's display name, fall back to email, then an em dash. */
export function formatActor(name?: string | null, email?: string | null): string {
  return name?.trim() || email?.trim() || '—';
}

export function formatUptime(seconds?: number): string {
  if (seconds === undefined || !Number.isFinite(seconds)) return '—';
  const s = Math.floor(seconds);
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m ${s % 60}s`;
  const h = Math.floor(m / 60);
  return `${h}h ${m % 60}m`;
}

export function mapToDotEnv(config: Record<string, ConfigValue>): string {
  return Object.entries(config)
    .map(([key, value]) => {
      if (value === null || value === undefined) return `${key}=`;
      if (typeof value === 'object') {
        return `${key}='${JSON.stringify(value)}'`;
      }
      const str = String(value);
      if (/[\s#"'=]/.test(str)) {
        return `${key}=${JSON.stringify(str)}`;
      }
      return `${key}=${str}`;
    })
    .join('\n');
}
