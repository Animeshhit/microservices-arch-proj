export interface PostImageRow {
  id: string;
  post_id: string;
  user_id: string;
  storage_key: string;
  original_name: string;
  mime_type: string;
  size_bytes: number;
  url: string;
  caption: string | null;
  sort_order: number;
  is_deleted: boolean;
  deleted_at: Date | null;
  deleted_by: string | null;
  created_at: Date;
}

export interface PostImage {
  id: string;
  postId: string;
  userId: string;
  storageKey: string;
  originalName: string;
  mimeType: string;
  sizeBytes: number;
  url: string;
  caption: string | null;
  sortOrder: number;
  isDeleted: boolean;
  deletedAt: string | null;
  deletedBy: string | null;
  createdAt: string;
}

export interface UploadPostImageInput {
  userId?: string;
  originalName: string;
  mimeType: string;
  dataBase64: string;
  caption?: string | null;
  sortOrder?: number;
}

export interface PresignPostImageInput {
  userId?: string;
  originalName: string;
  mimeType: string;
  sizeBytes?: number;
  expiresIn?: number;
}

export interface CompletePostImageUploadInput {
  userId?: string;
  storageKey: string;
  originalName: string;
  mimeType: string;
  sizeBytes: number;
  caption?: string | null;
  sortOrder?: number;
}

export interface ListImagesQuery {
  userId?: string;
  includeDeleted?: boolean;
  page?: number;
  limit?: number;
}

export interface ListPostImagesQuery {
  includeDeleted?: boolean;
}

export interface DeleteImageQuery {
  deletedBy?: string;
}

export interface PaginatedPostImages {
  items: PostImage[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export function mapPostImageRow(row: PostImageRow, freshUrl?: string): PostImage {
  return {
    id: row.id,
    postId: row.post_id,
    userId: row.user_id,
    storageKey: row.storage_key,
    originalName: row.original_name,
    mimeType: row.mime_type,
    sizeBytes: Number(row.size_bytes),
    url: freshUrl ?? row.url,
    caption: row.caption ?? null,
    sortOrder: Number(row.sort_order),
    isDeleted: Boolean(row.is_deleted),
    deletedAt:
      row.deleted_at instanceof Date
        ? row.deleted_at.toISOString()
        : row.deleted_at
          ? String(row.deleted_at)
          : null,
    deletedBy: row.deleted_by ?? null,
    createdAt:
      row.created_at instanceof Date ? row.created_at.toISOString() : String(row.created_at),
  };
}
