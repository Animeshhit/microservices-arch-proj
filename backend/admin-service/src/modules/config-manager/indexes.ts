import type { Db } from 'mongodb';
import { COLLECTIONS } from './types.js';

export async function ensureConfigManagerIndexes(db: Db): Promise<void> {
  const groups = db.collection(COLLECTIONS.GROUPS);
  const configs = db.collection(COLLECTIONS.CONFIGS);
  const logs = db.collection(COLLECTIONS.LOGS);

  await Promise.all([
    groups.createIndex(
      { slug: 1 },
      {
        name: 'uniq_active_group_slug',
        unique: true,
        partialFilterExpression: { isDeleted: false },
      }
    ),
    groups.createIndex({ isDeleted: 1, updatedAt: -1 }, { name: 'idx_groups_deleted_updated' }),

    configs.createIndex(
      { groupId: 1, key: 1 },
      {
        name: 'uniq_active_config_group_key',
        unique: true,
        partialFilterExpression: { isDeleted: false },
      }
    ),
    configs.createIndex({ groupId: 1, isDeleted: 1, key: 1 }, { name: 'idx_configs_group_deleted_key' }),

    logs.createIndex({ groupId: 1, updatedAt: -1 }, { name: 'idx_logs_group_updated' }),
    logs.createIndex({ entityId: 1, updatedAt: -1 }, { name: 'idx_logs_entity_updated' }),
    logs.createIndex({ updatedAt: -1 }, { name: 'idx_logs_updated' }),
  ]);
}
