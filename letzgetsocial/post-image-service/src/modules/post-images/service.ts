import type { PostgresClient } from '@app/core/db';
import { BadRequestError, NotFoundError } from '@app/core/errors';
import type { NeonStorageProvider, PresignedUploadResult } from '@app/core/storage';
import {
  type CompletePostImageUploadInput,
  type ListImagesQuery,
  type ListPostImagesQuery,
  type PaginatedPostImages,
  type PostImage,
  type PostImageRow,
  type PresignPostImageInput,
  type UploadPostImageInput,
  mapPostImageRow,
} from './types.js';

export interface PostImageServiceOptions {
  db: PostgresClient;
  storage: NeonStorageProvider;
}

const SELECT_COLUMNS =
  'id, post_id, user_id, storage_key, original_name, mime_type, size_bytes, url, caption, sort_order, is_deleted, deleted_at, deleted_by, created_at';

function decodeBase64Payload(raw: string): Buffer {
  const trimmed = raw.trim();
  const base64 = trimmed.includes(',') ? trimmed.slice(trimmed.indexOf(',') + 1) : trimmed;
  if (!base64) {
    throw new BadRequestError('Image payload (dataBase64) is empty');
  }
  const buffer = Buffer.from(base64, 'base64');
  if (buffer.byteLength === 0) {
    throw new BadRequestError('Image payload could not be decoded as base64');
  }
  return buffer;
}

export class PostImageService {
  private readonly db: PostgresClient;
  private readonly storage: NeonStorageProvider;

  constructor(options: PostImageServiceOptions) {
    this.db = options.db;
    this.storage = options.storage;
  }

  public async signRow(row: PostImageRow): Promise<PostImage> {
    const freshUrl = await this.storage.url(row.storage_key).catch(() => row.url);
    return mapPostImageRow(row, freshUrl);
  }

  public async presignUpload(
    postId: string,
    input: PresignPostImageInput
  ): Promise<PresignedUploadResult> {
    const cleanPostId = postId.trim();
    if (!cleanPostId) {
      throw new BadRequestError('postId is required');
    }

    const postCheck = await this.db.query<{ id: string }>(
      `SELECT id FROM posts WHERE id::text = $1 AND is_deleted = FALSE LIMIT 1`,
      [cleanPostId]
    );
    if (postCheck.rows.length === 0) {
      throw new NotFoundError('Post not found or has been deleted');
    }

    return this.storage.presignUpload({
      originalName: input.originalName,
      mimeType: input.mimeType,
      sizeBytes: input.sizeBytes,
      folder: `posts/${cleanPostId}`,
      expiresIn: input.expiresIn,
    });
  }

  public async completeUpload(
    postId: string,
    input: CompletePostImageUploadInput
  ): Promise<PostImage> {
    const cleanPostId = postId.trim();
    const storageKey = input.storageKey.trim();
    if (!cleanPostId || !storageKey) {
      throw new BadRequestError('postId and storageKey are required');
    }

    const expectedPrefix = `posts/${cleanPostId}/`;
    if (!storageKey.startsWith(expectedPrefix)) {
      throw new BadRequestError('storageKey does not belong to this post');
    }

    const postCheck = await this.db.query<{ id: string; user_id: string }>(
      `SELECT id, user_id FROM posts WHERE id::text = $1 AND is_deleted = FALSE LIMIT 1`,
      [cleanPostId]
    );
    if (postCheck.rows.length === 0) {
      throw new NotFoundError('Post not found or has been deleted');
    }

    const exists = await this.storage.exists(storageKey);
    if (!exists) {
      throw new BadRequestError(
        'Uploaded object not found in storage yet. Complete the PUT upload before calling /complete.'
      );
    }

    const userId = input.userId?.trim() || postCheck.rows[0]!.user_id || 'anonymous';
    const caption = input.caption?.trim() ? input.caption.trim() : null;
    const sortOrder = input.sortOrder ?? 0;
    const readUrl = await this.storage.url(storageKey);

    const result = await this.db.query<PostImageRow>(
      `INSERT INTO post_images (
         post_id, user_id, storage_key, original_name, mime_type, size_bytes, url, caption, sort_order, is_deleted
       )
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, FALSE)
       RETURNING ${SELECT_COLUMNS}`,
      [
        cleanPostId,
        userId,
        storageKey,
        input.originalName.trim(),
        input.mimeType.trim().toLowerCase(),
        input.sizeBytes,
        readUrl,
        caption,
        sortOrder,
      ]
    );

    return mapPostImageRow(result.rows[0]!, readUrl);
  }

  public async upload(
    postId: string,
    input: UploadPostImageInput
  ): Promise<PostImage> {
    const cleanPostId = postId.trim();
    if (!cleanPostId) {
      throw new BadRequestError('postId is required');
    }

    // Ensure the target post exists and is not soft-deleted
    const postCheck = await this.db.query<{ id: string; user_id: string }>(
      `SELECT id, user_id
       FROM posts
       WHERE id::text = $1 AND is_deleted = FALSE
       LIMIT 1`,
      [cleanPostId]
    );
    if (postCheck.rows.length === 0) {
      throw new NotFoundError('Post not found or has been deleted');
    }

    const userId = input.userId?.trim() || postCheck.rows[0]!.user_id || 'anonymous';
    const buffer = decodeBase64Payload(input.dataBase64);
    const uploaded = await this.storage.save({
      buffer,
      originalName: input.originalName.trim(),
      mimeType: input.mimeType.trim().toLowerCase(),
      folder: `posts/${cleanPostId}`,
    });

    const caption = input.caption?.trim() ? input.caption.trim() : null;
    const sortOrder = input.sortOrder ?? 0;

    try {
      const result = await this.db.query<PostImageRow>(
        `INSERT INTO post_images (
           post_id, user_id, storage_key, original_name, mime_type, size_bytes, url, caption, sort_order, is_deleted
         )
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, FALSE)
         RETURNING ${SELECT_COLUMNS}`,
        [
          cleanPostId,
          userId,
          uploaded.key,
          uploaded.originalName,
          uploaded.mimeType,
          uploaded.size,
          uploaded.url,
          caption,
          sortOrder,
        ]
      );

      return mapPostImageRow(result.rows[0]!, uploaded.url);
    } catch (err) {
      // Avoid leaving orphan objects if the DB insert fails
      await this.storage.delete(uploaded.key).catch(() => undefined);
      throw err;
    }
  }

  public async listByPost(
    postId: string,
    query: ListPostImagesQuery = {}
  ): Promise<PostImage[]> {
    const conditions = ['post_id = $1'];
    if (!query.includeDeleted) {
      conditions.push('is_deleted = FALSE');
    }

    const result = await this.db.query<PostImageRow>(
      `SELECT ${SELECT_COLUMNS}
       FROM post_images
       WHERE ${conditions.join(' AND ')}
       ORDER BY sort_order ASC, created_at ASC`,
      [postId.trim()]
    );

    return Promise.all(result.rows.map((row) => this.signRow(row)));
  }

  public async listByPostsMap(
    postIds: string[],
    includeDeleted = false
  ): Promise<Map<string, PostImage[]>> {
    const map = new Map<string, PostImage[]>();
    if (postIds.length === 0) return map;

    const deletedClause = includeDeleted ? '' : 'AND is_deleted = FALSE';
    const result = await this.db.query<PostImageRow>(
      `SELECT ${SELECT_COLUMNS}
       FROM post_images
       WHERE post_id = ANY($1::text[]) ${deletedClause}
       ORDER BY sort_order ASC, created_at ASC`,
      [postIds]
    );

    const signed = await Promise.all(result.rows.map((row) => this.signRow(row)));
    for (const img of signed) {
      const bucket = map.get(img.postId) ?? [];
      bucket.push(img);
      map.set(img.postId, bucket);
    }

    return map;
  }

  public async list(query: ListImagesQuery = {}): Promise<PaginatedPostImages> {
    const page = Math.max(1, query.page ?? 1);
    const limit = Math.min(100, Math.max(1, query.limit ?? 20));
    const offset = (page - 1) * limit;

    const conditions: string[] = [];
    const params: unknown[] = [];

    if (query.userId?.trim()) {
      params.push(query.userId.trim());
      conditions.push(`user_id = $${params.length}`);
    }

    if (!query.includeDeleted) {
      conditions.push('is_deleted = FALSE');
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

    const [itemsResult, countResult] = await Promise.all([
      this.db.query<PostImageRow>(
        `SELECT ${SELECT_COLUMNS}
         FROM post_images
         ${whereClause}
         ORDER BY created_at DESC
         LIMIT $${params.length + 1}
         OFFSET $${params.length + 2}`,
        [...params, limit, offset]
      ),
      this.db.query<{ total: string }>(
        `SELECT COUNT(*)::text AS total
         FROM post_images
         ${whereClause}`,
        params
      ),
    ]);

    const total = Number(countResult.rows[0]?.total ?? 0);
    const items = await Promise.all(itemsResult.rows.map((row) => this.signRow(row)));

    return {
      items,
      total,
      page,
      limit,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    };
  }

  public async getById(id: string, includeDeleted = false): Promise<PostImage> {
    const deletedClause = includeDeleted ? '' : 'AND is_deleted = FALSE';
    const result = await this.db.query<PostImageRow>(
      `SELECT ${SELECT_COLUMNS}
       FROM post_images
       WHERE id = $1 ${deletedClause}
       LIMIT 1`,
      [id]
    );

    const row = result.rows[0];
    if (!row) {
      throw new NotFoundError('Image not found');
    }

    return this.signRow(row);
  }

  public async softDelete(id: string, deletedBy?: string): Promise<PostImage> {
    const result = await this.db.query<PostImageRow>(
      `UPDATE post_images
       SET is_deleted = TRUE,
           deleted_at = NOW(),
           deleted_by = $2
       WHERE id = $1 AND is_deleted = FALSE
       RETURNING ${SELECT_COLUMNS}`,
      [id, deletedBy?.trim() || null]
    );

    const row = result.rows[0];
    if (!row) {
      throw new NotFoundError('Image not found or already deleted');
    }

    return this.signRow(row);
  }

  public async restore(id: string): Promise<PostImage> {
    const result = await this.db.query<PostImageRow>(
      `UPDATE post_images
       SET is_deleted = FALSE,
           deleted_at = NULL,
           deleted_by = NULL
       WHERE id = $1 AND is_deleted = TRUE
       RETURNING ${SELECT_COLUMNS}`,
      [id]
    );

    const row = result.rows[0];
    if (!row) {
      throw new NotFoundError('Deleted image not found');
    }

    return this.signRow(row);
  }
}
