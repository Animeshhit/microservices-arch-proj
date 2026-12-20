import { randomUUID } from 'node:crypto';
import type { PostgresClient } from '@app/core/db';
import { BadRequestError, ConflictError, NotFoundError } from '@app/core/errors';
import type { NeonStorageProvider } from '@app/core/storage';
import type { PaginatedResult } from '@app/core/types';
import type { UploadInput } from '@app/core/upload';
import type {
  CreateProductInput,
  ListProductsQuery,
  Product,
  ProductImage,
  ProductRow,
  ProductSortField,
  UpdateProductInput,
} from './types.js';

export const MAX_IMAGES_PER_PRODUCT = 10;
export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
export const ALLOWED_IMAGE_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
  'image/avif',
];

const SORT_COLUMNS: Record<ProductSortField, string> = {
  createdAt: 'created_at',
  updatedAt: 'updated_at',
  name: 'LOWER(name)',
  price: 'price',
  stock: 'stock',
};

const UNIQUE_VIOLATION = '23505';

/** Only what ProductService needs, so both the Node (pg) and Worker (Neon HTTP) runtimes can plug in. */
export type ProductDb = Pick<PostgresClient, 'query'>;
export type ProductStorage = Pick<NeonStorageProvider, 'save' | 'delete' | 'url'>;

export interface ProductServiceOptions {
  db: ProductDb;
  storage: ProductStorage;
}

function nullIfBlank(value: string | null | undefined): string | null {
  const trimmed = value?.trim();
  return trimmed ? trimmed : null;
}

function escapeLike(value: string): string {
  return value.replace(/[\\%_]/g, (char) => `\\${char}`);
}

export class ProductService {
  private readonly db: ProductDb;
  private readonly storage: ProductStorage;

  constructor(options: ProductServiceOptions) {
    this.db = options.db;
    this.storage = options.storage;
  }

  // ---------------- Create / Read / Update / Delete ----------------

  public async create(input: CreateProductInput, userId: string | null): Promise<Product> {
    try {
      const result = await this.db.query<ProductRow>(
        `INSERT INTO products (name, sku, description, price, currency, stock, status, attributes, created_by)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8::jsonb, $9)
         RETURNING *`,
        [
          input.name.trim(),
          nullIfBlank(input.sku),
          nullIfBlank(input.description),
          Math.round((input.price ?? 0) * 100) / 100,
          (input.currency ?? 'INR').toUpperCase(),
          input.stock ?? 0,
          input.status ?? 'active',
          JSON.stringify(input.attributes ?? {}),
          userId,
        ]
      );
      return this.toProduct(result.rows[0]!);
    } catch (err) {
      throw this.mapDbError(err);
    }
  }

  public async list(query: ListProductsQuery): Promise<PaginatedResult<Product>> {
    const page = Math.max(1, query.page ?? 1);
    const limit = Math.min(100, Math.max(1, query.limit ?? 20));
    const where: string[] = [];
    const params: unknown[] = [];

    const deleted = query.deleted ?? 'exclude';
    if (deleted === 'exclude') where.push('is_deleted = FALSE');
    if (deleted === 'only') where.push('is_deleted = TRUE');

    if (query.status) {
      params.push(query.status);
      where.push(`status = $${params.length}`);
    }
    const search = query.search?.trim();
    if (search) {
      params.push(`%${escapeLike(search)}%`);
      const ref = `$${params.length}`;
      where.push(`(name ILIKE ${ref} OR sku ILIKE ${ref} OR description ILIKE ${ref})`);
    }

    const whereSql = where.length > 0 ? `WHERE ${where.join(' AND ')}` : '';
    const sortColumn = SORT_COLUMNS[query.sort ?? 'createdAt'];
    const direction = query.order === 'asc' ? 'ASC' : 'DESC';

    const countResult = await this.db.query<{ total: string }>(
      `SELECT COUNT(*) AS total FROM products ${whereSql}`,
      params
    );
    const total = Number(countResult.rows[0]?.total ?? 0);

    const rows = await this.db.query<ProductRow>(
      `SELECT * FROM products ${whereSql}
       ORDER BY ${sortColumn} ${direction}, id
       LIMIT ${limit} OFFSET ${(page - 1) * limit}`,
      params
    );

    return {
      items: await Promise.all(rows.rows.map((row) => this.toProduct(row))),
      total,
      page,
      limit,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    };
  }

  public async get(id: string, options: { includeDeleted?: boolean } = {}): Promise<Product> {
    return this.toProduct(await this.getRow(id, options.includeDeleted ?? false));
  }

  public async update(id: string, patch: UpdateProductInput): Promise<Product> {
    const sets: string[] = [];
    const params: unknown[] = [];
    const set = (column: string, value: unknown, cast = '') => {
      params.push(value);
      sets.push(`${column} = $${params.length}${cast}`);
    };

    if (patch.name !== undefined) set('name', patch.name.trim());
    if (patch.sku !== undefined) set('sku', nullIfBlank(patch.sku));
    if (patch.description !== undefined) set('description', nullIfBlank(patch.description));
    if (patch.price !== undefined) set('price', Math.round(patch.price * 100) / 100);
    if (patch.currency !== undefined) set('currency', patch.currency.toUpperCase());
    if (patch.stock !== undefined) set('stock', patch.stock);
    if (patch.status !== undefined) set('status', patch.status);
    if (patch.attributes !== undefined) set('attributes', JSON.stringify(patch.attributes), '::jsonb');

    if (sets.length === 0) {
      throw new BadRequestError('No updatable fields provided');
    }

    params.push(id);
    try {
      const result = await this.db.query<ProductRow>(
        `UPDATE products SET ${sets.join(', ')}, updated_at = NOW()
         WHERE id = $${params.length} AND is_deleted = FALSE
         RETURNING *`,
        params
      );
      if (result.rows.length === 0) throw new NotFoundError('Product not found');
      return this.toProduct(result.rows[0]!);
    } catch (err) {
      throw this.mapDbError(err);
    }
  }

  /** Soft delete: the row and its images are kept so the product can be restored. */
  public async softDelete(id: string): Promise<Product> {
    const result = await this.db.query<ProductRow>(
      `UPDATE products SET is_deleted = TRUE, deleted_at = NOW(), updated_at = NOW()
       WHERE id = $1 AND is_deleted = FALSE
       RETURNING *`,
      [id]
    );
    if (result.rows.length === 0) throw new NotFoundError('Product not found');
    return this.toProduct(result.rows[0]!);
  }

  public async restore(id: string): Promise<Product> {
    try {
      const result = await this.db.query<ProductRow>(
        `UPDATE products SET is_deleted = FALSE, deleted_at = NULL, updated_at = NOW()
         WHERE id = $1 AND is_deleted = TRUE
         RETURNING *`,
        [id]
      );
      if (result.rows.length === 0) throw new NotFoundError('Deleted product not found');
      return this.toProduct(result.rows[0]!);
    } catch (err) {
      throw this.mapDbError(err);
    }
  }

  // ---------------- Images ----------------

  public async addImages(id: string, files: UploadInput[]): Promise<Product> {
    if (files.length === 0) throw new BadRequestError('No files uploaded');
    const existing = await this.getRow(id, false);
    if (existing.images.length + files.length > MAX_IMAGES_PER_PRODUCT) {
      throw new BadRequestError(
        `A product can have at most ${MAX_IMAGES_PER_PRODUCT} images (it has ${existing.images.length})`
      );
    }

    const uploaded: ProductImage[] = [];
    try {
      for (const file of files) {
        const saved = await this.storage.save({ ...file, folder: `products/${id}` });
        uploaded.push({
          id: randomUUID(),
          key: saved.key,
          name: file.originalName,
          mimeType: saved.mimeType,
          size: saved.size,
          uploadedAt: new Date().toISOString(),
        });
      }

      // Atomic append, safe against concurrent uploads to the same product.
      const result = await this.db.query<ProductRow>(
        `UPDATE products SET images = images || $2::jsonb, updated_at = NOW()
         WHERE id = $1 AND is_deleted = FALSE
         RETURNING *`,
        [id, JSON.stringify(uploaded)]
      );
      if (result.rows.length === 0) throw new NotFoundError('Product not found');
      return this.toProduct(result.rows[0]!);
    } catch (err) {
      // Do not leave orphaned objects in the bucket if the DB write fails.
      await Promise.allSettled(uploaded.map((image) => this.storage.delete(image.key)));
      throw err;
    }
  }

  public async removeImage(id: string, imageId: string): Promise<Product> {
    const existing = await this.getRow(id, false);
    const image = existing.images.find((candidate) => candidate.id === imageId);
    if (!image) throw new NotFoundError('Image not found');

    const result = await this.db.query<ProductRow>(
      `UPDATE products
       SET images = COALESCE(
             (SELECT jsonb_agg(elem) FROM jsonb_array_elements(images) elem WHERE elem->>'id' <> $2),
             '[]'::jsonb
           ),
           updated_at = NOW()
       WHERE id = $1 AND is_deleted = FALSE
       RETURNING *`,
      [id, imageId]
    );
    if (result.rows.length === 0) throw new NotFoundError('Product not found');

    // Best effort: the DB is the source of truth, a stray object is harmless.
    await this.storage.delete(image.key).catch(() => undefined);
    return this.toProduct(result.rows[0]!);
  }

  // ---------------- Internals ----------------

  private async getRow(id: string, includeDeleted: boolean): Promise<ProductRow> {
    const result = await this.db.query<ProductRow>(
      `SELECT * FROM products WHERE id = $1 ${includeDeleted ? '' : 'AND is_deleted = FALSE'}`,
      [id]
    );
    const row = result.rows[0];
    if (!row) throw new NotFoundError('Product not found');
    return row;
  }

  private async toProduct(row: ProductRow): Promise<Product> {
    const images = await Promise.all(
      row.images.map(async (image) => ({ ...image, url: await this.storage.url(image.key) }))
    );
    return {
      id: row.id,
      name: row.name,
      sku: row.sku,
      description: row.description,
      price: Number(row.price),
      currency: row.currency.trim(),
      stock: row.stock,
      status: row.status,
      attributes: row.attributes,
      images,
      createdBy: row.created_by,
      isDeleted: row.is_deleted,
      deletedAt: row.deleted_at ? row.deleted_at.toISOString() : null,
      createdAt: row.created_at.toISOString(),
      updatedAt: row.updated_at.toISOString(),
    };
  }

  private mapDbError(err: unknown): unknown {
    if ((err as { code?: string }).code === UNIQUE_VIOLATION) {
      return new ConflictError('A product with this SKU already exists');
    }
    return err;
  }
}
