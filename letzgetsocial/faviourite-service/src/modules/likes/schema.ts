import type { PostgresClient } from '@app/core/db';

export async function ensureLikesSchema(db: PostgresClient): Promise<void> {
  await db.query(`
    CREATE TABLE IF NOT EXISTS post_likes (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      post_id VARCHAR(128) NOT NULL,
      user_id VARCHAR(128) NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      UNIQUE (post_id, user_id)
    );
  `);

  await db.query(`
    CREATE INDEX IF NOT EXISTS idx_post_likes_post_created
      ON post_likes (post_id, created_at DESC);
  `);
}
