export type UserRole = 'admin' | 'user' | 'service';
export type AccountStatus = 'active' | 'inactive' | 'disabled';

export interface AuthUserRow {
  id: string;
  name: string;
  email: string;
  password_hash: string;
  role: UserRole;
  status: AccountStatus;
  service_url: string | null;
  is_active: boolean;
  is_deleted: boolean;
  deleted_at: Date | null;
  created_at: Date;
  updated_at: Date;
}

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  status: AccountStatus;
  serviceUrl: string | null;
  isActive: boolean;
  isDeleted: boolean;
  deletedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface AuthTokenPayload {
  sub: string;
  email: string;
  name: string;
  role: UserRole;
}

export interface AuthResult {
  user: AuthUser;
  token: string;
  expiresIn: string;
}

export interface RegisterInput {
  name: string;
  email: string;
  password: string;
  role?: 'user' | 'service';
  serviceUrl?: string | null;
}

export interface LoginInput {
  email: string;
  password: string;
}

export interface UpdateUserInput {
  name?: string;
  email?: string;
  password?: string;
  serviceUrl?: string | null;
}

export interface UpdateServiceStatusInput {
  status: AccountStatus;
}

export interface ListUsersQuery {
  role?: UserRole;
  includeDeleted?: boolean;
  search?: string;
}

export interface UsersSummary {
  totalUsers: number;
  activeUsers: number;
  deletedUsers: number;
  totalServices: number;
  activeServices: number;
  inactiveServices: number;
}

export interface ListUsersResult {
  items: AuthUser[];
  summary: UsersSummary;
}

export interface ServiceHealthItem {
  name: string;
  url: string;
  source: 'builtin' | 'registered';
  online: boolean;
  dbConnected: boolean;
  uptime?: number;
  statusLabel: string;
  error?: string;
}

export interface ServicesHealthResult {
  totalServices: number;
  onlineServices: number;
  dbConnectedServices: number;
  authDbConnected: boolean;
  checkedAt: string;
  services: ServiceHealthItem[];
}

export function sanitizeUser(row: AuthUserRow): AuthUser {
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    role: row.role,
    status: row.status ?? (row.is_active ? 'active' : 'disabled'),
    serviceUrl: row.service_url ?? null,
    isActive: row.is_active,
    isDeleted: Boolean(row.is_deleted),
    deletedAt:
      row.deleted_at instanceof Date
        ? row.deleted_at.toISOString()
        : row.deleted_at
          ? String(row.deleted_at)
          : null,
    createdAt: row.created_at instanceof Date ? row.created_at.toISOString() : String(row.created_at),
    updatedAt: row.updated_at instanceof Date ? row.updated_at.toISOString() : String(row.updated_at),
  };
}
