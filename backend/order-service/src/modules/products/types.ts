export type ProductStatus = 'draft' | 'active' | 'archived';
export type DeletedFilter = 'exclude' | 'include' | 'only';

/** Image metadata persisted in the product row. Only the object `key` is stored, never a URL. */
export interface ProductImage {
  id: string;
  key: string;
  name: string;
  mimeType: string;
  size: number;
  uploadedAt: string;
}

export interface ProductImageView extends ProductImage {
  /** Short-lived presigned URL, generated on every read. */
  url: string;
}

export interface ProductRow {
  id: string;
  name: string;
  sku: string | null;
  description: string | null;
  price: string;
  currency: string;
  stock: number;
  status: ProductStatus;
  attributes: Record<string, unknown>;
  images: ProductImage[];
  created_by: string | null;
  is_deleted: boolean;
  deleted_at: Date | null;
  created_at: Date;
  updated_at: Date;
}

export interface Product {
  id: string;
  name: string;
  sku: string | null;
  description: string | null;
  price: number;
  currency: string;
  stock: number;
  status: ProductStatus;
  /** Free-form, schema-less attributes (color, size, weight, ...). */
  attributes: Record<string, unknown>;
  images: ProductImageView[];
  createdBy: string | null;
  isDeleted: boolean;
  deletedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CreateProductInput {
  name: string;
  sku?: string | null;
  description?: string | null;
  price?: number;
  currency?: string;
  stock?: number;
  status?: ProductStatus;
  attributes?: Record<string, unknown>;
}

export type UpdateProductInput = Partial<CreateProductInput>;

export type ProductSortField = 'createdAt' | 'updatedAt' | 'name' | 'price' | 'stock';

export interface ListProductsQuery {
  search?: string;
  status?: ProductStatus;
  deleted?: DeletedFilter;
  page?: number;
  limit?: number;
  sort?: ProductSortField;
  order?: 'asc' | 'desc';
}
