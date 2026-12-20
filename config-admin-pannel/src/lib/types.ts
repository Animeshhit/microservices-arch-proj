export type ConfigValue =
  | string
  | number
  | boolean
  | Record<string, unknown>
  | unknown[]
  | null;

export type LogEntityType = 'group' | 'config';
export type LogAction = 'create' | 'update' | 'soft_delete' | 'restore';

export interface ConfigGroup {
  id: string;
  name: string;
  slug: string;
  description: string;
  isDeleted: boolean;
  deletedAt: string | null;
  deletedBy: string | null;
  createdAt: string;
  updatedAt: string;
  createdBy: string | null;
  updatedBy: string | null;
}

export interface ConfigEntry {
  id: string;
  groupId: string;
  key: string;
  value: ConfigValue;
  defaultValue: ConfigValue;
  effectiveValue: ConfigValue;
  description: string;
  isSecret: boolean;
  isDeleted: boolean;
  deletedAt: string | null;
  deletedBy: string | null;
  createdAt: string;
  updatedAt: string;
  createdBy: string | null;
  updatedBy: string | null;
}

export interface ConfigLogChanges {
  before: Record<string, unknown> | null;
  after: Record<string, unknown> | null;
}

export interface ConfigLog {
  id: string;
  entityType: LogEntityType;
  entityId: string;
  groupId: string;
  configKey: string | null;
  action: LogAction;
  changes: ConfigLogChanges;
  updatedBy: string | null;
  updatedAt: string;
}

export interface PaginatedLogs {
  items: ConfigLog[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface GroupConfigMap {
  group: ConfigGroup;
  config: Record<string, ConfigValue>;
  entries: ConfigEntry[];
}

export interface ServiceHealthResponse {
  status: 'ok' | 'degraded';
  service: string;
  uptime?: number;
  timestamp?: string;
  database?: 'connected' | 'disconnected';
}

export interface ApiSuccess<T> {
  success: true;
  data: T;
}

export interface ApiFailure {
  success: false;
  error: {
    code: string;
    message: string;
    details?: unknown;
  };
}

export interface ActionResult<T = void> {
  ok: boolean;
  data?: T;
  error?: string;
}

export interface ServiceStatus {
  online: boolean;
  dbConnected: boolean;
  baseUrl: string;
  uptime?: number;
  service?: string;
  error?: string;
}

export interface SessionUser {
  sub: string;
  email: string;
  name: string;
  role: string;
}

export interface AuthUserRecord {
  id: string;
  email: string;
  name: string;
  role: string;
}

export interface LoginResponse {
  user: AuthUserRecord;
  token: string;
  expiresIn: string;
}
