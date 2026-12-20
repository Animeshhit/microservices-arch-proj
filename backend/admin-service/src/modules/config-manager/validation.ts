import { booleanString, z } from '../../core/validation.js';
import type { ConfigValue } from './types.js';

// Any JSON value (string, number, boolean, object, array, null) passes through untouched.
const configValue = z.custom<ConfigValue>(() => true);

const groupFields = {
  name: z.string().min(1).max(120),
  slug: z.string().min(1).max(120),
  description: z.string().max(500),
};

const configFields = {
  key: z.string().min(1).max(200),
  value: configValue,
  defaultValue: configValue,
  description: z.string().max(500),
  isSecret: z.boolean(),
};

export const createGroupSchema = z.object(groupFields).partial().required({ name: true });
export const updateGroupSchema = z.object(groupFields).partial();

export const createConfigSchema = z.object(configFields).partial().required({ key: true });
export const updateConfigSchema = z.object(configFields).partial();

const searchQuery = {
  includeDeleted: booleanString.optional(),
  search: z.string().optional(),
};

export const listGroupsQuerySchema = z.object(searchQuery);
export const listConfigsQuerySchema = z.object(searchQuery);
export const includeDeletedQuerySchema = z.object({ includeDeleted: booleanString.optional() });

export const listLogsQuerySchema = z.object({
  groupId: z.string().min(1).optional(),
  entityId: z.string().min(1).optional(),
  entityType: z.enum(['group', 'config']).optional(),
  action: z.enum(['create', 'update', 'soft_delete', 'restore']).optional(),
  page: z.coerce.number().int().min(1).optional(),
  limit: z.coerce.number().int().min(1).max(100).optional(),
});

export const groupParamsSchema = z.object({ groupId: z.string().min(1) });
export const configParamsSchema = z.object({
  groupId: z.string().min(1),
  configId: z.string().min(1),
});
