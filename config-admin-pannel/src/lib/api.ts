import { getAuthServiceUrl, getAuthToken } from './auth';
import type {
  ApiFailure,
  ApiSuccess,
  ConfigEntry,
  ConfigGroup,
  GroupConfigMap,
  ListUsersResponse,
  LogAction,
  LogEntityType,
  PaginatedLogs,
  ServiceHealthResponse,
  ServicesHealthResponse,
  ServiceStatus,
  UserRole,
} from './types';

export function getAdminServiceUrl(): string {
  return (process.env.ADMIN_SERVICE_URL?.trim() || 'http://127.0.0.1:3002').replace(/\/+$/, '');
}

export class AdminApiError extends Error {
  public readonly status: number;
  public readonly code: string;

  constructor(message: string, status = 500, code = 'API_ERROR') {
    super(message);
    this.name = 'AdminApiError';
    this.status = status;
    this.code = code;
  }
}

export async function adminFetch<T>(
  path: string,
  init: RequestInit = {}
): Promise<T> {
  const url = `${getAdminServiceUrl()}${path}`;
  const headers = new Headers(init.headers);
  if (init.body !== undefined && !headers.has('content-type')) {
    headers.set('content-type', 'application/json');
  }
  if (!headers.has('authorization')) {
    const token = await getAuthToken();
    if (token) {
      headers.set('authorization', `Bearer ${token}`);
    }
  }

  let response: Response;
  try {
    response = await fetch(url, {
      ...init,
      headers,
      cache: 'no-store',
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : 'Unable to reach admin-service';
    throw new AdminApiError(
      `Cannot connect to admin-service at ${getAdminServiceUrl()} (${message})`,
      503,
      'SERVICE_UNREACHABLE'
    );
  }

  const rawText = await response.text();
  let parsed: unknown = null;
  if (rawText) {
    try {
      parsed = JSON.parse(rawText);
    } catch {
      parsed = null;
    }
  }

  if (!response.ok) {
    const failure = parsed as ApiFailure | null;
    const message =
      failure?.error?.message || `admin-service responded with HTTP ${response.status}`;
    const code = failure?.error?.code || 'API_ERROR';
    throw new AdminApiError(message, response.status, code);
  }

  const payload = parsed as ApiSuccess<T> | T;
  if (
    payload !== null &&
    typeof payload === 'object' &&
    'success' in payload &&
    (payload as ApiSuccess<T>).success === true &&
    'data' in payload
  ) {
    return (payload as ApiSuccess<T>).data;
  }
  return payload as T;
}

export async function getServiceStatus(): Promise<ServiceStatus> {
  const baseUrl = getAdminServiceUrl();
  try {
    const [healthRes, readyRes] = await Promise.all([
      fetch(`${baseUrl}/v1/health`, { cache: 'no-store', signal: AbortSignal.timeout(3000) }),
      fetch(`${baseUrl}/v1/ready`, { cache: 'no-store', signal: AbortSignal.timeout(3000) }),
    ]);

    const health = healthRes.ok ? ((await healthRes.json()) as ServiceHealthResponse) : null;
    const ready = (await readyRes.json().catch(() => null)) as ServiceHealthResponse | null;

    return {
      online: healthRes.ok,
      dbConnected: readyRes.ok && ready?.database === 'connected',
      baseUrl,
      uptime: health?.uptime,
      service: health?.service || 'admin-service',
      error: !readyRes.ok ? 'Database disconnected or readiness check failed' : undefined,
    };
  } catch (err) {
    return {
      online: false,
      dbConnected: false,
      baseUrl,
      error: err instanceof Error ? err.message : 'Service unreachable',
    };
  }
}

export async function fetchGroups(params?: {
  includeDeleted?: boolean;
  search?: string;
}): Promise<ConfigGroup[]> {
  const qs = new URLSearchParams();
  if (params?.includeDeleted) qs.set('includeDeleted', 'true');
  if (params?.search?.trim()) qs.set('search', params.search.trim());
  const suffix = qs.toString() ? `?${qs.toString()}` : '';
  return adminFetch<ConfigGroup[]>(`/v1/groups${suffix}`);
}

export async function fetchGroup(
  groupId: string,
  includeDeleted = false
): Promise<ConfigGroup> {
  const suffix = includeDeleted ? '?includeDeleted=true' : '';
  return adminFetch<ConfigGroup>(`/v1/groups/${encodeURIComponent(groupId)}${suffix}`);
}

export async function fetchConfigs(
  groupId: string,
  params?: { includeDeleted?: boolean; search?: string }
): Promise<ConfigEntry[]> {
  const qs = new URLSearchParams();
  if (params?.includeDeleted) qs.set('includeDeleted', 'true');
  if (params?.search?.trim()) qs.set('search', params.search.trim());
  const suffix = qs.toString() ? `?${qs.toString()}` : '';
  return adminFetch<ConfigEntry[]>(
    `/v1/groups/${encodeURIComponent(groupId)}/configs${suffix}`
  );
}

export async function fetchGroupMap(groupId: string): Promise<GroupConfigMap> {
  return adminFetch<GroupConfigMap>(`/v1/groups/${encodeURIComponent(groupId)}/map`);
}

export async function fetchLogs(params?: {
  groupId?: string;
  entityId?: string;
  entityType?: LogEntityType;
  action?: LogAction;
  page?: number;
  limit?: number;
}): Promise<PaginatedLogs> {
  const qs = new URLSearchParams();
  if (params?.groupId) qs.set('groupId', params.groupId);
  if (params?.entityId) qs.set('entityId', params.entityId);
  if (params?.entityType) qs.set('entityType', params.entityType);
  if (params?.action) qs.set('action', params.action);
  if (params?.page) qs.set('page', String(params.page));
  if (params?.limit) qs.set('limit', String(params.limit));
  const suffix = qs.toString() ? `?${qs.toString()}` : '';
  return adminFetch<PaginatedLogs>(`/v1/logs${suffix}`);
}

export async function fetchGroupLogs(
  groupId: string,
  params?: { page?: number; limit?: number; action?: LogAction; entityType?: LogEntityType }
): Promise<PaginatedLogs> {
  const qs = new URLSearchParams();
  if (params?.page) qs.set('page', String(params.page));
  if (params?.limit) qs.set('limit', String(params.limit));
  if (params?.action) qs.set('action', params.action);
  if (params?.entityType) qs.set('entityType', params.entityType);
  const suffix = qs.toString() ? `?${qs.toString()}` : '';
  return adminFetch<PaginatedLogs>(
    `/v1/groups/${encodeURIComponent(groupId)}/logs${suffix}`
  );
}

export async function authFetch<T>(
  path: string,
  init: RequestInit = {}
): Promise<T> {
  const baseUrl = getAuthServiceUrl();
  const url = `${baseUrl}${path}`;
  const headers = new Headers(init.headers);
  if (init.body !== undefined && !headers.has('content-type')) {
    headers.set('content-type', 'application/json');
  }
  if (!headers.has('authorization')) {
    const token = await getAuthToken();
    if (token) {
      headers.set('authorization', `Bearer ${token}`);
    }
  }

  let response: Response;
  try {
    response = await fetch(url, {
      ...init,
      headers,
      cache: 'no-store',
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : 'Unable to reach auth-service';
    throw new AdminApiError(
      `Cannot connect to auth-service at ${baseUrl} (${message})`,
      503,
      'SERVICE_UNREACHABLE'
    );
  }

  const rawText = await response.text();
  let parsed: unknown = null;
  if (rawText) {
    try {
      parsed = JSON.parse(rawText);
    } catch {
      parsed = null;
    }
  }

  if (!response.ok) {
    const failure = parsed as ApiFailure | null;
    const message =
      failure?.error?.message || `auth-service responded with HTTP ${response.status}`;
    const code = failure?.error?.code || 'API_ERROR';
    throw new AdminApiError(message, response.status, code);
  }

  const payload = parsed as ApiSuccess<T> | T;
  if (
    payload !== null &&
    typeof payload === 'object' &&
    'success' in payload &&
    (payload as ApiSuccess<T>).success === true &&
    'data' in payload
  ) {
    return (payload as ApiSuccess<T>).data;
  }
  return payload as T;
}

export async function fetchUsersAndServices(params?: {
  role?: UserRole;
  includeDeleted?: boolean;
  search?: string;
}): Promise<ListUsersResponse> {
  const qs = new URLSearchParams();
  if (params?.role) qs.set('role', params.role);
  if (params?.includeDeleted) qs.set('includeDeleted', 'true');
  if (params?.search?.trim()) qs.set('search', params.search.trim());
  const suffix = qs.toString() ? `?${qs.toString()}` : '';
  return authFetch<ListUsersResponse>(`/v1/auth/users${suffix}`);
}

export async function fetchServicesHealth(): Promise<ServicesHealthResponse> {
  return authFetch<ServicesHealthResponse>('/v1/auth/services/health');
}

