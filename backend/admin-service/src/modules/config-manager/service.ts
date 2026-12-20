import { type Collection, type Db, type Filter, ObjectId } from 'mongodb';
import { BadRequestError, ConflictError, NotFoundError } from '../../core/index.js';
import {
  type Actor,
  COLLECTIONS,
  type ConfigEntryDoc,
  type ConfigEntryResponse,
  type ConfigGroupDoc,
  type ConfigGroupResponse,
  type ConfigLogDoc,
  type ConfigValue,
  type CreateConfigInput,
  type CreateGroupInput,
  type GroupConfigMapResponse,
  type ListConfigsQuery,
  type ListGroupsQuery,
  type ListLogsQuery,
  type LogAction,
  type LogEntityType,
  type PaginatedLogsResponse,
  serializeConfigEntry,
  serializeConfigLog,
  serializeGroup,
  type UpdateConfigInput,
  type UpdateGroupInput,
} from './types.js';

function parseObjectId(id: string, label: string): ObjectId {
  if (!ObjectId.isValid(id) || new ObjectId(id).toHexString() !== id.toLowerCase()) {
    throw new BadRequestError(`Invalid ${label}: "${id}"`);
  }
  return new ObjectId(id);
}

function normalizeSlug(raw: string): string {
  const slug = raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');

  if (!slug) {
    throw new BadRequestError('Group slug must contain at least one alphanumeric character');
  }
  return slug;
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function updateStamp(actor: Actor | null | undefined) {
  return {
    updatedBy: actor?.email ?? null,
    updatedByName: actor?.name ?? null,
  };
}

function createStamp(actor: Actor | null) {
  return {
    createdBy: actor?.email ?? null,
    createdByName: actor?.name ?? null,
    ...updateStamp(actor),
  };
}

function deleteStamp(actor: Actor | null) {
  return {
    deletedBy: actor?.email ?? null,
    deletedByName: actor?.name ?? null,
    ...updateStamp(actor),
  };
}

function snapshotGroupForLog(doc: ConfigGroupDoc): Record<string, unknown> {
  return {
    name: doc.name,
    slug: doc.slug,
    description: doc.description,
    isDeleted: doc.isDeleted,
  };
}

function snapshotConfigForLog(doc: ConfigEntryDoc): Record<string, unknown> {
  const maskValue = (val: ConfigValue): unknown => (doc.isSecret && val !== null ? '[REDACTED]' : val);

  return {
    key: doc.key,
    value: maskValue(doc.value),
    defaultValue: maskValue(doc.defaultValue),
    description: doc.description,
    isSecret: doc.isSecret,
    isDeleted: doc.isDeleted,
  };
}

export class ConfigManagerService {
  private readonly groups: Collection<ConfigGroupDoc>;
  private readonly configs: Collection<ConfigEntryDoc>;
  private readonly logs: Collection<ConfigLogDoc>;

  constructor(db: Db) {
    this.groups = db.collection<ConfigGroupDoc>(COLLECTIONS.GROUPS);
    this.configs = db.collection<ConfigEntryDoc>(COLLECTIONS.CONFIGS);
    this.logs = db.collection<ConfigLogDoc>(COLLECTIONS.LOGS);
  }

  private async writeLog(entry: {
    entityType: LogEntityType;
    entityId: ObjectId;
    groupId: ObjectId;
    configKey: string | null;
    action: LogAction;
    before: Record<string, unknown> | null;
    after: Record<string, unknown> | null;
    actor?: Actor | null;
    updatedAt: Date;
  }): Promise<void> {
    await this.logs.insertOne({
      _id: new ObjectId(),
      entityType: entry.entityType,
      entityId: entry.entityId,
      groupId: entry.groupId,
      configKey: entry.configKey,
      action: entry.action,
      changes: {
        before: entry.before,
        after: entry.after,
      },
      ...updateStamp(entry.actor),
      updatedAt: entry.updatedAt,
    });
  }

  private async findGroupOrThrow(groupId: string, includeDeleted = false): Promise<ConfigGroupDoc> {
    const _id = parseObjectId(groupId, 'groupId');
    const filter: Filter<ConfigGroupDoc> = includeDeleted ? { _id } : { _id, isDeleted: false };
    const group = await this.groups.findOne(filter);
    if (!group) {
      throw new NotFoundError('Config group not found');
    }
    return group;
  }

  public async createGroup(input: CreateGroupInput, actor: Actor | null = null): Promise<ConfigGroupResponse> {
    const name = input.name.trim();
    if (!name) {
      throw new BadRequestError('Group name is required');
    }
    const slug = normalizeSlug(input.slug ?? name);
    const description = input.description?.trim() ?? '';

    const existing = await this.groups.findOne({ slug, isDeleted: false });
    if (existing) {
      throw new ConflictError(`An active group with slug "${slug}" already exists`);
    }

    const now = new Date();
    const doc: ConfigGroupDoc = {
      _id: new ObjectId(),
      name,
      slug,
      description,
      isDeleted: false,
      deletedAt: null,
      deletedBy: null,
      deletedByName: null,
      createdAt: now,
      updatedAt: now,
      ...createStamp(actor),
    };

    await this.groups.insertOne(doc);
    await this.writeLog({
      entityType: 'group',
      entityId: doc._id,
      groupId: doc._id,
      configKey: null,
      action: 'create',
      before: null,
      after: snapshotGroupForLog(doc),
      actor,
      updatedAt: now,
    });

    return serializeGroup(doc);
  }

  public async listGroups(query: ListGroupsQuery = {}): Promise<ConfigGroupResponse[]> {
    const filter: Filter<ConfigGroupDoc> = {};
    if (!query.includeDeleted) {
      filter.isDeleted = false;
    }
    if (query.search && query.search.trim()) {
      const pattern = new RegExp(escapeRegex(query.search.trim()), 'i');
      filter.$or = [{ name: pattern }, { slug: pattern }, { description: pattern }];
    }

    const docs = await this.groups.find(filter).sort({ createdAt: -1 }).toArray();
    return docs.map(serializeGroup);
  }

  public async getGroupById(
    groupId: string,
    includeDeleted = false
  ): Promise<ConfigGroupResponse> {
    const doc = await this.findGroupOrThrow(groupId, includeDeleted);
    return serializeGroup(doc);
  }

  public async updateGroup(
    groupId: string,
    input: UpdateGroupInput,
    actor: Actor | null = null
  ): Promise<ConfigGroupResponse> {
    const current = await this.findGroupOrThrow(groupId, false);
    const updates: Partial<ConfigGroupDoc> = {};

    if (input.name !== undefined) {
      const name = input.name.trim();
      if (!name) {
        throw new BadRequestError('Group name cannot be empty');
      }
      updates.name = name;
    }

    if (input.slug !== undefined) {
      const slug = normalizeSlug(input.slug);
      if (slug !== current.slug) {
        const conflict = await this.groups.findOne({
          slug,
          isDeleted: false,
          _id: { $ne: current._id },
        });
        if (conflict) {
          throw new ConflictError(`An active group with slug "${slug}" already exists`);
        }
      }
      updates.slug = slug;
    }

    if (input.description !== undefined) {
      updates.description = input.description.trim();
    }

    if (Object.keys(updates).length === 0) {
      return serializeGroup(current);
    }

    const now = new Date();
    updates.updatedAt = now;
    Object.assign(updates, updateStamp(actor));

    const updated = await this.groups.findOneAndUpdate(
      { _id: current._id, isDeleted: false },
      { $set: updates },
      { returnDocument: 'after' }
    );

    if (!updated) {
      throw new NotFoundError('Config group not found');
    }

    await this.writeLog({
      entityType: 'group',
      entityId: updated._id,
      groupId: updated._id,
      configKey: null,
      action: 'update',
      before: snapshotGroupForLog(current),
      after: snapshotGroupForLog(updated),
      actor,
      updatedAt: now,
    });

    return serializeGroup(updated);
  }

  public async softDeleteGroup(
    groupId: string,
    actor: Actor | null = null
  ): Promise<{ group: ConfigGroupResponse; deletedConfigsCount: number }> {
    const current = await this.findGroupOrThrow(groupId, false);
    const now = new Date();

    const updated = await this.groups.findOneAndUpdate(
      { _id: current._id, isDeleted: false },
      {
        $set: {
          isDeleted: true,
          deletedAt: now,
          updatedAt: now,
          ...deleteStamp(actor),
        },
      },
      { returnDocument: 'after' }
    );

    if (!updated) {
      throw new NotFoundError('Config group not found');
    }

    const activeConfigs = await this.configs
      .find({ groupId: current._id, isDeleted: false })
      .toArray();

    if (activeConfigs.length > 0) {
      await this.configs.updateMany(
        { groupId: current._id, isDeleted: false },
        {
          $set: {
            isDeleted: true,
            deletedAt: now,
            updatedAt: now,
          ...deleteStamp(actor),
          },
        }
      );

      await this.logs.insertMany(
        activeConfigs.map((cfg) => ({
          _id: new ObjectId(),
          entityType: 'config' as const,
          entityId: cfg._id,
          groupId: current._id,
          configKey: cfg.key,
          action: 'soft_delete' as const,
          changes: {
            before: snapshotConfigForLog(cfg),
            after: snapshotConfigForLog({ ...cfg, isDeleted: true }),
          },
          ...updateStamp(actor),
          updatedAt: now,
        }))
      );
    }

    await this.writeLog({
      entityType: 'group',
      entityId: updated._id,
      groupId: updated._id,
      configKey: null,
      action: 'soft_delete',
      before: snapshotGroupForLog(current),
      after: snapshotGroupForLog(updated),
      actor,
      updatedAt: now,
    });

    return {
      group: serializeGroup(updated),
      deletedConfigsCount: activeConfigs.length,
    };
  }

  public async restoreGroup(groupId: string, actor: Actor | null = null): Promise<ConfigGroupResponse> {
    const _id = parseObjectId(groupId, 'groupId');
    const current = await this.groups.findOne({ _id, isDeleted: true });
    if (!current) {
      throw new NotFoundError('Deleted config group not found');
    }

    const conflict = await this.groups.findOne({
      slug: current.slug,
      isDeleted: false,
      _id: { $ne: current._id },
    });
    if (conflict) {
      throw new ConflictError(
        `Cannot restore group because an active group with slug "${current.slug}" already exists`
      );
    }

    const now = new Date();
    const updated = await this.groups.findOneAndUpdate(
      { _id: current._id, isDeleted: true },
      {
        $set: {
          isDeleted: false,
          deletedAt: null,
          deletedBy: null,
          deletedByName: null,
          updatedAt: now,
          ...updateStamp(actor),
        },
      },
      { returnDocument: 'after' }
    );

    if (!updated) {
      throw new NotFoundError('Deleted config group not found');
    }

    await this.writeLog({
      entityType: 'group',
      entityId: updated._id,
      groupId: updated._id,
      configKey: null,
      action: 'restore',
      before: snapshotGroupForLog(current),
      after: snapshotGroupForLog(updated),
      actor,
      updatedAt: now,
    });

    return serializeGroup(updated);
  }

  public async createConfig(
    groupId: string,
    input: CreateConfigInput,
    actor: Actor | null = null
  ): Promise<ConfigEntryResponse> {
    const group = await this.findGroupOrThrow(groupId, false);
    const key = input.key.trim();
    if (!key) {
      throw new BadRequestError('Config key is required');
    }

    const existing = await this.configs.findOne({
      groupId: group._id,
      key,
      isDeleted: false,
    });
    if (existing) {
      throw new ConflictError(`Config key "${key}" already exists in group "${group.slug}"`);
    }

    const now = new Date();
    const doc: ConfigEntryDoc = {
      _id: new ObjectId(),
      groupId: group._id,
      key,
      value: input.value !== undefined ? input.value : null,
      defaultValue: input.defaultValue !== undefined ? input.defaultValue : null,
      description: input.description?.trim() ?? '',
      isSecret: input.isSecret ?? false,
      isDeleted: false,
      deletedAt: null,
      deletedBy: null,
      deletedByName: null,
      createdAt: now,
      updatedAt: now,
      ...createStamp(actor),
    };

    await this.configs.insertOne(doc);
    await this.writeLog({
      entityType: 'config',
      entityId: doc._id,
      groupId: group._id,
      configKey: doc.key,
      action: 'create',
      before: null,
      after: snapshotConfigForLog(doc),
      actor,
      updatedAt: now,
    });

    return serializeConfigEntry(doc);
  }

  public async listConfigs(
    groupId: string,
    query: ListConfigsQuery = {}
  ): Promise<ConfigEntryResponse[]> {
    const group = await this.findGroupOrThrow(groupId, Boolean(query.includeDeleted));
    const filter: Filter<ConfigEntryDoc> = { groupId: group._id };

    if (!query.includeDeleted) {
      filter.isDeleted = false;
    }
    if (query.search && query.search.trim()) {
      const pattern = new RegExp(escapeRegex(query.search.trim()), 'i');
      filter.$or = [{ key: pattern }, { description: pattern }];
    }

    const docs = await this.configs.find(filter).sort({ key: 1 }).toArray();
    return docs.map(serializeConfigEntry);
  }

  public async getGroupConfigMap(groupId: string): Promise<GroupConfigMapResponse> {
    const group = await this.findGroupOrThrow(groupId, false);
    const docs = await this.configs
      .find({ groupId: group._id, isDeleted: false })
      .sort({ key: 1 })
      .toArray();

    const entries = docs.map(serializeConfigEntry);
    const config: Record<string, ConfigValue> = {};
    for (const entry of entries) {
      config[entry.key] = entry.effectiveValue;
    }

    return {
      group: serializeGroup(group),
      config,
      entries,
    };
  }

  public async getConfigById(
    groupId: string,
    configId: string,
    includeDeleted = false
  ): Promise<ConfigEntryResponse> {
    const group = await this.findGroupOrThrow(groupId, includeDeleted);
    const _id = parseObjectId(configId, 'configId');
    const filter: Filter<ConfigEntryDoc> = includeDeleted
      ? { _id, groupId: group._id }
      : { _id, groupId: group._id, isDeleted: false };

    const doc = await this.configs.findOne(filter);
    if (!doc) {
      throw new NotFoundError('Config entry not found');
    }
    return serializeConfigEntry(doc);
  }

  public async updateConfig(
    groupId: string,
    configId: string,
    input: UpdateConfigInput,
    actor: Actor | null = null
  ): Promise<ConfigEntryResponse> {
    const group = await this.findGroupOrThrow(groupId, false);
    const _id = parseObjectId(configId, 'configId');

    const current = await this.configs.findOne({ _id, groupId: group._id, isDeleted: false });
    if (!current) {
      throw new NotFoundError('Config entry not found');
    }

    const updates: Partial<ConfigEntryDoc> = {};

    if (input.key !== undefined) {
      const key = input.key.trim();
      if (!key) {
        throw new BadRequestError('Config key cannot be empty');
      }
      if (key !== current.key) {
        const conflict = await this.configs.findOne({
          groupId: group._id,
          key,
          isDeleted: false,
          _id: { $ne: current._id },
        });
        if (conflict) {
          throw new ConflictError(`Config key "${key}" already exists in group "${group.slug}"`);
        }
      }
      updates.key = key;
    }

    if (input.value !== undefined) {
      updates.value = input.value;
    }
    if (input.defaultValue !== undefined) {
      updates.defaultValue = input.defaultValue;
    }
    if (input.description !== undefined) {
      updates.description = input.description.trim();
    }
    if (input.isSecret !== undefined) {
      updates.isSecret = input.isSecret;
    }

    if (Object.keys(updates).length === 0) {
      return serializeConfigEntry(current);
    }

    const now = new Date();
    updates.updatedAt = now;
    Object.assign(updates, updateStamp(actor));

    const updated = await this.configs.findOneAndUpdate(
      { _id: current._id, groupId: group._id, isDeleted: false },
      { $set: updates },
      { returnDocument: 'after' }
    );

    if (!updated) {
      throw new NotFoundError('Config entry not found');
    }

    await this.writeLog({
      entityType: 'config',
      entityId: updated._id,
      groupId: group._id,
      configKey: updated.key,
      action: 'update',
      before: snapshotConfigForLog(current),
      after: snapshotConfigForLog(updated),
      actor,
      updatedAt: now,
    });

    return serializeConfigEntry(updated);
  }

  public async softDeleteConfig(
    groupId: string,
    configId: string,
    actor: Actor | null = null
  ): Promise<ConfigEntryResponse> {
    const group = await this.findGroupOrThrow(groupId, false);
    const _id = parseObjectId(configId, 'configId');

    const current = await this.configs.findOne({ _id, groupId: group._id, isDeleted: false });
    if (!current) {
      throw new NotFoundError('Config entry not found');
    }

    const now = new Date();
    const updated = await this.configs.findOneAndUpdate(
      { _id: current._id, groupId: group._id, isDeleted: false },
      {
        $set: {
          isDeleted: true,
          deletedAt: now,
          updatedAt: now,
          ...deleteStamp(actor),
        },
      },
      { returnDocument: 'after' }
    );

    if (!updated) {
      throw new NotFoundError('Config entry not found');
    }

    await this.writeLog({
      entityType: 'config',
      entityId: updated._id,
      groupId: group._id,
      configKey: updated.key,
      action: 'soft_delete',
      before: snapshotConfigForLog(current),
      after: snapshotConfigForLog(updated),
      actor,
      updatedAt: now,
    });

    return serializeConfigEntry(updated);
  }

  public async restoreConfig(groupId: string, configId: string, actor: Actor | null = null): Promise<ConfigEntryResponse> {
    const group = await this.findGroupOrThrow(groupId, false);
    const _id = parseObjectId(configId, 'configId');

    const current = await this.configs.findOne({ _id, groupId: group._id, isDeleted: true });
    if (!current) {
      throw new NotFoundError('Deleted config entry not found');
    }

    const conflict = await this.configs.findOne({
      groupId: group._id,
      key: current.key,
      isDeleted: false,
      _id: { $ne: current._id },
    });
    if (conflict) {
      throw new ConflictError(
        `Cannot restore config because key "${current.key}" already exists in group "${group.slug}"`
      );
    }

    const now = new Date();
    const updated = await this.configs.findOneAndUpdate(
      { _id: current._id, groupId: group._id, isDeleted: true },
      {
        $set: {
          isDeleted: false,
          deletedAt: null,
          deletedBy: null,
          deletedByName: null,
          updatedAt: now,
          ...updateStamp(actor),
        },
      },
      { returnDocument: 'after' }
    );

    if (!updated) {
      throw new NotFoundError('Deleted config entry not found');
    }

    await this.writeLog({
      entityType: 'config',
      entityId: updated._id,
      groupId: group._id,
      configKey: updated.key,
      action: 'restore',
      before: snapshotConfigForLog(current),
      after: snapshotConfigForLog(updated),
      actor,
      updatedAt: now,
    });

    return serializeConfigEntry(updated);
  }

  public async listLogs(query: ListLogsQuery = {}): Promise<PaginatedLogsResponse> {
    const filter: Filter<ConfigLogDoc> = {};

    if (query.groupId) {
      filter.groupId = parseObjectId(query.groupId, 'groupId');
    }
    if (query.entityId) {
      filter.entityId = parseObjectId(query.entityId, 'entityId');
    }
    if (query.entityType) {
      filter.entityType = query.entityType;
    }
    if (query.action) {
      filter.action = query.action;
    }

    const page = Math.max(1, query.page ?? 1);
    const limit = Math.min(100, Math.max(1, query.limit ?? 50));
    const skip = (page - 1) * limit;

    const [docs, total] = await Promise.all([
      this.logs.find(filter).sort({ updatedAt: -1, _id: -1 }).skip(skip).limit(limit).toArray(),
      this.logs.countDocuments(filter),
    ]);

    return {
      items: docs.map(serializeConfigLog),
      total,
      page,
      limit,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    };
  }
}
