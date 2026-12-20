import type { ProductStatus } from './validation.js';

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
