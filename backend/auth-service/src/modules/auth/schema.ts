import type { PrismaClient } from '../../generated/prisma/client.js';
import { hashPassword } from './password.js';

export interface SeedAdminOptions {
  name?: string;
  email?: string;
  password?: string;
  saltRounds?: number;
}

/**
 * Idempotent DDL run at startup. Prisma models (prisma/schema.prisma) map onto these tables; the
 * LOWER(email) unique index is kept here because Prisma schemas cannot express expression indexes.
 */
export async function ensureAuthSchema(prisma: PrismaClient): Promise<void> {
  await prisma.$executeRawUnsafe(`
    CREATE TABLE IF NOT EXISTS auth_users (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      name VARCHAR(120) NOT NULL,
      email VARCHAR(255) NOT NULL,
      password_hash TEXT NOT NULL,
      role VARCHAR(32) NOT NULL DEFAULT 'user',
      status VARCHAR(32) NOT NULL DEFAULT 'active',
      service_url TEXT NULL,
      is_active BOOLEAN NOT NULL DEFAULT TRUE,
      is_deleted BOOLEAN NOT NULL DEFAULT FALSE,
      deleted_at TIMESTAMPTZ NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);

  // Safe idempotent migrations for existing databases
  await prisma.$executeRawUnsafe(`
    ALTER TABLE auth_users
      ADD COLUMN IF NOT EXISTS status VARCHAR(32) NOT NULL DEFAULT 'active',
      ADD COLUMN IF NOT EXISTS service_url TEXT NULL,
      ADD COLUMN IF NOT EXISTS is_deleted BOOLEAN NOT NULL DEFAULT FALSE,
      ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ NULL;
  `);

  await prisma.$executeRawUnsafe(`
    CREATE UNIQUE INDEX IF NOT EXISTS uniq_auth_users_email_lower
      ON auth_users (LOWER(email));
  `);
}

export async function seedAdminUser(
  prisma: PrismaClient,
  options: SeedAdminOptions = {}
): Promise<{ seeded: boolean; email: string }> {
  const name = (options.name ?? 'Admin').trim();
  const email = (options.email ?? 'admin@admin.com').trim().toLowerCase();
  const password = options.password ?? 'admin';
  const saltRounds = options.saltRounds ?? 10;

  const existing = await prisma.authUser.findFirst({
    where: { email: { equals: email, mode: 'insensitive' } },
    select: { id: true },
  });
  if (existing) {
    return { seeded: false, email };
  }

  const passwordHash = await hashPassword(password, saltRounds);

  // ON CONFLICT DO NOTHING keeps concurrent boots (several instances) from racing on the unique index.
  const inserted = await prisma.$executeRaw`
    INSERT INTO auth_users (name, email, password_hash, role, is_active)
    VALUES (${name}, ${email}, ${passwordHash}, 'admin', TRUE)
    ON CONFLICT ((LOWER(email))) DO NOTHING`;

  return { seeded: inserted > 0, email };
}
