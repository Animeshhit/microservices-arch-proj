import { z } from 'zod';
import { AppError } from '../errors/index.js';

export { z };

/**
 * Parses `data` with a zod schema and returns the typed (and coerced/transformed) result.
 * Failures throw the standard 400 VALIDATION_ERROR so every service returns the same error shape.
 */
export function parseWith<T extends z.ZodType>(schema: T, data: unknown): z.infer<T> {
  const result = schema.safeParse(data);
  if (!result.success) {
    const first = result.error.issues[0];
    const where = first?.path.length ? `${first.path.join('.')}: ` : '';
    throw new AppError(
      `${where}${first?.message ?? 'Invalid request'}`,
      400,
      'VALIDATION_ERROR',
      result.error.issues
    );
  }
  return result.data;
}

/** Query-string boolean: accepts "true" / "false" (as Fastify's AJV coercion did). */
export const booleanString = z.enum(['true', 'false']).transform((value) => value === 'true');

/** Route param / body field that must be a UUID. */
export const uuidSchema = z.uuid();
