import type { PostgresClient } from '@app/core/db';

export async function ensureCommentsSchema(db: PostgresClient): Promise<void> {
  await db.query(`
    CREATE TABLE IF NOT EXISTS post_comments (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      post_id VARCHAR(128) NOT NULL,
      user_id VARCHAR(128) NOT NULL DEFAULT 'anonymous',
      author_name VARCHAR(120) NOT NULL DEFAULT 'Community Member',
      body TEXT NOT NULL,
      parent_id UUID NULL REFERENCES post_comments(id) ON DELETE SET NULL,
      is_deleted BOOLEAN NOT NULL DEFAULT FALSE,
      deleted_at TIMESTAMPTZ NULL,
      deleted_by VARCHAR(128) NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);

  await db.query(`
    CREATE INDEX IF NOT EXISTS idx_post_comments_post_created
      ON post_comments (post_id, is_deleted, created_at ASC);
  `);

  await db.query(`
    CREATE INDEX IF NOT EXISTS idx_post_comments_user_created
      ON post_comments (user_id, is_deleted, created_at DESC);
  `);
}
