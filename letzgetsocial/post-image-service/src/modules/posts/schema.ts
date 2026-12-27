import type { PostgresClient } from '@app/core/db';

export async function ensurePostsSchema(db: PostgresClient): Promise<void> {
  await db.query(`
    CREATE TABLE IF NOT EXISTS posts (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      user_id VARCHAR(128) NOT NULL DEFAULT 'anonymous',
      title VARCHAR(200) NOT NULL,
      content TEXT NOT NULL,
      visibility VARCHAR(24) NOT NULL DEFAULT 'public',
      is_deleted BOOLEAN NOT NULL DEFAULT FALSE,
      deleted_at TIMESTAMPTZ NULL,
      deleted_by VARCHAR(128) NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);

  await db.query(`
    CREATE INDEX IF NOT EXISTS idx_posts_deleted_created
      ON posts (is_deleted, created_at DESC);
  `);

  await db.query(`
    CREATE INDEX IF NOT EXISTS idx_posts_user_deleted_created
      ON posts (user_id, is_deleted, created_at DESC);
  `);
}
