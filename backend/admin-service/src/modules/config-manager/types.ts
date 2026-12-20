import type { ObjectId } from 'mongodb';

export type ConfigValue = string | number | boolean | Record<string, unknown> | unknown[] | null;

/** Authenticated user that performed a change (from JWT claims). */
export interface Actor {
  email: string;
  name: string;
}

export type LogEntityType = 'group' | 'config';
export type LogAction = 'create' | 'update' | 'soft_delete' | 'restore';

export interface ConfigGroupDoc {
  _id: ObjectId;
  name: string;
  slug: string;
  description: string;
  isDeleted: boolean;
  deletedAt: Date | null;
  deletedBy: string | null;
  deletedByName?: string | null;
  createdAt: Date;
  updatedAt: Date;
  createdBy: string | null;
  createdByName?: string | null;
  updatedBy: string | null;
  updatedByName?: string | null;
}

export interface ConfigEntryDoc {
  _id: ObjectId;
  groupId: ObjectId;
  key: string;
  value: ConfigValue;
  defaultValue: ConfigValue;
  description: string;
  isSecret: boolean;
  isDeleted: boolean;
  deletedAt: Date | null;
  deletedBy: string | null;
  deletedByName?: string | null;
  createdAt: Date;
  updatedAt: Date;
  createdBy: string | null;
  createdByName?: string | null;
  updatedBy: string | null;
  updatedByName?: string | null;
}

export interface ConfigLogChanges {
  before: Record<string, unknown> | null;
  after: Record<string, unknown> | null;
}

export interface ConfigLogDoc {
  _id: ObjectId;
  entityType: LogEntityType;
  entityId: ObjectId;
  groupId: ObjectId;
  configKey: string | null;
  action: LogAction;
  changes: ConfigLogChanges;
  updatedBy: string | null;
  updatedByName?: string | null;
  updatedAt: Date;
}

export interface ConfigGroupResponse {
  id: string;
  name: string;
  slug: string;
  description: string;
  isDeleted: boolean;
  deletedAt: string | null;
  deletedBy: string | null;
  deletedByName?: string | null;
  createdAt: string;
  updatedAt: string;
  createdBy: string | null;
  createdByName?: string | null;
  updatedBy: string | null;
  updatedByName?: string | null;
}

export interface ConfigEntryResponse {
  id: string;
  groupId: string;
  key: string;
  value: ConfigValue;
  defaultValue: ConfigValue;
  effectiveValue: ConfigValue;
  description: string;
  isSecret: boolean;
  isDeleted: boolean;
  deletedAt: string | null;
  deletedBy: string | null;
  deletedByName?: string | null;
  createdAt: string;
  updatedAt: string;
  createdBy: string | null;
  createdByName?: string | null;
  updatedBy: string | null;
  updatedByName?: string | null;
}

export interface ConfigLogResponse {
  id: string;
  entityType: LogEntityType;
  entityId: string;
  groupId: string;
  configKey: string | null;
  action: LogAction;
  changes: ConfigLogChanges;
  updatedBy: string | null;
  updatedByName?: string | null;
  updatedAt: string;
}

export interface CreateGroupInput {
  name: string;
  slug?: string;
  description?: string;
}

export interface UpdateGroupInput {
  name?: string;
  slug?: string;
  description?: string;
}

export interface ListGroupsQuery {
  includeDeleted?: boolean;
  search?: string;
}

export interface CreateConfigInput {
  key: string;
  value?: ConfigValue;
  defaultValue?: ConfigValue;
  description?: string;
  isSecret?: boolean;
}

export interface UpdateConfigInput {
  key?: string;
  value?: ConfigValue;
  defaultValue?: ConfigValue;
  description?: string;
  isSecret?: boolean;
}

export interface ListConfigsQuery {
  includeDeleted?: boolean;
  search?: string;
}

export interface ListLogsQuery {
  groupId?: string;
  entityId?: string;
  entityType?: LogEntityType;
  action?: LogAction;
  page?: number;
  limit?: number;
}

export interface PaginatedLogsResponse {
  items: ConfigLogResponse[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface GroupConfigMapResponse {
  group: ConfigGroupResponse;
  config: Record<string, ConfigValue>;
  entries: ConfigEntryResponse[];
}

export const COLLECTIONS = {
  GROUPS: 'config_groups',
  CONFIGS: 'config_entries',
  LOGS: 'config_logs',
} as const;

export function serializeGroup(doc: ConfigGroupDoc): ConfigGroupResponse {
  return {
    id: doc._id.toHexString(),
    name: doc.name,
    slug: doc.slug,
    description: doc.description,
    isDeleted: doc.isDeleted,
    deletedAt: doc.deletedAt ? doc.deletedAt.toISOString() : null,
    deletedBy: doc.deletedBy,
    deletedByName: doc.deletedByName ?? null,
    createdAt: doc.createdAt.toISOString(),
    updatedAt: doc.updatedAt.toISOString(),
    createdBy: doc.createdBy,
    createdByName: doc.createdByName ?? null,
    updatedBy: doc.updatedBy,
    updatedByName: doc.updatedByName ?? null,
  };
}

export function serializeConfigEntry(doc: ConfigEntryDoc): ConfigEntryResponse {
  const effectiveValue =
    doc.value !== undefined && doc.value !== null ? doc.value : doc.defaultValue;

  return {
    id: doc._id.toHexString(),
    groupId: doc.groupId.toHexString(),
    key: doc.key,
    value: doc.value,
    defaultValue: doc.defaultValue,
    effectiveValue,
    description: doc.description,
    isSecret: doc.isSecret,
    isDeleted: doc.isDeleted,
    deletedAt: doc.deletedAt ? doc.deletedAt.toISOString() : null,
    deletedBy: doc.deletedBy,
    deletedByName: doc.deletedByName ?? null,
    createdAt: doc.createdAt.toISOString(),
    updatedAt: doc.updatedAt.toISOString(),
    createdBy: doc.createdBy,
    createdByName: doc.createdByName ?? null,
    updatedBy: doc.updatedBy,
    updatedByName: doc.updatedByName ?? null,
  };
}

export function serializeConfigLog(doc: ConfigLogDoc): ConfigLogResponse {
  return {
    id: doc._id.toHexString(),
    entityType: doc.entityType,
    entityId: doc.entityId.toHexString(),
    groupId: doc.groupId.toHexString(),
    configKey: doc.configKey,
    action: doc.action,
    changes: doc.changes,
    updatedBy: doc.updatedBy,
    updatedByName: doc.updatedByName ?? null,
    updatedAt: doc.updatedAt.toISOString(),
  };
}
