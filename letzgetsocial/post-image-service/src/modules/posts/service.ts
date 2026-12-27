import type { PostgresClient } from '@app/core/db';
import { BadRequestError, NotFoundError } from '@app/core/errors';
import type { PostImageService } from '../post-images/service.js';
import {
  type CreatePostInput,
  type ListPostsQuery,
  type PaginatedPosts,
  type Post,
  type PostRow,
  type UpdatePostInput,
  mapPostRow,
} from './types.js';

export interface PostServiceOptions {
  db: PostgresClient;
  postImageService: PostImageService;
}

const SELECT_COLUMNS =
  'id, user_id, title, content, visibility, is_deleted, deleted_at, deleted_by, created_at, updated_at';

export class PostService {
  private readonly db: PostgresClient;
  private readonly postImageService: PostImageService;

  constructor(options: PostServiceOptions) {
    this.db = options.db;
    this.postImageService = options.postImageService;
  }

  public async create(input: CreatePostInput): Promise<Post> {
    const title = input.title.trim();
    const content = input.content.trim();
    if (!title) {
      throw new BadRequestError('Post title is required');
    }
    if (!content) {
      throw new BadRequestError('Post content is required');
    }

    const userId = input.userId?.trim() || 'anonymous';
    const visibility = input.visibility ?? 'public';

    const result = await this.db.query<PostRow>(
      `INSERT INTO posts (user_id, title, content, visibility, is_deleted)
       VALUES ($1, $2, $3, $4, FALSE)
       RETURNING ${SELECT_COLUMNS}`,
      [userId, title, content, visibility]
    );

    return mapPostRow(result.rows[0]!, []);
  }

  public async list(query: ListPostsQuery = {}): Promise<PaginatedPosts> {
    const page = Math.max(1, query.page ?? 1);
    const limit = Math.min(100, Math.max(1, query.limit ?? 20));
    const offset = (page - 1) * limit;

    const conditions: string[] = [];
    const params: unknown[] = [];

    if (query.userId?.trim()) {
      params.push(query.userId.trim());
      conditions.push(`user_id = $${params.length}`);
    }

    if (query.visibility) {
      params.push(query.visibility);
      conditions.push(`visibility = $${params.length}`);
    }

    if (!query.includeDeleted) {
      conditions.push('is_deleted = FALSE');
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

    const [itemsResult, countResult] = await Promise.all([
      this.db.query<PostRow>(
        `SELECT ${SELECT_COLUMNS}
         FROM posts
         ${whereClause}
         ORDER BY created_at DESC
         LIMIT $${params.length + 1}
         OFFSET $${params.length + 2}`,
        [...params, limit, offset]
      ),
      this.db.query<{ total: string }>(
        `SELECT COUNT(*)::text AS total
         FROM posts
         ${whereClause}`,
        params
      ),
    ]);

    const postIds = itemsResult.rows.map((r) => r.id);
    const imagesMap = await this.postImageService.listByPostsMap(
      postIds,
      Boolean(query.includeDeleted)
    );

    const total = Number(countResult.rows[0]?.total ?? 0);
    const items = itemsResult.rows.map((row) => mapPostRow(row, imagesMap.get(row.id) ?? []));

    return {
      items,
      total,
      page,
      limit,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    };
  }

  public async getById(postId: string, includeDeleted = false): Promise<Post> {
    const deletedClause = includeDeleted ? '' : 'AND is_deleted = FALSE';
    const result = await this.db.query<PostRow>(
      `SELECT ${SELECT_COLUMNS}
       FROM posts
       WHERE id = $1 ${deletedClause}
       LIMIT 1`,
      [postId]
    );

    const row = result.rows[0];
    if (!row) {
      throw new NotFoundError('Post not found');
    }

    const images = await this.postImageService.listByPost(row.id, { includeDeleted });
    return mapPostRow(row, images);
  }

  public async update(postId: string, input: UpdatePostInput): Promise<Post> {
    const existingResult = await this.db.query<PostRow>(
      `SELECT ${SELECT_COLUMNS}
       FROM posts
       WHERE id = $1 AND is_deleted = FALSE
       LIMIT 1`,
      [postId]
    );

    const existing = existingResult.rows[0];
    if (!existing) {
      throw new NotFoundError('Post not found');
    }

    const updates: string[] = [];
    const params: unknown[] = [];

    if (input.title !== undefined) {
      const title = input.title.trim();
      if (!title) {
        throw new BadRequestError('Post title cannot be empty');
      }
      params.push(title);
      updates.push(`title = $${params.length}`);
    }

    if (input.content !== undefined) {
      const content = input.content.trim();
      if (!content) {
        throw new BadRequestError('Post content cannot be empty');
      }
      params.push(content);
      updates.push(`content = $${params.length}`);
    }

    if (input.visibility !== undefined) {
      params.push(input.visibility);
      updates.push(`visibility = $${params.length}`);
    }

    if (updates.length === 0) {
      const images = await this.postImageService.listByPost(existing.id);
      return mapPostRow(existing, images);
    }

    updates.push('updated_at = NOW()');
    params.push(postId);

    const updated = await this.db.query<PostRow>(
      `UPDATE posts
       SET ${updates.join(', ')}
       WHERE id = $${params.length}
       RETURNING ${SELECT_COLUMNS}`,
      params
    );

    const images = await this.postImageService.listByPost(postId);
    return mapPostRow(updated.rows[0]!, images);
  }

  public async softDelete(postId: string, deletedBy?: string): Promise<Post> {
    const actor = deletedBy?.trim() || null;

    const deletedPost = await this.db.withTransaction(async (client) => {
      const postRes = await client.query<PostRow>(
        `UPDATE posts
         SET is_deleted = TRUE,
             deleted_at = NOW(),
             deleted_by = $2,
             updated_at = NOW()
         WHERE id = $1 AND is_deleted = FALSE
         RETURNING ${SELECT_COLUMNS}`,
        [postId, actor]
      );

      const row = postRes.rows[0];
      if (!row) {
        throw new NotFoundError('Post not found or already deleted');
      }

      // Soft delete attached images so files stay in storage for restore
      await client.query(
        `UPDATE post_images
         SET is_deleted = TRUE,
             deleted_at = NOW(),
             deleted_by = $2
         WHERE post_id = $1 AND is_deleted = FALSE`,
        [postId, actor]
      );

      return row;
    });

    return mapPostRow(deletedPost, []);
  }

  public async restore(postId: string): Promise<Post> {
    const restoredPost = await this.db.withTransaction(async (client) => {
      const postRes = await client.query<PostRow>(
        `UPDATE posts
         SET is_deleted = FALSE,
             deleted_at = NULL,
             deleted_by = NULL,
             updated_at = NOW()
         WHERE id = $1 AND is_deleted = TRUE
         RETURNING ${SELECT_COLUMNS}`,
        [postId]
      );

      const row = postRes.rows[0];
      if (!row) {
        throw new NotFoundError('Deleted post not found');
      }

      await client.query(
        `UPDATE post_images
         SET is_deleted = FALSE,
             deleted_at = NULL,
             deleted_by = NULL
         WHERE post_id = $1 AND is_deleted = TRUE`,
        [postId]
      );

      return row;
    });

    const images = await this.postImageService.listByPost(postId);
    return mapPostRow(restoredPost, images);
  }
}
