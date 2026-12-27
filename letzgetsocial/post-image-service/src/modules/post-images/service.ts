import type { PostgresClient } from '@app/core/db';
import { BadRequestError, ForbiddenError, NotFoundError } from '@app/core/errors';
import type { StorageProvider } from '@app/core/upload';
import {
  type ListImagesQuery,
  type PaginatedPostImages,
  type PostImage,
  type PostImageRow,
  type UploadPostImageInput,
  mapPostImageRow,
} from './types.js';

export interface PostImageServiceOptions {
  db: PostgresClient;
  storage: StorageProvider;
}

const SELECT_COLUMNS =
  'id, post_id, user_id, storage_key, original_name, mime_type, size_bytes, url, caption, sort_order, created_at';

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
  private readonly storage: StorageProvider;

  constructor(options: PostImageServiceOptions) {
    this.db = options.db;
    this.storage = options.storage;
  }

  public async upload(
    userId: string,
    postId: string,
    input: UploadPostImageInput
  ): Promise<PostImage> {
    const cleanPostId = postId.trim();
    if (!cleanPostId) {
      throw new BadRequestError('postId is required');
    }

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
           post_id, user_id, storage_key, original_name, mime_type, size_bytes, url, caption, sort_order
         )
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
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

      return mapPostImageRow(result.rows[0]!);
    } catch (err) {
      // Avoid leaving orphan files if the DB insert fails
      await this.storage.delete(uploaded.key).catch(() => undefined);
      throw err;
    }
  }

  public async listByPost(postId: string): Promise<PostImage[]> {
    const result = await this.db.query<PostImageRow>(
      `SELECT ${SELECT_COLUMNS}
       FROM post_images
       WHERE post_id = $1
       ORDER BY sort_order ASC, created_at ASC`,
      [postId.trim()]
    );

    return result.rows.map(mapPostImageRow);
  }

  public async listByUser(
    userId: string,
    query: ListImagesQuery = {}
  ): Promise<PaginatedPostImages> {
    const page = Math.max(1, query.page ?? 1);
    const limit = Math.min(100, Math.max(1, query.limit ?? 20));
    const offset = (page - 1) * limit;

    const [itemsResult, countResult] = await Promise.all([
      this.db.query<PostImageRow>(
        `SELECT ${SELECT_COLUMNS}
         FROM post_images
         WHERE user_id = $1
         ORDER BY created_at DESC
         LIMIT $2
         OFFSET $3`,
        [userId, limit, offset]
      ),
      this.db.query<{ total: string }>(
        `SELECT COUNT(*)::text AS total
         FROM post_images
         WHERE user_id = $1`,
        [userId]
      ),
    ]);

    const total = Number(countResult.rows[0]?.total ?? 0);

    return {
      items: itemsResult.rows.map(mapPostImageRow),
      total,
      page,
      limit,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    };
  }

  public async getById(id: string): Promise<PostImage> {
    const result = await this.db.query<PostImageRow>(
      `SELECT ${SELECT_COLUMNS}
       FROM post_images
       WHERE id = $1
       LIMIT 1`,
      [id]
    );

    const row = result.rows[0];
    if (!row) {
      throw new NotFoundError('Image not found');
    }

    return mapPostImageRow(row);
  }

  public async remove(userId: string, id: string): Promise<PostImage> {
    const existingResult = await this.db.query<PostImageRow>(
      `SELECT ${SELECT_COLUMNS}
       FROM post_images
       WHERE id = $1
       LIMIT 1`,
      [id]
    );

    const existing = existingResult.rows[0];
    if (!existing) {
      throw new NotFoundError('Image not found');
    }

    if (existing.user_id !== userId) {
      throw new ForbiddenError('You can only delete images that you uploaded');
    }

    await this.db.query('DELETE FROM post_images WHERE id = $1', [id]);
    await this.storage.delete(existing.storage_key).catch(() => undefined);

    return mapPostImageRow(existing);
  }
}
