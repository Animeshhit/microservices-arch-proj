import type { AuthUser as AuthUserModel } from '../../generated/prisma/client.js';

export type UserRole = 'admin' | 'user' | 'service';
export type AccountStatus = 'active' | 'inactive' | 'disabled';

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

export function sanitizeUser(row: AuthUserModel): AuthUser {
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    role: row.role as UserRole,
    status: (row.status as AccountStatus | null) ?? (row.isActive ? 'active' : 'disabled'),
    serviceUrl: row.serviceUrl ?? null,
    isActive: row.isActive,
    isDeleted: row.isDeleted,
    deletedAt: row.deletedAt ? row.deletedAt.toISOString() : null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}
