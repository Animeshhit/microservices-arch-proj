import type { PostgresClient } from '@app/core/db';
import { hashPassword } from './password.js';

export interface SeedAdminOptions {
  name?: string;
  email?: string;
  password?: string;
  saltRounds?: number;
}

export async function ensureAuthSchema(db: PostgresClient): Promise<void> {
  await db.query(`
    CREATE TABLE IF NOT EXISTS auth_users (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      name VARCHAR(120) NOT NULL,
      email VARCHAR(255) NOT NULL,
      password_hash TEXT NOT NULL,
      role VARCHAR(32) NOT NULL DEFAULT 'user',
      is_active BOOLEAN NOT NULL DEFAULT TRUE,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);

  await db.query(`
    CREATE UNIQUE INDEX IF NOT EXISTS uniq_auth_users_email_lower
      ON auth_users (LOWER(email));
  `);
}

export async function seedAdminUser(
  db: PostgresClient,
  options: SeedAdminOptions = {}
): Promise<{ seeded: boolean; email: string }> {
  const name = (options.name ?? 'Admin').trim();
  const email = (options.email ?? 'admin@admin.com').trim().toLowerCase();
  const password = options.password ?? 'admin';
  const saltRounds = options.saltRounds ?? 10;

  const existing = await db.query<{ id: string }>(
    'SELECT id FROM auth_users WHERE LOWER(email) = $1 LIMIT 1',
    [email]
  );

  if (existing.rows.length > 0) {
    return { seeded: false, email };
  }

  const passwordHash = await hashPassword(password, saltRounds);

  const inserted = await db.query<{ id: string }>(
    `INSERT INTO auth_users (name, email, password_hash, role, is_active)
     VALUES ($1, $2, $3, 'admin', TRUE)
     ON CONFLICT ((LOWER(email))) DO NOTHING
     RETURNING id`,
    [name, email, passwordHash]
  );

  return { seeded: inserted.rows.length > 0, email };
}
