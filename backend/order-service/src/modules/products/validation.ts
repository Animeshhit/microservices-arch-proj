import { booleanString, uuidSchema, z } from '@app/core/validation';

const productStatus = z.enum(['draft', 'active', 'archived']);

const productFields = {
  name: z.string().min(1).max(200),
  sku: z.string().max(100).nullable(),
  description: z.string().max(5000).nullable(),
  price: z.number().min(0).max(1_000_000_000),
  currency: z.string().regex(/^[A-Za-z]{3}$/),
  stock: z.number().int().min(0).max(1_000_000_000),
  status: productStatus,
  // Schema-less, capped so one product cannot bloat the table.
  attributes: z
    .record(z.string(), z.unknown())
    .refine((value) => Object.keys(value).length <= 50, 'attributes: at most 50 properties'),
};

export const createProductSchema = z.object(productFields).partial().required({ name: true });
export const updateProductSchema = z.object(productFields).partial();

export const listProductsQuerySchema = z.object({
  search: z.string().max(200).optional(),
  status: productStatus.optional(),
  deleted: z.enum(['exclude', 'include', 'only']).optional(),
  page: z.coerce.number().int().min(1).optional(),
  limit: z.coerce.number().int().min(1).max(100).optional(),
  sort: z.enum(['createdAt', 'updatedAt', 'name', 'price', 'stock']).optional(),
  order: z.enum(['asc', 'desc']).optional(),
});

export const getProductQuerySchema = z.object({ includeDeleted: booleanString.optional() });

export const productIdParamsSchema = z.object({ id: uuidSchema });
export const productImageParamsSchema = z.object({ id: uuidSchema, imageId: uuidSchema });

export type ProductStatus = z.infer<typeof productStatus>;
export type CreateProductInput = z.infer<typeof createProductSchema>;
export type UpdateProductInput = z.infer<typeof updateProductSchema>;
export type ListProductsQuery = z.infer<typeof listProductsQuerySchema>;
export type DeletedFilter = NonNullable<ListProductsQuery['deleted']>;
export type ProductSortField = NonNullable<ListProductsQuery['sort']>;
