import type { PostImage } from '../post-images/types.js';

export type PostVisibility = 'public' | 'followers' | 'private';

export interface PostRow {
  id: string;
  user_id: string;
  title: string;
  content: string;
  visibility: PostVisibility;
  is_deleted: boolean;
  deleted_at: Date | null;
  deleted_by: string | null;
  created_at: Date;
  updated_at: Date;
}

export interface Post {
  id: string;
  userId: string;
  title: string;
  content: string;
  visibility: PostVisibility;
  isDeleted: boolean;
  deletedAt: string | null;
  deletedBy: string | null;
  createdAt: string;
  updatedAt: string;
  images: PostImage[];
}

export interface CreatePostInput {
  userId?: string;
  title: string;
  content: string;
  visibility?: PostVisibility;
}

export interface UpdatePostInput {
  title?: string;
  content?: string;
  visibility?: PostVisibility;
}

export interface ListPostsQuery {
  userId?: string;
  visibility?: PostVisibility;
  includeDeleted?: boolean;
  page?: number;
  limit?: number;
}

export interface GetPostQuery {
  includeDeleted?: boolean;
}

export interface DeletePostQuery {
  deletedBy?: string;
}

export interface PaginatedPosts {
  items: Post[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export function mapPostRow(row: PostRow, images: PostImage[] = []): Post {
  return {
    id: row.id,
    userId: row.user_id,
    title: row.title,
    content: row.content,
    visibility: row.visibility,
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
    updatedAt:
      row.updated_at instanceof Date ? row.updated_at.toISOString() : String(row.updated_at),
    images,
  };
}
