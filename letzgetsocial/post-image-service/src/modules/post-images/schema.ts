import type { PostgresClient } from '@app/core/db';

export async function ensurePostImagesSchema(db: PostgresClient): Promise<void> {
  await db.query(`
    CREATE TABLE IF NOT EXISTS post_images (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      post_id VARCHAR(128) NOT NULL,
      user_id VARCHAR(128) NOT NULL,
      storage_key TEXT NOT NULL UNIQUE,
      original_name VARCHAR(255) NOT NULL,
      mime_type VARCHAR(100) NOT NULL,
      size_bytes INTEGER NOT NULL,
      url TEXT NOT NULL,
      caption VARCHAR(500) NULL,
      sort_order INTEGER NOT NULL DEFAULT 0,
      is_deleted BOOLEAN NOT NULL DEFAULT FALSE,
      deleted_at TIMESTAMPTZ NULL,
      deleted_by VARCHAR(128) NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);

  // Safe idempotent migrations for existing tables
  await db.query(`
    ALTER TABLE post_images
      ADD COLUMN IF NOT EXISTS is_deleted BOOLEAN NOT NULL DEFAULT FALSE,
      ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ NULL,
      ADD COLUMN IF NOT EXISTS deleted_by VARCHAR(128) NULL;
  `);

  await db.query(`
    CREATE INDEX IF NOT EXISTS idx_post_images_post_sort
      ON post_images (post_id, is_deleted, sort_order ASC, created_at ASC);
  `);

  await db.query(`
    CREATE INDEX IF NOT EXISTS idx_post_images_user_created
      ON post_images (user_id, is_deleted, created_at DESC);
  `);
}
