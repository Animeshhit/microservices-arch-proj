import type { PostgresClient } from '@app/core/db';
import { BadRequestError } from '@app/core/errors';
import type { PostLinkClient } from '../../lib/post-client.js';
import type { LikeResult, LikeSummary, PostStats } from './types.js';

export interface LikeServiceOptions {
  db: PostgresClient;
  postClient: PostLinkClient;
}

export class LikeService {
  private readonly db: PostgresClient;
  private readonly postClient: PostLinkClient;

  constructor(options: LikeServiceOptions) {
    this.db = options.db;
    this.postClient = options.postClient;
  }

  private async countLikes(postId: string): Promise<number> {
    const result = await this.db.query<{ total: string }>(
      'SELECT COUNT(*)::text AS total FROM post_likes WHERE post_id = $1',
      [postId]
    );
    return Number(result.rows[0]?.total ?? 0);
  }

  public async like(postId: string, userId: string): Promise<LikeResult> {
    const cleanPostId = postId.trim();
    const cleanUserId = userId.trim();
    if (!cleanPostId || !cleanUserId) {
      throw new BadRequestError('postId and userId are required');
    }

    // Verify linked post exists and is active in post-image-service
    await this.postClient.assertPostExists(cleanPostId);

    await this.db.query(
      `INSERT INTO post_likes (post_id, user_id)
       VALUES ($1, $2)
       ON CONFLICT (post_id, user_id) DO NOTHING`,
      [cleanPostId, cleanUserId]
    );

    const likesCount = await this.countLikes(cleanPostId);
    return { postId: cleanPostId, userId: cleanUserId, liked: true, likesCount };
  }

  public async unlike(postId: string, userId: string): Promise<LikeResult> {
    const cleanPostId = postId.trim();
    const cleanUserId = userId.trim();
    if (!cleanPostId || !cleanUserId) {
      throw new BadRequestError('postId and userId are required');
    }

    await this.db.query(
      'DELETE FROM post_likes WHERE post_id = $1 AND user_id = $2',
      [cleanPostId, cleanUserId]
    );

    const likesCount = await this.countLikes(cleanPostId);
    return { postId: cleanPostId, userId: cleanUserId, liked: false, likesCount };
  }

  public async toggle(postId: string, userId: string): Promise<LikeResult> {
    const cleanPostId = postId.trim();
    const cleanUserId = userId.trim();
    if (!cleanPostId || !cleanUserId) {
      throw new BadRequestError('postId and userId are required');
    }

    const existing = await this.db.query<{ id: string }>(
      'SELECT id FROM post_likes WHERE post_id = $1 AND user_id = $2 LIMIT 1',
      [cleanPostId, cleanUserId]
    );

    if (existing.rows.length > 0) {
      return this.unlike(cleanPostId, cleanUserId);
    }

    return this.like(cleanPostId, cleanUserId);
  }

  public async getSummary(postId: string, userId?: string): Promise<LikeSummary> {
    const cleanPostId = postId.trim();
    const cleanUserId = userId?.trim();

    const [likesCount, likedRow] = await Promise.all([
      this.countLikes(cleanPostId),
      cleanUserId
        ? this.db.query<{ id: string }>(
            'SELECT id FROM post_likes WHERE post_id = $1 AND user_id = $2 LIMIT 1',
            [cleanPostId, cleanUserId]
          )
        : Promise.resolve({ rows: [] as Array<{ id: string }> }),
    ]);

    return {
      postId: cleanPostId,
      likesCount,
      liked: likedRow.rows.length > 0,
    };
  }

  public async getPostStats(postId: string, userId?: string): Promise<PostStats> {
    const cleanPostId = postId.trim();
    const [likeSummary, commentsRes] = await Promise.all([
      this.getSummary(cleanPostId, userId),
      this.db.query<{ total: string }>(
        `SELECT COUNT(*)::text AS total
         FROM post_comments
         WHERE post_id = $1 AND is_deleted = FALSE`,
        [cleanPostId]
      ),
    ]);

    return {
      postId: cleanPostId,
      likesCount: likeSummary.likesCount,
      commentsCount: Number(commentsRes.rows[0]?.total ?? 0),
      liked: likeSummary.liked,
    };
  }

  public async getBatchStats(
    postIds: string[],
    userId?: string
  ): Promise<Record<string, PostStats>> {
    const uniqueIds = Array.from(new Set(postIds.map((id) => id.trim()).filter(Boolean)));
    const result: Record<string, PostStats> = {};
    for (const id of uniqueIds) {
      result[id] = { postId: id, likesCount: 0, commentsCount: 0, liked: false };
    }
    if (uniqueIds.length === 0) return result;

    const cleanUserId = userId?.trim();

    const [likesRes, commentsRes, userLikesRes] = await Promise.all([
      this.db.query<{ post_id: string; total: string }>(
        `SELECT post_id, COUNT(*)::text AS total
         FROM post_likes
         WHERE post_id = ANY($1::text[])
         GROUP BY post_id`,
        [uniqueIds]
      ),
      this.db.query<{ post_id: string; total: string }>(
        `SELECT post_id, COUNT(*)::text AS total
         FROM post_comments
         WHERE post_id = ANY($1::text[]) AND is_deleted = FALSE
         GROUP BY post_id`,
        [uniqueIds]
      ),
      cleanUserId
        ? this.db.query<{ post_id: string }>(
            `SELECT post_id
             FROM post_likes
             WHERE post_id = ANY($1::text[]) AND user_id = $2`,
            [uniqueIds, cleanUserId]
          )
        : Promise.resolve({ rows: [] as Array<{ post_id: string }> }),
    ]);

    for (const row of likesRes.rows) {
      if (result[row.post_id]) {
        result[row.post_id]!.likesCount = Number(row.total);
      }
    }
    for (const row of commentsRes.rows) {
      if (result[row.post_id]) {
        result[row.post_id]!.commentsCount = Number(row.total);
      }
    }
    for (const row of userLikesRes.rows) {
      if (result[row.post_id]) {
        result[row.post_id]!.liked = true;
      }
    }

    return result;
  }
}
