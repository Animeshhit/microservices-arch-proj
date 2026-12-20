import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  UnauthorizedError,
  BadRequestError,
} from '@app/core/errors';
import { Prisma, type PrismaClient } from '../../generated/prisma/client.js';
import { type JwtConfig, signAccessToken, verifyAccessToken } from './jwt.js';
import { hashPassword, verifyPassword } from './password.js';
import {
  type AccountStatus,
  type AuthResult,
  type AuthTokenPayload,
  type AuthUser,
  type ListUsersResult,
  type ServiceHealthItem,
  type ServicesHealthResult,
  type UsersSummary,
  sanitizeUser,
} from './types.js';
import type {
  ListUsersQuery,
  LoginInput,
  RegisterInput,
  UpdateUserInput,
} from './validation.js';

export interface BuiltinServiceTarget {
  name: string;
  url: string;
}

export interface AuthServiceOptions {
  prisma: PrismaClient;
  jwt: JwtConfig;
  saltRounds?: number;
  adminEmail?: string;
  builtinServices?: BuiltinServiceTarget[];
}

/** Input is already validated/normalized by the zod schemas in validation.ts (routes parse first). */
const byEmail = (email: string): Prisma.AuthUserWhereInput => ({
  email: { equals: email, mode: 'insensitive' },
});

function isUniqueViolation(err: unknown): boolean {
  if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') return true;
  return Boolean(err && typeof err === 'object' && 'code' in err && err.code === '23505');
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
  private readonly prisma: PrismaClient;
  private readonly jwt: JwtConfig;
  private readonly saltRounds: number;
  private readonly adminEmail: string;
  private readonly builtinServices: BuiltinServiceTarget[];

  constructor(options: AuthServiceOptions) {
    this.prisma = options.prisma;
    this.jwt = options.jwt;
    this.saltRounds = options.saltRounds ?? 10;
    this.adminEmail = (options.adminEmail ?? 'admin@admin.com').trim().toLowerCase();
    this.builtinServices = options.builtinServices ?? [];
  }

  public getAdminEmail(): string {
    return this.adminEmail;
  }

  public async register(input: RegisterInput): Promise<AuthResult> {
    const role = input.role === 'service' ? 'service' : 'user';
    const serviceUrl = role === 'service' ? (input.serviceUrl ?? null) : null;

    const existing = await this.prisma.authUser.findFirst({
      where: byEmail(input.email),
      select: { id: true },
    });
    if (existing) {
      throw new ConflictError('An account with this email already exists');
    }

    const passwordHash = await hashPassword(input.password, this.saltRounds);

    try {
      const row = await this.prisma.authUser.create({
        data: {
          name: input.name,
          email: input.email,
          passwordHash,
          role,
          status: 'active',
          serviceUrl,
          isActive: true,
          isDeleted: false,
        },
      });

      const user = sanitizeUser(row);
      const token = signAccessToken(user, this.jwt);
      return { user, token, expiresIn: this.jwt.expiresIn };
    } catch (err) {
      if (isUniqueViolation(err)) {
        throw new ConflictError('An account with this email already exists');
      }
      throw err;
    }
  }

  public async login(input: LoginInput): Promise<AuthResult> {
    const row = await this.prisma.authUser.findFirst({ where: byEmail(input.email) });
    if (!row) {
      throw new UnauthorizedError('Invalid email or password');
    }

    const valid = await verifyPassword(input.password, row.passwordHash);
    if (!valid) {
      throw new UnauthorizedError('Invalid email or password');
    }

    if (row.isDeleted) {
      throw new UnauthorizedError('Account has been deleted');
    }

    if (!row.isActive || row.status !== 'active') {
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
    const row = await this.prisma.authUser.findUnique({ where: { id: userId } });
    if (!row) {
      throw new NotFoundError('User not found');
    }
    return sanitizeUser(row);
  }

  public async listUsers(query: ListUsersQuery = {}): Promise<ListUsersResult> {
    const where: Prisma.AuthUserWhereInput = {};
    if (query.role) where.role = query.role;
    if (!query.includeDeleted) where.isDeleted = false;
    const search = query.search?.trim();
    if (search) {
      where.OR = [
        { name: { contains: search, mode: 'insensitive' } },
        { email: { contains: search, mode: 'insensitive' } },
      ];
    }

    const [rows, groups] = await Promise.all([
      // Alphabetical role order is admin -> service -> user, which is the order the UI expects.
      this.prisma.authUser.findMany({
        where,
        orderBy: [{ role: 'asc' }, { createdAt: 'desc' }],
      }),
      this.prisma.authUser.groupBy({
        by: ['role', 'status', 'isActive', 'isDeleted'],
        _count: { _all: true },
      }),
    ]);

    const summary: UsersSummary = {
      totalUsers: 0,
      activeUsers: 0,
      deletedUsers: 0,
      totalServices: 0,
      activeServices: 0,
      inactiveServices: 0,
    };
    for (const group of groups) {
      const count = group._count._all;
      if (group.role === 'service') {
        summary.totalServices += count;
        if (group.status === 'active' && !group.isDeleted) summary.activeServices += count;
        else summary.inactiveServices += count;
      } else {
        summary.totalUsers += count;
        if (group.isDeleted) summary.deletedUsers += count;
        else if (group.isActive) summary.activeUsers += count;
      }
    }

    return { items: rows.map(sanitizeUser), summary };
  }

  public async updateUser(userId: string, input: UpdateUserInput): Promise<AuthUser> {
    const existing = await this.prisma.authUser.findUnique({ where: { id: userId } });
    if (!existing) {
      throw new NotFoundError('Account not found');
    }

    const data: Prisma.AuthUserUpdateInput = {};

    if (input.name !== undefined) {
      data.name = input.name;
    }

    if (input.email !== undefined) {
      if (existing.email.toLowerCase() === this.adminEmail && input.email !== this.adminEmail) {
        throw new ForbiddenError(`Primary admin email (${this.adminEmail}) cannot be changed`);
      }
      const duplicate = await this.prisma.authUser.findFirst({
        where: { ...byEmail(input.email), id: { not: userId } },
        select: { id: true },
      });
      if (duplicate) {
        throw new ConflictError('An account with this email already exists');
      }
      data.email = input.email;
    }

    if (input.password !== undefined) {
      data.passwordHash = await hashPassword(input.password, this.saltRounds);
    }

    if (input.serviceUrl !== undefined) {
      if (existing.role !== 'service') {
        throw new BadRequestError('Service URL can only be set on service accounts');
      }
      data.serviceUrl = input.serviceUrl;
    }

    if (Object.keys(data).length === 0) {
      return sanitizeUser(existing);
    }

    try {
      return sanitizeUser(await this.prisma.authUser.update({ where: { id: userId }, data }));
    } catch (err) {
      if (isUniqueViolation(err)) {
        throw new ConflictError('An account with this email already exists');
      }
      throw err;
    }
  }

  public async softDeleteUser(userId: string): Promise<AuthUser> {
    const existing = await this.prisma.authUser.findUnique({ where: { id: userId } });
    if (!existing) {
      throw new NotFoundError('User not found');
    }

    if (existing.email.toLowerCase() === this.adminEmail) {
      throw new ForbiddenError('Primary admin account cannot be deleted');
    }

    if (existing.role === 'service') {
      throw new BadRequestError('Service accounts use status updates instead of soft delete');
    }

    const updated = await this.prisma.authUser.update({
      where: { id: userId },
      data: { isDeleted: true, deletedAt: new Date(), isActive: false, status: 'disabled' },
    });
    return sanitizeUser(updated);
  }

  public async restoreUser(userId: string): Promise<AuthUser> {
    const existing = await this.prisma.authUser.findUnique({
      where: { id: userId },
      select: { id: true },
    });
    if (!existing) {
      throw new NotFoundError('User not found');
    }

    const updated = await this.prisma.authUser.update({
      where: { id: userId },
      data: { isDeleted: false, deletedAt: null, isActive: true, status: 'active' },
    });
    return sanitizeUser(updated);
  }

  public async updateServiceStatus(
    serviceId: string,
    status: AccountStatus
  ): Promise<AuthUser> {
    const existing = await this.prisma.authUser.findUnique({
      where: { id: serviceId },
      select: { role: true },
    });
    if (!existing) {
      throw new NotFoundError('Service account not found');
    }

    if (existing.role !== 'service') {
      throw new BadRequestError('Status updates are only allowed for service accounts');
    }

    const updated = await this.prisma.authUser.update({
      where: { id: serviceId },
      data: { status, isActive: status === 'active' },
    });
    return sanitizeUser(updated);
  }

  public async getServicesHealth(): Promise<ServicesHealthResult> {
    const [authDbConnected, registered] = await Promise.all([
      this.prisma.$queryRaw`SELECT 1`.then(
        () => true,
        () => false
      ),
      this.prisma.authUser.findMany({
        where: { role: 'service', isDeleted: false },
        select: { name: true, serviceUrl: true },
        orderBy: { name: 'asc' },
      }),
    ]);

    const targets: Array<{ name: string; url: string; source: 'builtin' | 'registered' }> = [];
    const seenUrls = new Set<string>();

    for (const target of this.builtinServices) {
      const normalized = target.url.trim().replace(/\/+$/, '');
      if (!normalized) continue;
      seenUrls.add(normalized.toLowerCase());
      targets.push({ name: target.name, url: normalized, source: 'builtin' });
    }

    for (const row of registered) {
      if (!row.serviceUrl) continue;
      const normalized = row.serviceUrl.trim().replace(/\/+$/, '');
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
