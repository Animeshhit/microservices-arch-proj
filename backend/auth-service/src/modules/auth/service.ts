import type { PostgresClient } from '@app/core/db';
import {
  BadRequestError,
  ConflictError,
  NotFoundError,
  UnauthorizedError,
} from '@app/core/errors';
import { type JwtConfig, signAccessToken, verifyAccessToken } from './jwt.js';
import { hashPassword, verifyPassword } from './password.js';
import {
  type AuthResult,
  type AuthTokenPayload,
  type AuthUser,
  type AuthUserRow,
  type LoginInput,
  type RegisterInput,
  sanitizeUser,
} from './types.js';

export interface AuthServiceOptions {
  db: PostgresClient;
  jwt: JwtConfig;
  saltRounds?: number;
}

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function normalizeEmail(raw: string): string {
  const email = raw.trim().toLowerCase();
  if (!EMAIL_PATTERN.test(email)) {
    throw new BadRequestError('Please provide a valid email address');
  }
  return email;
}

export class AuthService {
  private readonly db: PostgresClient;
  private readonly jwt: JwtConfig;
  private readonly saltRounds: number;

  constructor(options: AuthServiceOptions) {
    this.db = options.db;
    this.jwt = options.jwt;
    this.saltRounds = options.saltRounds ?? 10;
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
        `INSERT INTO auth_users (name, email, password_hash, role, is_active)
         VALUES ($1, $2, $3, 'user', TRUE)
         RETURNING id, name, email, password_hash, role, is_active, created_at, updated_at`,
        [name, email, passwordHash]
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
      `SELECT id, name, email, password_hash, role, is_active, created_at, updated_at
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

    if (!row.is_active) {
      throw new UnauthorizedError('Account is disabled');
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
      `SELECT id, name, email, password_hash, role, is_active, created_at, updated_at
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
}
