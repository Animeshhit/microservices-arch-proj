export type ConfigValue =
  | string
  | number
  | boolean
  | Record<string, unknown>
  | unknown[]
  | null;

export interface RemoteConfigGroup {
  id: string;
  name: string;
  slug: string;
  description: string;
  isDeleted: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface RemoteGroupConfigMap {
  group: RemoteConfigGroup;
  config: Record<string, ConfigValue>;
}

export interface ConfigManagerOptions {
  /**
   * Group name or slug in admin-service (typically the microservice name, e.g. "order-service").
   */
  group: string;
  /**
   * Optional explicit base URL of the config manager backend (admin-service).
   * Overrides CONFIG_MANAGER_URL, CONFIG_MANAGER_DEV_URL, CONFIG_MANAGER_PROD_URL, and ADMIN_SERVICE_URL.
   */
  baseUrl?: string;
  /**
   * Request timeout in milliseconds (default: 5000).
   */
  timeoutMs?: number;
  /**
   * Optional API key sent as `x-api-key` header (falls back to process.env.CONFIG_MANAGER_API_KEY).
   */
  apiKey?: string;
  /**
   * Optional JWT bearer token sent as `Authorization: Bearer <token>` header
   * (falls back to process.env.CONFIG_MANAGER_TOKEN).
   */
  token?: string;
  /**
   * Optional auth-service URL for automatic service-account login (POST /v1/auth/login).
   * Falls back to AUTH_SERVICE_URL / AUTH_SERVICE_PROD_URL / AUTH_SERVICE_DEV_URL (http://127.0.0.1:3003 in dev).
   */
  authServiceUrl?: string;
  /**
   * Service-account email for logging in to auth-service to obtain a JWT
   * (falls back to CONFIG_MANAGER_EMAIL or SERVICE_EMAIL).
   */
  email?: string;
  /**
   * Service-account password for logging in to auth-service to obtain a JWT
   * (falls back to CONFIG_MANAGER_PASSWORD or SERVICE_PASSWORD).
   */
  password?: string;
  /**
   * Additional HTTP headers sent with every config manager request.
   */
  headers?: Record<string, string>;
  /**
   * Optional in-memory cache TTL in milliseconds (default: 0, meaning loaded once until refresh()).
   */
  cacheTtlMs?: number;
}

export interface ConfigManagerLoadOptions {
  force?: boolean;
}

export interface ConfigManagerClient {
  readonly group: string;
  readonly baseUrl: string;
  isLoaded(): boolean;
  load(options?: ConfigManagerLoadOptions): Promise<Record<string, ConfigValue>>;
  refresh(): Promise<Record<string, ConfigValue>>;
  getToken(): string | null;
  getGroup(): RemoteConfigGroup | null;
  getAll(): Record<string, ConfigValue>;
  get<T extends ConfigValue = ConfigValue>(key: string, fallback?: T): T | undefined;
  require<T extends ConfigValue = ConfigValue>(key: string): T;
  getString(key: string, fallback?: string): string | undefined;
  getNumber(key: string, fallback?: number): number | undefined;
  getBoolean(key: string, fallback?: boolean): boolean | undefined;
  getDatabaseUrl(key?: string): string;
}

interface ApiEnvelope<T> {
  success: boolean;
  data?: T;
  error?: {
    code?: string;
    message?: string;
  };
}

function assertBackendRuntime(): void {
  if (typeof globalThis !== 'undefined' && 'window' in globalThis && (globalThis as { window?: unknown }).window !== undefined) {
    throw new Error('@app/core/config-manager is for backend microservices only and must not be used in frontend/browser code.');
  }
}

function stripTrailingSlash(url: string): string {
  return url.trim().replace(/\/+$/, '');
}

function normalizeSlug(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

/**
 * Resolves the admin-service / config-manager base URL for dev vs deployed environments:
 * 1. Explicit `options.baseUrl`
 * 2. `CONFIG_MANAGER_URL`
 * 3. `NODE_ENV === 'production'` -> `CONFIG_MANAGER_PROD_URL` or `ADMIN_SERVICE_URL` (throws if unset)
 * 4. Otherwise (development/test) -> `CONFIG_MANAGER_DEV_URL` or `ADMIN_SERVICE_URL` or `http://127.0.0.1:3002`
 */
export function resolveConfigManagerUrl(explicitUrl?: string): string {
  if (explicitUrl?.trim()) {
    return stripTrailingSlash(explicitUrl);
  }
  if (process.env.CONFIG_MANAGER_URL?.trim()) {
    return stripTrailingSlash(process.env.CONFIG_MANAGER_URL);
  }

  const isProd = process.env.NODE_ENV === 'production';
  if (isProd) {
    const prodUrl = process.env.CONFIG_MANAGER_PROD_URL?.trim() || process.env.ADMIN_SERVICE_URL?.trim();
    if (!prodUrl) {
      throw new Error(
        'Missing config manager URL in production. Set CONFIG_MANAGER_URL (or CONFIG_MANAGER_PROD_URL / ADMIN_SERVICE_URL).'
      );
    }
    return stripTrailingSlash(prodUrl);
  }

  const devUrl = process.env.CONFIG_MANAGER_DEV_URL?.trim() || process.env.ADMIN_SERVICE_URL?.trim();
  return stripTrailingSlash(devUrl || 'http://127.0.0.1:3002');
}

export function resolveAuthServiceUrl(explicitUrl?: string): string {
  if (explicitUrl?.trim()) {
    return stripTrailingSlash(explicitUrl);
  }
  if (process.env.AUTH_SERVICE_URL?.trim()) {
    return stripTrailingSlash(process.env.AUTH_SERVICE_URL);
  }

  const isProd = process.env.NODE_ENV === 'production';
  if (isProd) {
    const prodUrl = process.env.AUTH_SERVICE_PROD_URL?.trim();
    if (!prodUrl) {
      throw new Error(
        'Missing auth-service URL in production. Set AUTH_SERVICE_URL (or AUTH_SERVICE_PROD_URL).'
      );
    }
    return stripTrailingSlash(prodUrl);
  }

  const devUrl = process.env.AUTH_SERVICE_DEV_URL?.trim();
  return stripTrailingSlash(devUrl || 'http://127.0.0.1:3003');
}

export const DEFAULT_GLOBAL_CONFIG_GROUP = 'global config';

export function resolveGlobalConfigGroup(explicitGroup?: string): string {
  return (
    explicitGroup?.trim() ||
    process.env.GLOBAL_CONFIG_GROUP?.trim() ||
    DEFAULT_GLOBAL_CONFIG_GROUP
  );
}

export function createGlobalConfigManager(
  options: Omit<ConfigManagerOptions, 'group'> & { group?: string } = {}
): ConfigManagerClient {
  return createConfigManager({
    ...options,
    group: resolveGlobalConfigGroup(options.group),
  });
}

export function createConfigManager(options: ConfigManagerOptions): ConfigManagerClient {
  assertBackendRuntime();

  const groupName = options.group.trim();
  if (!groupName) {
    throw new Error('ConfigManager requires a non-empty group name (e.g. your service name).');
  }

  const baseUrl = resolveConfigManagerUrl(options.baseUrl);
  const timeoutMs = options.timeoutMs ?? 5_000;
  const cacheTtlMs = options.cacheTtlMs ?? 0;
  const apiKey = options.apiKey ?? process.env.CONFIG_MANAGER_API_KEY;
  const email = (
    options.email ??
    process.env.CONFIG_MANAGER_EMAIL ??
    process.env.SERVICE_EMAIL
  )?.trim();
  const password =
    options.password ??
    process.env.CONFIG_MANAGER_PASSWORD ??
    process.env.SERVICE_PASSWORD;
  const hasCredentials = Boolean(email && password);
  const baseHeaders = options.headers ?? {};

  let activeToken: string | null = (options.token ?? process.env.CONFIG_MANAGER_TOKEN)?.trim() || null;
  let loaded = false;
  let loadedAt = 0;
  let currentGroup: RemoteConfigGroup | null = null;
  let values: Record<string, ConfigValue> = {};

  async function loginForToken(): Promise<string> {
    if (!email || !password) {
      throw new Error(
        `Missing service credentials for config manager group "${groupName}". Set SERVICE_EMAIL and SERVICE_PASSWORD (or CONFIG_MANAGER_EMAIL / CONFIG_MANAGER_PASSWORD).`
      );
    }
    const authUrl = `${resolveAuthServiceUrl(options.authServiceUrl)}/v1/auth/login`;
    let response: Response;
    try {
      response = await fetch(authUrl, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          accept: 'application/json',
        },
        body: JSON.stringify({ email, password }),
        signal: AbortSignal.timeout(timeoutMs),
      });
    } catch (err) {
      const reason = err instanceof Error ? err.message : String(err);
      throw new Error(`Failed to reach auth-service at ${authUrl}: ${reason}`);
    }

    const payload = (await response.json().catch(() => null)) as ApiEnvelope<{
      token?: string;
    }> | null;

    if (!response.ok || !payload?.success || !payload.data?.token) {
      const msg = payload?.error?.message ?? `HTTP ${response.status}`;
      throw new Error(`Service login failed for "${email}": ${msg}`);
    }

    activeToken = payload.data.token;
    return activeToken;
  }

  async function requestJson<T>(path: string, retried = false): Promise<T> {
    if (!activeToken && hasCredentials) {
      await loginForToken();
    }

    const url = `${baseUrl}${path}`;
    const headers: Record<string, string> = {
      accept: 'application/json',
      ...baseHeaders,
    };
    if (apiKey?.trim()) {
      headers['x-api-key'] = apiKey.trim();
    }
    if (activeToken) {
      headers.authorization = `Bearer ${activeToken}`;
    }

    let response: Response;
    try {
      response = await fetch(url, {
        method: 'GET',
        headers,
        signal: AbortSignal.timeout(timeoutMs),
      });
    } catch (err) {
      const reason = err instanceof Error ? err.message : String(err);
      throw new Error(`Failed to reach config manager at ${url}: ${reason}`);
    }

    // If token expired and service credentials are available, re-login once and retry.
    if (response.status === 401 && hasCredentials && !retried) {
      await loginForToken();
      return requestJson<T>(path, true);
    }

    const payload = (await response.json().catch(() => null)) as ApiEnvelope<T> | null;
    if (!response.ok) {
      const msg = payload?.error?.message ?? `HTTP ${response.status}`;
      throw new Error(`Config manager request failed (${path}): ${msg}`);
    }

    if (payload && typeof payload === 'object' && payload.success === true && 'data' in payload) {
      return payload.data as T;
    }

    throw new Error(`Unexpected response format from config manager (${path})`);
  }

  function ensureLoaded(): void {
    if (!loaded) {
      throw new Error(
        `ConfigManager for group "${groupName}" has not been loaded yet. Call await configManager.load() first.`
      );
    }
  }

  async function load(loadOptions: ConfigManagerLoadOptions = {}): Promise<Record<string, ConfigValue>> {
    const force = loadOptions.force ?? false;
    if (!force && loaded) {
      const isFresh = cacheTtlMs <= 0 || Date.now() - loadedAt < cacheTtlMs;
      if (isFresh) {
        return { ...values };
      }
    }

    const targetSlug = normalizeSlug(groupName);
    const targetNameLower = groupName.toLowerCase();

    const matchesGroup = (g: RemoteConfigGroup): boolean =>
      !g.isDeleted &&
      (g.slug === targetSlug || g.name.trim().toLowerCase() === targetNameLower);

    let groups = await requestJson<RemoteConfigGroup[]>(
      `/v1/groups?search=${encodeURIComponent(groupName)}`
    );
    let match = groups.find(matchesGroup);

    if (!match && targetSlug !== targetNameLower) {
      groups = await requestJson<RemoteConfigGroup[]>(
        `/v1/groups?search=${encodeURIComponent(targetSlug)}`
      );
      match = groups.find(matchesGroup);
    }

    if (!match) {
      throw new Error(
        `Config group "${groupName}" (slug "${targetSlug}") not found in config manager at ${baseUrl}`
      );
    }

    const mapped = await requestJson<RemoteGroupConfigMap>(
      `/v1/groups/${encodeURIComponent(match.id)}/map`
    );

    currentGroup = mapped.group;
    values = { ...mapped.config };
    loaded = true;
    loadedAt = Date.now();

    return { ...values };
  }

  return {
    group: groupName,
    baseUrl,

    isLoaded(): boolean {
      return loaded;
    },

    load,

    async refresh(): Promise<Record<string, ConfigValue>> {
      return load({ force: true });
    },

    getToken(): string | null {
      return activeToken;
    },

    getGroup(): RemoteConfigGroup | null {
      return currentGroup;
    },

    getAll(): Record<string, ConfigValue> {
      ensureLoaded();
      return { ...values };
    },

    get<T extends ConfigValue = ConfigValue>(key: string, fallback?: T): T | undefined {
      ensureLoaded();
      const val = values[key];
      if (val === undefined || val === null) {
        return fallback;
      }
      return val as T;
    },

    require<T extends ConfigValue = ConfigValue>(key: string): T {
      ensureLoaded();
      const val = values[key];
      if (val === undefined || val === null || (typeof val === 'string' && val.trim() === '')) {
        throw new Error(`Missing required config key "${key}" in group "${groupName}"`);
      }
      return val as T;
    },

    getString(key: string, fallback?: string): string | undefined {
      ensureLoaded();
      const val = values[key];
      if (val === undefined || val === null) {
        return fallback;
      }
      if (typeof val === 'string') {
        return val.trim() === '' ? fallback : val;
      }
      return String(val);
    },

    getNumber(key: string, fallback?: number): number | undefined {
      ensureLoaded();
      const val = values[key];
      if (val === undefined || val === null || val === '') {
        return fallback;
      }
      const parsed = typeof val === 'number' ? val : Number(val);
      if (!Number.isFinite(parsed)) {
        throw new Error(
          `Config key "${key}" in group "${groupName}" must be a valid number, received "${String(val)}"`
        );
      }
      return parsed;
    },

    getBoolean(key: string, fallback?: boolean): boolean | undefined {
      ensureLoaded();
      const val = values[key];
      if (val === undefined || val === null) {
        return fallback;
      }
      if (typeof val === 'boolean') {
        return val;
      }
      if (typeof val === 'string') {
        const normalized = val.trim().toLowerCase();
        if (normalized === 'true' || normalized === '1' || normalized === 'yes') return true;
        if (normalized === 'false' || normalized === '0' || normalized === 'no') return false;
      }
      throw new Error(
        `Config key "${key}" in group "${groupName}" must be a boolean, received "${String(val)}"`
      );
    },

    getDatabaseUrl(key = 'DATABASE_URL'): string {
      const value = this.require<ConfigValue>(key);
      if (typeof value !== 'string' || value.trim() === '') {
        throw new Error(
          `Config key "${key}" in group "${groupName}" must be a non-empty database connection string`
        );
      }
      return value.trim();
    },
  };
}
