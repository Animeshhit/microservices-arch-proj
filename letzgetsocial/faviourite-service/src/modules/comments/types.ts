export interface CommentRow {
  id: string;
  post_id: string;
  user_id: string;
  author_name: string;
  body: string;
  parent_id: string | null;
  is_deleted: boolean;
  deleted_at: Date | null;
  deleted_by: string | null;
  created_at: Date;
  updated_at: Date;
}

export interface Comment {
  id: string;
  postId: string;
  userId: string;
  authorName: string;
  body: string;
  parentId: string | null;
  isDeleted: boolean;
  deletedAt: string | null;
  deletedBy: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CreateCommentInput {
  body: string;
  userId?: string;
  authorName?: string;
  parentId?: string | null;
}

export interface UpdateCommentInput {
  body: string;
}

export interface ListCommentsQuery {
  includeDeleted?: boolean;
  page?: number;
  limit?: number;
}

export interface DeleteCommentQuery {
  deletedBy?: string;
}

export interface PaginatedComments {
  items: Comment[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export function mapCommentRow(row: CommentRow): Comment {
  return {
    id: row.id,
    postId: row.post_id,
    userId: row.user_id,
    authorName: row.author_name,
    body: row.body,
    parentId: row.parent_id ?? null,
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
  };
}
