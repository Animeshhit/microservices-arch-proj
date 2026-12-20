import type { PostgresClient } from '@app/core/db';
import {
  BadRequestError,
  ConflictError,
  ForbiddenError,
  NotFoundError,
  UnauthorizedError,
} from '@app/core/errors';
import { type JwtConfig, signAccessToken, verifyAccessToken } from './jwt.js';
import { hashPassword, verifyPassword } from './password.js';
import {
  type AccountStatus,
  type AuthResult,
  type AuthTokenPayload,
  type AuthUser,
  type AuthUserRow,
  type ListUsersQuery,
  type ListUsersResult,
  type LoginInput,
  type RegisterInput,
  type ServiceHealthItem,
  type ServicesHealthResult,
  type UpdateUserInput,
  type UsersSummary,
  sanitizeUser,
} from './types.js';

export interface BuiltinServiceTarget {
  name: string;
  url: string;
}

export interface AuthServiceOptions {
  db: PostgresClient;
  jwt: JwtConfig;
  saltRounds?: number;
  adminEmail?: string;
  builtinServices?: BuiltinServiceTarget[];
}

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const SELECT_USER_COLUMNS =
  'id, name, email, password_hash, role, status, service_url, is_active, is_deleted, deleted_at, created_at, updated_at';

function normalizeEmail(raw: string): string {
  const email = raw.trim().toLowerCase();
  if (!EMAIL_PATTERN.test(email)) {
    throw new BadRequestError('Please provide a valid email address');
  }
  return email;
}

function normalizeServiceUrl(raw: string | null | undefined): string | null {
  if (raw === undefined || raw === null) return null;
  const trimmed = raw.trim().replace(/\/+$/, '');
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      throw new BadRequestError('Service URL must start with http:// or https://');
    }
    return parsed.origin + parsed.pathname.replace(/\/+$/, '');
  } catch (err) {
    if (err instanceof BadRequestError) throw err;
    throw new BadRequestError('Please provide a valid service URL');
  }
}

interface HealthProbePayload {
  status?: string;
  uptime?: number;
  database?: string;
}

async function probeServiceEndpoint(
  name: string,
  url: string,
  source: 'builtin' | 'registered'
): Promise<ServiceHealthItem> {
  const cleanUrl = url.replace(/\/+$/, '');
  try {
    const [healthRes, readyRes] = await Promise.all([
      fetch(`${cleanUrl}/v1/health`, {
        method: 'GET',
        headers: { accept: 'application/json' },
        signal: AbortSignal.timeout(2500),
      }),
      fetch(`${cleanUrl}/v1/ready`, {
        method: 'GET',
        headers: { accept: 'application/json' },
        signal: AbortSignal.timeout(2500),
      }).catch(() => null),
    ]);

    const health = healthRes.ok
      ? ((await healthRes.json().catch(() => null)) as HealthProbePayload | null)
      : null;
    const ready = readyRes
      ? ((await readyRes.json().catch(() => null)) as HealthProbePayload | null)
      : null;

    const online = healthRes.ok;
    const dbConnected = Boolean(readyRes?.ok && ready?.database === 'connected');

    return {
      name,
      url: cleanUrl,
      source,
      online,
      dbConnected,
      uptime: typeof health?.uptime === 'number' ? health.uptime : undefined,
      statusLabel: online ? (dbConnected ? 'healthy' : 'degraded') : 'offline',
      error: !online
        ? `Health endpoint returned HTTP ${healthRes.status}`
        : !dbConnected
          ? 'Database disconnected or readiness check failed'
          : undefined,
    };
  } catch (err) {
    return {
      name,
      url: cleanUrl,
      source,
      online: false,
      dbConnected: false,
      statusLabel: 'offline',
      error: err instanceof Error ? err.message : 'Service unreachable',
    };
  }
}

export class AuthService {
  private readonly db: PostgresClient;
  private readonly jwt: JwtConfig;
  private readonly saltRounds: number;
  private readonly adminEmail: string;
  private readonly builtinServices: BuiltinServiceTarget[];

  constructor(options: AuthServiceOptions) {
    this.db = options.db;
    this.jwt = options.jwt;
    this.saltRounds = options.saltRounds ?? 10;
    this.adminEmail = (options.adminEmail ?? 'admin@admin.com').trim().toLowerCase();
    this.builtinServices = options.builtinServices ?? [];
  }

  public getAdminEmail(): string {
    return this.adminEmail;
  }

  public async register(input: RegisterInput): Promise<AuthResult> {
    const name = input.name.trim();
    if (!name) {
      throw new BadRequestError('Name is required');
    }
    const email = normalizeEmail(input.email);
    if (!input.password || input.password.length < 6) {
      throw new BadRequestError('Password must be at least 6 characters long');
    }

    const role = input.role === 'service' ? 'service' : 'user';
    const serviceUrl = role === 'service' ? normalizeServiceUrl(input.serviceUrl) : null;

    const existing = await this.db.query<{ id: string }>(
      'SELECT id FROM auth_users WHERE LOWER(email) = $1 LIMIT 1',
      [email]
    );
    if (existing.rows.length > 0) {
      throw new ConflictError('An account with this email already exists');
    }

    const passwordHash = await hashPassword(input.password, this.saltRounds);

    try {
      const result = await this.db.query<AuthUserRow>(
        `INSERT INTO auth_users (name, email, password_hash, role, status, service_url, is_active, is_deleted)
         VALUES ($1, $2, $3, $4, 'active', $5, TRUE, FALSE)
         RETURNING ${SELECT_USER_COLUMNS}`,
        [name, email, passwordHash, role, serviceUrl]
      );

      const user = sanitizeUser(result.rows[0]!);
      const token = signAccessToken(user, this.jwt);
      return { user, token, expiresIn: this.jwt.expiresIn };
    } catch (err) {
      const pgCode =
        err && typeof err === 'object' && 'code' in err ? String(err.code) : undefined;
      if (pgCode === '23505') {
        throw new ConflictError('An account with this email already exists');
      }
      throw err;
    }
  }

  public async login(input: LoginInput): Promise<AuthResult> {
    const email = normalizeEmail(input.email);
    if (!input.password) {
      throw new BadRequestError('Password is required');
    }

    const result = await this.db.query<AuthUserRow>(
      `SELECT ${SELECT_USER_COLUMNS}
       FROM auth_users
       WHERE LOWER(email) = $1
       LIMIT 1`,
      [email]
    );

    const row = result.rows[0];
    if (!row) {
      throw new UnauthorizedError('Invalid email or password');
    }

    const valid = await verifyPassword(input.password, row.password_hash);
    if (!valid) {
      throw new UnauthorizedError('Invalid email or password');
    }

    if (row.is_deleted) {
      throw new UnauthorizedError('Account has been deleted');
    }

    if (!row.is_active || row.status !== 'active') {
      const label = row.role === 'service' ? `Service status is ${row.status}` : 'Account is disabled';
      throw new UnauthorizedError(label);
    }

    const user = sanitizeUser(row);
    const token = signAccessToken(user, this.jwt);
    return { user, token, expiresIn: this.jwt.expiresIn };
  }

  public verifyToken(token: string): AuthTokenPayload {
    return verifyAccessToken(token, this.jwt.secret);
  }

  public async getUserById(userId: string): Promise<AuthUser> {
    const result = await this.db.query<AuthUserRow>(
      `SELECT ${SELECT_USER_COLUMNS}
       FROM auth_users
       WHERE id = $1
       LIMIT 1`,
      [userId]
    );

    const row = result.rows[0];
    if (!row) {
      throw new NotFoundError('User not found');
    }

    return sanitizeUser(row);
  }

  public async listUsers(query: ListUsersQuery = {}): Promise<ListUsersResult> {
    const conditions: string[] = [];
    const params: unknown[] = [];

    if (query.role) {
      params.push(query.role);
      conditions.push(`role = $${params.length}`);
    }

    if (!query.includeDeleted) {
      conditions.push('is_deleted = FALSE');
    }

    if (query.search?.trim()) {
      params.push(`%${query.search.trim().toLowerCase()}%`);
      conditions.push(`(LOWER(name) LIKE $${params.length} OR LOWER(email) LIKE $${params.length})`);
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

    const [itemsResult, summaryResult] = await Promise.all([
      this.db.query<AuthUserRow>(
        `SELECT ${SELECT_USER_COLUMNS}
         FROM auth_users
         ${whereClause}
         ORDER BY
           CASE role WHEN 'admin' THEN 0 WHEN 'service' THEN 1 ELSE 2 END,
           created_at DESC`,
        params
      ),
      this.db.query<{
        total_users: string;
        active_users: string;
        deleted_users: string;
        total_services: string;
        active_services: string;
        inactive_services: string;
      }>(
        `SELECT
           COUNT(*) FILTER (WHERE role <> 'service')::text AS total_users,
           COUNT(*) FILTER (WHERE role <> 'service' AND is_deleted = FALSE AND is_active = TRUE)::text AS active_users,
           COUNT(*) FILTER (WHERE role <> 'service' AND is_deleted = TRUE)::text AS deleted_users,
           COUNT(*) FILTER (WHERE role = 'service')::text AS total_services,
           COUNT(*) FILTER (WHERE role = 'service' AND status = 'active' AND is_deleted = FALSE)::text AS active_services,
           COUNT(*) FILTER (WHERE role = 'service' AND (status <> 'active' OR is_deleted = TRUE))::text AS inactive_services
         FROM auth_users`
      ),
    ]);

    const rawSummary = summaryResult.rows[0];
    const summary: UsersSummary = {
      totalUsers: Number(rawSummary?.total_users ?? 0),
      activeUsers: Number(rawSummary?.active_users ?? 0),
      deletedUsers: Number(rawSummary?.deleted_users ?? 0),
      totalServices: Number(rawSummary?.total_services ?? 0),
      activeServices: Number(rawSummary?.active_services ?? 0),
      inactiveServices: Number(rawSummary?.inactive_services ?? 0),
    };

    return {
      items: itemsResult.rows.map(sanitizeUser),
      summary,
    };
  }

  public async updateUser(userId: string, input: UpdateUserInput): Promise<AuthUser> {
    const existingResult = await this.db.query<AuthUserRow>(
      `SELECT ${SELECT_USER_COLUMNS}
       FROM auth_users
       WHERE id = $1
       LIMIT 1`,
      [userId]
    );

    const existing = existingResult.rows[0];
    if (!existing) {
      throw new NotFoundError('Account not found');
    }

    const updates: string[] = [];
    const params: unknown[] = [];

    if (input.name !== undefined) {
      const name = input.name.trim();
      if (!name) {
        throw new BadRequestError('Name cannot be empty');
      }
      params.push(name);
      updates.push(`name = $${params.length}`);
    }

    if (input.email !== undefined) {
      const email = normalizeEmail(input.email);
      if (existing.email.toLowerCase() === this.adminEmail && email !== this.adminEmail) {
        throw new ForbiddenError(`Primary admin email (${this.adminEmail}) cannot be changed`);
      }
      const duplicate = await this.db.query<{ id: string }>(
        'SELECT id FROM auth_users WHERE LOWER(email) = $1 AND id <> $2 LIMIT 1',
        [email, userId]
      );
      if (duplicate.rows.length > 0) {
        throw new ConflictError('An account with this email already exists');
      }
      params.push(email);
      updates.push(`email = $${params.length}`);
    }

    if (input.password !== undefined && input.password !== '') {
      if (input.password.length < 6) {
        throw new BadRequestError('Password must be at least 6 characters long');
      }
      const passwordHash = await hashPassword(input.password, this.saltRounds);
      params.push(passwordHash);
      updates.push(`password_hash = $${params.length}`);
    }

    if (input.serviceUrl !== undefined) {
      if (existing.role !== 'service') {
        throw new BadRequestError('Service URL can only be set on service accounts');
      }
      const normalized = normalizeServiceUrl(input.serviceUrl);
      params.push(normalized);
      updates.push(`service_url = $${params.length}`);
    }

    if (updates.length === 0) {
      return sanitizeUser(existing);
    }

    updates.push('updated_at = NOW()');
    params.push(userId);

    const updated = await this.db.query<AuthUserRow>(
      `UPDATE auth_users
       SET ${updates.join(', ')}
       WHERE id = $${params.length}
       RETURNING ${SELECT_USER_COLUMNS}`,
      params
    );

    return sanitizeUser(updated.rows[0]!);
  }

  public async softDeleteUser(userId: string): Promise<AuthUser> {
    const existingResult = await this.db.query<AuthUserRow>(
      `SELECT ${SELECT_USER_COLUMNS}
       FROM auth_users
       WHERE id = $1
       LIMIT 1`,
      [userId]
    );

    const existing = existingResult.rows[0];
    if (!existing) {
      throw new NotFoundError('User not found');
    }

    if (existing.email.toLowerCase() === this.adminEmail) {
      throw new ForbiddenError('Primary admin account cannot be deleted');
    }

    if (existing.role === 'service') {
      throw new BadRequestError(
        'Service accounts use status updates instead of soft delete'
      );
    }

    const updated = await this.db.query<AuthUserRow>(
      `UPDATE auth_users
       SET is_deleted = TRUE,
           deleted_at = NOW(),
           is_active = FALSE,
           status = 'disabled',
           updated_at = NOW()
       WHERE id = $1
       RETURNING ${SELECT_USER_COLUMNS}`,
      [userId]
    );

    return sanitizeUser(updated.rows[0]!);
  }

  public async restoreUser(userId: string): Promise<AuthUser> {
    const existingResult = await this.db.query<AuthUserRow>(
      `SELECT ${SELECT_USER_COLUMNS}
       FROM auth_users
       WHERE id = $1
       LIMIT 1`,
      [userId]
    );

    const existing = existingResult.rows[0];
    if (!existing) {
      throw new NotFoundError('User not found');
    }

    const updated = await this.db.query<AuthUserRow>(
      `UPDATE auth_users
       SET is_deleted = FALSE,
           deleted_at = NULL,
           is_active = TRUE,
           status = 'active',
           updated_at = NOW()
       WHERE id = $1
       RETURNING ${SELECT_USER_COLUMNS}`,
      [userId]
    );

    return sanitizeUser(updated.rows[0]!);
  }

  public async updateServiceStatus(
    serviceId: string,
    status: AccountStatus
  ): Promise<AuthUser> {
    const existingResult = await this.db.query<AuthUserRow>(
      `SELECT ${SELECT_USER_COLUMNS}
       FROM auth_users
       WHERE id = $1
       LIMIT 1`,
      [serviceId]
    );

    const existing = existingResult.rows[0];
    if (!existing) {
      throw new NotFoundError('Service account not found');
    }

    if (existing.role !== 'service') {
      throw new BadRequestError('Status updates are only allowed for service accounts');
    }

    const isActive = status === 'active';
    const updated = await this.db.query<AuthUserRow>(
      `UPDATE auth_users
       SET status = $1,
           is_active = $2,
           updated_at = NOW()
       WHERE id = $3
       RETURNING ${SELECT_USER_COLUMNS}`,
      [status, isActive, serviceId]
    );

    return sanitizeUser(updated.rows[0]!);
  }

  public async getServicesHealth(): Promise<ServicesHealthResult> {
    const [authDbConnected, registeredRes] = await Promise.all([
      this.db.ping().catch(() => false),
      this.db.query<{ name: string; service_url: string | null; status: AccountStatus }>(
        `SELECT name, service_url, status
         FROM auth_users
         WHERE role = 'service' AND is_deleted = FALSE
         ORDER BY name ASC`
      ),
    ]);

    const targets: Array<{ name: string; url: string; source: 'builtin' | 'registered' }> = [];
    const seenUrls = new Set<string>();

    for (const target of this.builtinServices) {
      const normalized = target.url.trim().replace(/\/+$/, '');
      if (!normalized) continue;
      seenUrls.add(normalized.toLowerCase());
      targets.push({ name: target.name, url: normalized, source: 'builtin' });
    }

    for (const row of registeredRes.rows) {
      if (!row.service_url) continue;
      const normalized = row.service_url.trim().replace(/\/+$/, '');
      if (!normalized || seenUrls.has(normalized.toLowerCase())) continue;
      seenUrls.add(normalized.toLowerCase());
      targets.push({ name: row.name, url: normalized, source: 'registered' });
    }

    const probed = await Promise.all(
      targets.map(async (target) => {
        if (target.name === 'auth-service') {
          return {
            name: target.name,
            url: target.url,
            source: target.source,
            online: true,
            dbConnected: authDbConnected,
            uptime: Math.floor(process.uptime()),
            statusLabel: authDbConnected ? 'healthy' : 'degraded',
            error: authDbConnected ? undefined : 'PostgreSQL connection failed',
          } satisfies ServiceHealthItem;
        }
        return probeServiceEndpoint(target.name, target.url, target.source);
      })
    );

    const onlineServices = probed.filter((s) => s.online).length;
    const dbConnectedServices = probed.filter((s) => s.dbConnected).length;

    return {
      totalServices: probed.length,
      onlineServices,
      dbConnectedServices,
      authDbConnected,
      checkedAt: new Date().toISOString(),
      services: probed,
    };
  }
}
