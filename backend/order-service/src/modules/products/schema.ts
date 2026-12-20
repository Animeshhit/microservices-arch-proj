import type { PrismaClient } from '../../generated/node/client.js';

/**
 * Idempotent DDL run at startup. The Prisma `Product` model (prisma/schema.prisma) maps onto this table;
 * the partial unique SKU index is kept here because Prisma schemas cannot express it.
 */
export async function ensureProductSchema(
  prisma: Pick<PrismaClient, '$executeRawUnsafe'>
): Promise<void> {
  await prisma.$executeRawUnsafe(`
    CREATE TABLE IF NOT EXISTS products (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      name VARCHAR(200) NOT NULL,
      sku VARCHAR(100) NULL,
      description TEXT NULL,
      price NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (price >= 0),
      currency CHAR(3) NOT NULL DEFAULT 'INR',
      stock INTEGER NOT NULL DEFAULT 0 CHECK (stock >= 0),
      status VARCHAR(16) NOT NULL DEFAULT 'active',
      attributes JSONB NOT NULL DEFAULT '{}'::jsonb,
      images JSONB NOT NULL DEFAULT '[]'::jsonb,
      created_by UUID NULL,
      is_deleted BOOLEAN NOT NULL DEFAULT FALSE,
      deleted_at TIMESTAMPTZ NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);

  // SKU must be unique among live (non-deleted) products only, so a soft-deleted SKU can be reused.
  await prisma.$executeRawUnsafe(`
    CREATE UNIQUE INDEX IF NOT EXISTS uniq_products_sku_live
      ON products (LOWER(sku))
      WHERE is_deleted = FALSE AND sku IS NOT NULL;
  `);

  await prisma.$executeRawUnsafe(`
    CREATE INDEX IF NOT EXISTS idx_products_live_created
      ON products (created_at DESC)
      WHERE is_deleted = FALSE;
  `);
}
