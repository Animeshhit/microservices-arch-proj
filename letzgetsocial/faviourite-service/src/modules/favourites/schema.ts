import type { PostgresClient } from '@app/core/db';

export async function ensureFavouritesSchema(db: PostgresClient): Promise<void> {
  await db.query(`
    CREATE TABLE IF NOT EXISTS favourites (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      user_id VARCHAR(128) NOT NULL,
      item_type VARCHAR(64) NOT NULL,
      item_id VARCHAR(255) NOT NULL,
      metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      UNIQUE (user_id, item_type, item_id)
    );
  `);

  await db.query(`
    CREATE INDEX IF NOT EXISTS idx_favourites_user_type_created
      ON favourites (user_id, item_type, created_at DESC);
  `);
}
