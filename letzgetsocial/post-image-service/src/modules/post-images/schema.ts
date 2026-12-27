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
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);

  await db.query(`
    CREATE INDEX IF NOT EXISTS idx_post_images_post_sort
      ON post_images (post_id, sort_order ASC, created_at ASC);
  `);

  await db.query(`
    CREATE INDEX IF NOT EXISTS idx_post_images_user_created
      ON post_images (user_id, created_at DESC);
  `);
}
