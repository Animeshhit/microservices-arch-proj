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
  createdAt: string;
}

export interface UploadPostImageInput {
  originalName: string;
  mimeType: string;
  dataBase64: string;
  caption?: string | null;
  sortOrder?: number;
}

export interface ListImagesQuery {
  page?: number;
  limit?: number;
}

export interface PaginatedPostImages {
  items: PostImage[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export function mapPostImageRow(row: PostImageRow): PostImage {
  return {
    id: row.id,
    postId: row.post_id,
    userId: row.user_id,
    storageKey: row.storage_key,
    originalName: row.original_name,
    mimeType: row.mime_type,
    sizeBytes: Number(row.size_bytes),
    url: row.url,
    caption: row.caption ?? null,
    sortOrder: Number(row.sort_order),
    createdAt:
      row.created_at instanceof Date ? row.created_at.toISOString() : String(row.created_at),
  };
}
