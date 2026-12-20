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

export interface PastedConfigItem {
  key: string;
  value: ConfigValue;
}

const SECRET_KEY_PATTERN = /(SECRET|TOKEN|PASSWORD|PASSWD|PRIVATE|ACCESS_KEY|API_KEY|_KEY$|^KEY$|CREDENTIAL|DATABASE_URL)/i;

/** Guess whether a pasted key should be masked in the UI and redacted in audit logs. */
export function looksSecret(key: string): boolean {
  return SECRET_KEY_PATTERN.test(key);
}

function unquote(raw: string): string {
  const v = raw.trim();
  const quote = v[0];
  if ((quote === '"' || quote === "'") && v.length >= 2 && v.endsWith(quote)) {
    return v.slice(1, -1);
  }
  // Unquoted: strip an inline comment that starts after whitespace (KEY=value # note).
  return v.replace(/\s+#.*$/, '');
}

/**
 * Parse pasted config text. Accepts a JSON object, or one entry per line as
 * `KEY=value`, `KEY: value`, `export KEY=value` (.env style). Blank lines and `#` comments are skipped.
 * Later duplicates win. Values from text lines stay strings; JSON keeps its native types.
 */
export function parsePastedConfig(text: string): { items: PastedConfigItem[]; errors: string[] } {
  const errors: string[] = [];
  const byKey = new Map<string, ConfigValue>();
  const input = text.trim();
  if (!input) return { items: [], errors: [] };

  if (input.startsWith('{')) {
    try {
      const parsed: unknown = JSON.parse(input);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        for (const [k, v] of Object.entries(parsed as Record<string, ConfigValue>)) {
          if (k.trim()) byKey.set(k.trim(), v);
        }
        return { items: [...byKey].map(([key, value]) => ({ key, value })), errors };
      }
    } catch {
      // Not valid JSON: fall through and treat it as lines.
    }
  }

  input.split(/\r?\n/).forEach((rawLine, index) => {
    const line = rawLine.trim().replace(/^export\s+/, '');
    if (!line || line.startsWith('#')) return;

    const eq = line.indexOf('=');
    const colon = line.search(/:\s/);
    const sep = eq === -1 ? colon : colon === -1 ? eq : Math.min(eq, colon);
    if (sep <= 0) {
      errors.push(`Line ${index + 1}: expected KEY=value`);
      return;
    }

    const key = line.slice(0, sep).trim().replace(/^["']|["']$/g, '');
    if (!/^[A-Za-z_][A-Za-z0-9_.\-]*$/.test(key)) {
      errors.push(`Line ${index + 1}: invalid key "${key.slice(0, 40)}"`);
      return;
    }
    byKey.set(key, unquote(line.slice(sep + 1)));
  });

  return { items: [...byKey].map(([key, value]) => ({ key, value })), errors };
}
