import type { PostgresClient } from '@app/core/db';
import { BadRequestError, NotFoundError } from '@app/core/errors';
import type { PostLinkClient } from '../../lib/post-client.js';
import {
  type Comment,
  type CommentRow,
  type CreateCommentInput,
  type ListCommentsQuery,
  type PaginatedComments,
  type UpdateCommentInput,
  mapCommentRow,
} from './types.js';

export interface CommentServiceOptions {
  db: PostgresClient;
  postClient: PostLinkClient;
}

const SELECT_COLUMNS =
  'id, post_id, user_id, author_name, body, parent_id, is_deleted, deleted_at, deleted_by, created_at, updated_at';

export class CommentService {
  private readonly db: PostgresClient;
  private readonly postClient: PostLinkClient;

  constructor(options: CommentServiceOptions) {
    this.db = options.db;
    this.postClient = options.postClient;
  }

  public async create(
    postId: string,
    input: CreateCommentInput,
    actor?: { userId?: string; authorName?: string }
  ): Promise<Comment> {
    const cleanPostId = postId.trim();
    const body = input.body.trim();
    if (!cleanPostId) {
      throw new BadRequestError('postId is required');
    }
    if (!body) {
      throw new BadRequestError('Comment body is required');
    }

    // Verify linked post exists and is active in post-image-service
    await this.postClient.assertPostExists(cleanPostId);

    const parentId = input.parentId?.trim() || null;
    if (parentId) {
      const parentCheck = await this.db.query<{ id: string }>(
        `SELECT id FROM post_comments
         WHERE id = $1 AND post_id = $2 AND is_deleted = FALSE
         LIMIT 1`,
        [parentId, cleanPostId]
      );
      if (parentCheck.rows.length === 0) {
        throw new NotFoundError('Parent comment not found for this post');
      }
    }

    const userId = actor?.userId?.trim() || input.userId?.trim() || 'anonymous';
    const authorName =
      actor?.authorName?.trim() || input.authorName?.trim() || 'Community Member';

    const result = await this.db.query<CommentRow>(
      `INSERT INTO post_comments (post_id, user_id, author_name, body, parent_id, is_deleted)
       VALUES ($1, $2, $3, $4, $5, FALSE)
       RETURNING ${SELECT_COLUMNS}`,
      [cleanPostId, userId, authorName, body, parentId]
    );

    return mapCommentRow(result.rows[0]!);
  }

  public async listByPost(
    postId: string,
    query: ListCommentsQuery = {}
  ): Promise<PaginatedComments> {
    const page = Math.max(1, query.page ?? 1);
    const limit = Math.min(100, Math.max(1, query.limit ?? 50));
    const offset = (page - 1) * limit;

    const conditions = ['post_id = $1'];
    const params: unknown[] = [postId.trim()];

    if (!query.includeDeleted) {
      conditions.push('is_deleted = FALSE');
    }

    const whereClause = `WHERE ${conditions.join(' AND ')}`;

    const [itemsResult, countResult] = await Promise.all([
      this.db.query<CommentRow>(
        `SELECT ${SELECT_COLUMNS}
         FROM post_comments
         ${whereClause}
         ORDER BY created_at ASC
         LIMIT $${params.length + 1}
         OFFSET $${params.length + 2}`,
        [...params, limit, offset]
      ),
      this.db.query<{ total: string }>(
        `SELECT COUNT(*)::text AS total
         FROM post_comments
         ${whereClause}`,
        params
      ),
    ]);

    const total = Number(countResult.rows[0]?.total ?? 0);

    return {
      items: itemsResult.rows.map(mapCommentRow),
      total,
      page,
      limit,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    };
  }

  public async getById(commentId: string, includeDeleted = false): Promise<Comment> {
    const deletedClause = includeDeleted ? '' : 'AND is_deleted = FALSE';
    const result = await this.db.query<CommentRow>(
      `SELECT ${SELECT_COLUMNS}
       FROM post_comments
       WHERE id = $1 ${deletedClause}
       LIMIT 1`,
      [commentId]
    );

    const row = result.rows[0];
    if (!row) {
      throw new NotFoundError('Comment not found');
    }

    return mapCommentRow(row);
  }

  public async update(commentId: string, input: UpdateCommentInput): Promise<Comment> {
    const body = input.body.trim();
    if (!body) {
      throw new BadRequestError('Comment body cannot be empty');
    }

    const result = await this.db.query<CommentRow>(
      `UPDATE post_comments
       SET body = $2,
           updated_at = NOW()
       WHERE id = $1 AND is_deleted = FALSE
       RETURNING ${SELECT_COLUMNS}`,
      [commentId, body]
    );

    const row = result.rows[0];
    if (!row) {
      throw new NotFoundError('Comment not found or has been deleted');
    }

    return mapCommentRow(row);
  }

  public async softDelete(commentId: string, deletedBy?: string): Promise<Comment> {
    const result = await this.db.query<CommentRow>(
      `UPDATE post_comments
       SET is_deleted = TRUE,
           deleted_at = NOW(),
           deleted_by = $2,
           updated_at = NOW()
       WHERE id = $1 AND is_deleted = FALSE
       RETURNING ${SELECT_COLUMNS}`,
      [commentId, deletedBy?.trim() || null]
    );

    const row = result.rows[0];
    if (!row) {
      throw new NotFoundError('Comment not found or already deleted');
    }

    return mapCommentRow(row);
  }

  public async restore(commentId: string): Promise<Comment> {
    const result = await this.db.query<CommentRow>(
      `UPDATE post_comments
       SET is_deleted = FALSE,
           deleted_at = NULL,
           deleted_by = NULL,
           updated_at = NOW()
       WHERE id = $1 AND is_deleted = TRUE
       RETURNING ${SELECT_COLUMNS}`,
      [commentId]
    );

    const row = result.rows[0];
    if (!row) {
      throw new NotFoundError('Deleted comment not found');
    }

    return mapCommentRow(row);
  }
}
