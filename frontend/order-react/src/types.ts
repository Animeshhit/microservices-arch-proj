/** Contract between shell-frontend (host) and every remote. */
export interface ShellUser {
  sub: string;
  email: string;
  name: string;
  role: string;
}

export interface ShellContext {
  /** Route prefix the shell serves this remote under, e.g. "/apps/order". */
  basename: string;
  user: ShellUser;
  /** Current JWT; send as `Authorization: Bearer <token>`. */
  getToken(): string;
  /** Same-origin API prefix proxied by the shell, e.g. "/api". */
  apiBase: string;
  /** Navigate the shell (not the remote's own routes). */
  navigate(to: string): void;
}

export type ProductStatus = 'draft' | 'active' | 'archived';

export interface ProductImage {
  id: string;
  key: string;
  name: string;
  mimeType: string;
  size: number;
  uploadedAt: string;
  /** Presigned, short-lived. */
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
  attributes: Record<string, unknown>;
  images: ProductImage[];
  isDeleted: boolean;
  deletedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ProductInput {
  name: string;
  sku: string | null;
  description: string | null;
  price: number;
  currency: string;
  stock: number;
  status: ProductStatus;
  attributes: Record<string, unknown>;
}

export interface Paginated<T> {
  items: T[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface ListQuery {
  search?: string;
  status?: ProductStatus | '';
  deleted?: 'exclude' | 'only';
  page?: number;
  limit?: number;
  sort?: 'createdAt' | 'updatedAt' | 'name' | 'price' | 'stock';
  order?: 'asc' | 'desc';
}
