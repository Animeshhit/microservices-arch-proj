import { booleanString, uuidSchema, z } from '@app/core/validation';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(3)
  .max(255)
  .regex(EMAIL_PATTERN, 'Please provide a valid email address');

const nameSchema = z.string().trim().min(1, 'Name is required').max(120);
const newPasswordSchema = z.string().min(6, 'Password must be at least 6 characters long').max(255);

/** Blank -> null; otherwise a normalized http(s) URL without a trailing slash. */
const serviceUrlSchema = z
  .string()
  .max(500)
  .nullable()
  .transform((raw, ctx) => {
    const trimmed = raw?.trim().replace(/\/+$/, '');
    if (!trimmed) return null;
    try {
      const parsed = new URL(trimmed);
      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
        ctx.addIssue({ code: 'custom', message: 'Service URL must start with http:// or https://' });
        return z.NEVER;
      }
      return parsed.origin + parsed.pathname.replace(/\/+$/, '');
    } catch {
      ctx.addIssue({ code: 'custom', message: 'Please provide a valid service URL' });
      return z.NEVER;
    }
  });

export const userRoleSchema = z.enum(['admin', 'user', 'service']);
export const accountStatusSchema = z.enum(['active', 'inactive', 'disabled']);

export const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, 'Password is required').max(255),
});

export const registerSchema = z.object({
  name: nameSchema,
  email: emailSchema,
  password: newPasswordSchema,
  role: z.enum(['user', 'service']).optional(),
  serviceUrl: serviceUrlSchema.optional(),
});

export const updateUserSchema = z.object({
  name: nameSchema.optional(),
  email: emailSchema.optional(),
  password: newPasswordSchema.optional(),
  serviceUrl: serviceUrlSchema.optional(),
});

export const updateServiceStatusSchema = z.object({ status: accountStatusSchema });

export const listUsersQuerySchema = z.object({
  role: userRoleSchema.optional(),
  includeDeleted: booleanString.optional(),
  search: z.string().optional(),
});

export const userIdParamsSchema = z.object({ userId: uuidSchema });
export const serviceIdParamsSchema = z.object({ serviceId: uuidSchema });

export type LoginInput = z.infer<typeof loginSchema>;
export type RegisterInput = z.infer<typeof registerSchema>;
export type UpdateUserInput = z.infer<typeof updateUserSchema>;
export type UpdateServiceStatusInput = z.infer<typeof updateServiceStatusSchema>;
export type ListUsersQuery = z.infer<typeof listUsersQuerySchema>;
