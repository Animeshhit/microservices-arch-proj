import { randomUUID } from 'node:crypto';
import { BadRequestError, ConflictError, NotFoundError } from '@app/core/errors';
import type { NeonStorageProvider } from '@app/core/storage';
import type { PaginatedResult } from '@app/core/types';
import type { UploadInput } from '@app/core/upload';
// Types only: a value import from the Node client would bundle its runtime into the Worker.
import type { Prisma, PrismaClient, Product as ProductModel } from '../../generated/node/client.js';
import type { Product, ProductImage } from './types.js';
import type {
  CreateProductInput,
  ListProductsQuery,
  ProductStatus,
  UpdateProductInput,
} from './validation.js';

export const MAX_IMAGES_PER_PRODUCT = 10;
export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
export const ALLOWED_IMAGE_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
  'image/avif',
];

/**
 * Only what ProductService needs. The Node (Fastify) and Worker runtimes each generate their own
 * Prisma client from the same schema; the Worker passes its client across this boundary with a cast
 * (the two generated classes are runtime-identical but nominally distinct types).
 */
export type ProductPrisma = Pick<PrismaClient, 'product' | '$executeRaw'>;
export type ProductStorage = Pick<NeonStorageProvider, 'save' | 'delete' | 'url'>;

export interface ProductServiceOptions {
  prisma: ProductPrisma;
  storage: ProductStorage;
}

function nullIfBlank(value: string | null | undefined): string | null {
  const trimmed = value?.trim();
  return trimmed ? trimmed : null;
}

const roundMoney = (value: number): number => Math.round(value * 100) / 100;

/** Prisma error code (P2002, P2025, ...). Duck-typed so it works with both generated clients. */
function prismaCode(err: unknown): string | undefined {
  if (err && typeof err === 'object' && 'code' in err && 'clientVersion' in err) {
    return String(err.code);
  }
  return undefined;
}

export class ProductService {
  private readonly prisma: ProductPrisma;
  private readonly storage: ProductStorage;

  constructor(options: ProductServiceOptions) {
    this.prisma = options.prisma;
    this.storage = options.storage;
  }

  // ---------------- Create / Read / Update / Delete ----------------

  public async create(input: CreateProductInput, userId: string | null): Promise<Product> {
    try {
      const row = await this.prisma.product.create({
        data: {
          name: input.name.trim(),
          sku: nullIfBlank(input.sku),
          description: nullIfBlank(input.description),
          price: roundMoney(input.price ?? 0),
          currency: (input.currency ?? 'INR').toUpperCase(),
          stock: input.stock ?? 0,
          status: input.status ?? 'active',
          attributes: (input.attributes ?? {}) as Prisma.InputJsonObject,
          createdBy: userId,
        },
      });
      return this.toProduct(row);
    } catch (err) {
      throw this.mapDbError(err);
    }
  }

  public async list(query: ListProductsQuery): Promise<PaginatedResult<Product>> {
    const page = Math.max(1, query.page ?? 1);
    const limit = Math.min(100, Math.max(1, query.limit ?? 20));

    const where: Prisma.ProductWhereInput = {};
    const deleted = query.deleted ?? 'exclude';
    if (deleted === 'exclude') where.isDeleted = false;
    if (deleted === 'only') where.isDeleted = true;
    if (query.status) where.status = query.status;

    const search = query.search?.trim();
    if (search) {
      // Prisma escapes LIKE wildcards in `contains`.
      where.OR = [
        { name: { contains: search, mode: 'insensitive' } },
        { sku: { contains: search, mode: 'insensitive' } },
        { description: { contains: search, mode: 'insensitive' } },
      ];
    }

    const direction = query.order === 'asc' ? 'asc' : 'desc';
    const [total, rows] = await Promise.all([
      this.prisma.product.count({ where }),
      this.prisma.product.findMany({
        where,
        orderBy: [{ [query.sort ?? 'createdAt']: direction }, { id: 'asc' }],
        take: limit,
        skip: (page - 1) * limit,
      }),
    ]);

    return {
      items: await Promise.all(rows.map((row) => this.toProduct(row))),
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
    const data: Prisma.ProductUpdateInput = {};
    if (patch.name !== undefined) data.name = patch.name.trim();
    if (patch.sku !== undefined) data.sku = nullIfBlank(patch.sku);
    if (patch.description !== undefined) data.description = nullIfBlank(patch.description);
    if (patch.price !== undefined) data.price = roundMoney(patch.price);
    if (patch.currency !== undefined) data.currency = patch.currency.toUpperCase();
    if (patch.stock !== undefined) data.stock = patch.stock;
    if (patch.status !== undefined) data.status = patch.status;
    if (patch.attributes !== undefined) data.attributes = patch.attributes as Prisma.InputJsonObject;

    if (Object.keys(data).length === 0) {
      throw new BadRequestError('No updatable fields provided');
    }

    try {
      return this.toProduct(
        await this.prisma.product.update({ where: { id, isDeleted: false }, data })
      );
    } catch (err) {
      throw this.mapDbError(err);
    }
  }

  /** Soft delete: the row and its images are kept so the product can be restored. */
  public async softDelete(id: string): Promise<Product> {
    try {
      return this.toProduct(
        await this.prisma.product.update({
          where: { id, isDeleted: false },
          data: { isDeleted: true, deletedAt: new Date() },
        })
      );
    } catch (err) {
      throw this.mapDbError(err);
    }
  }

  public async restore(id: string): Promise<Product> {
    try {
      return this.toProduct(
        await this.prisma.product.update({
          where: { id, isDeleted: true },
          data: { isDeleted: false, deletedAt: null },
        })
      );
    } catch (err) {
      throw this.mapDbError(err, 'Deleted product not found');
    }
  }

  // ---------------- Images ----------------

  public async addImages(id: string, files: UploadInput[]): Promise<Product> {
    if (files.length === 0) throw new BadRequestError('No files uploaded');
    const existing = this.imagesOf(await this.getRow(id, false));
    if (existing.length + files.length > MAX_IMAGES_PER_PRODUCT) {
      throw new BadRequestError(
        `A product can have at most ${MAX_IMAGES_PER_PRODUCT} images (it has ${existing.length})`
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

      // Atomic append in SQL, safe against concurrent uploads to the same product.
      const updated = await this.prisma.$executeRaw`
        UPDATE products SET images = images || ${JSON.stringify(uploaded)}::jsonb, updated_at = NOW()
        WHERE id = ${id}::uuid AND is_deleted = FALSE`;
      if (updated === 0) throw new NotFoundError('Product not found');
      return this.toProduct(await this.getRow(id, false));
    } catch (err) {
      // Do not leave orphaned objects in the bucket if the DB write fails.
      await Promise.allSettled(uploaded.map((image) => this.storage.delete(image.key)));
      throw err;
    }
  }

  public async removeImage(id: string, imageId: string): Promise<Product> {
    const image = this.imagesOf(await this.getRow(id, false)).find(
      (candidate) => candidate.id === imageId
    );
    if (!image) throw new NotFoundError('Image not found');

    const updated = await this.prisma.$executeRaw`
      UPDATE products
      SET images = COALESCE(
            (SELECT jsonb_agg(elem) FROM jsonb_array_elements(images) elem WHERE elem->>'id' <> ${imageId}::text),
            '[]'::jsonb
          ),
          updated_at = NOW()
      WHERE id = ${id}::uuid AND is_deleted = FALSE`;
    if (updated === 0) throw new NotFoundError('Product not found');

    // Best effort: the DB is the source of truth, a stray object is harmless.
    await this.storage.delete(image.key).catch(() => undefined);
    return this.toProduct(await this.getRow(id, false));
  }

  // ---------------- Internals ----------------

  private async getRow(id: string, includeDeleted: boolean): Promise<ProductModel> {
    const row = await this.prisma.product.findFirst({
      where: includeDeleted ? { id } : { id, isDeleted: false },
    });
    if (!row) throw new NotFoundError('Product not found');
    return row;
  }

  private imagesOf(row: ProductModel): ProductImage[] {
    return row.images as unknown as ProductImage[];
  }

  private async toProduct(row: ProductModel): Promise<Product> {
    const images = await Promise.all(
      this.imagesOf(row).map(async (image) => ({ ...image, url: await this.storage.url(image.key) }))
    );
    return {
      id: row.id,
      name: row.name,
      sku: row.sku,
      description: row.description,
      price: row.price.toNumber(),
      currency: row.currency.trim(),
      stock: row.stock,
      status: row.status as ProductStatus,
      attributes: row.attributes as Record<string, unknown>,
      images,
      createdBy: row.createdBy,
      isDeleted: row.isDeleted,
      deletedAt: row.deletedAt ? row.deletedAt.toISOString() : null,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
    };
  }

  private mapDbError(err: unknown, notFoundMessage = 'Product not found'): unknown {
    switch (prismaCode(err)) {
      case 'P2002':
        return new ConflictError('A product with this SKU already exists');
      case 'P2025':
        return new NotFoundError(notFoundMessage);
      default:
        return err;
    }
  }
}
