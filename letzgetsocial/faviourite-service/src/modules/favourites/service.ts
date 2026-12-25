import type { PostgresClient } from '@app/core/db';
import { BadRequestError, ConflictError, NotFoundError } from '@app/core/errors';
import {
  type AddFavouriteInput,
  type CheckFavouriteQuery,
  type Favourite,
  type FavouriteRow,
  type ListFavouritesQuery,
  type PaginatedFavourites,
  mapFavouriteRow,
} from './types.js';

export interface FavouriteServiceOptions {
  db: PostgresClient;
}

export class FavouriteService {
  private readonly db: PostgresClient;

  constructor(options: FavouriteServiceOptions) {
    this.db = options.db;
  }

  public async add(userId: string, input: AddFavouriteInput): Promise<Favourite> {
    const itemType = input.itemType.trim().toLowerCase();
    const itemId = input.itemId.trim();
    if (!itemType || !itemId) {
      throw new BadRequestError('itemType and itemId are required');
    }

    const metadata = input.metadata ?? {};

    try {
      const result = await this.db.query<FavouriteRow>(
        `INSERT INTO favourites (user_id, item_type, item_id, metadata)
         VALUES ($1, $2, $3, $4::jsonb)
         RETURNING id, user_id, item_type, item_id, metadata, created_at`,
        [userId, itemType, itemId, JSON.stringify(metadata)]
      );
      return mapFavouriteRow(result.rows[0]!);
    } catch (err) {
      const pgCode =
        err && typeof err === 'object' && 'code' in err ? String(err.code) : undefined;
      if (pgCode === '23505') {
        throw new ConflictError('Item is already in favourites');
      }
      throw err;
    }
  }

  public async list(
    userId: string,
    query: ListFavouritesQuery = {}
  ): Promise<PaginatedFavourites> {
    const page = Math.max(1, query.page ?? 1);
    const limit = Math.min(100, Math.max(1, query.limit ?? 20));
    const offset = (page - 1) * limit;

    const conditions = ['user_id = $1'];
    const params: unknown[] = [userId];

    if (query.itemType?.trim()) {
      params.push(query.itemType.trim().toLowerCase());
      conditions.push(`item_type = $${params.length}`);
    }

    const whereClause = `WHERE ${conditions.join(' AND ')}`;

    const [itemsResult, countResult] = await Promise.all([
      this.db.query<FavouriteRow>(
        `SELECT id, user_id, item_type, item_id, metadata, created_at
         FROM favourites
         ${whereClause}
         ORDER BY created_at DESC
         LIMIT $${params.length + 1}
         OFFSET $${params.length + 2}`,
        [...params, limit, offset]
      ),
      this.db.query<{ total: string }>(
        `SELECT COUNT(*)::text AS total
         FROM favourites
         ${whereClause}`,
        params
      ),
    ]);

    const total = Number(countResult.rows[0]?.total ?? 0);

    return {
      items: itemsResult.rows.map(mapFavouriteRow),
      total,
      page,
      limit,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    };
  }

  public async check(
    userId: string,
    query: CheckFavouriteQuery
  ): Promise<{ favourited: boolean; favourite: Favourite | null }> {
    const itemType = query.itemType.trim().toLowerCase();
    const itemId = query.itemId.trim();
    if (!itemType || !itemId) {
      throw new BadRequestError('itemType and itemId are required');
    }

    const result = await this.db.query<FavouriteRow>(
      `SELECT id, user_id, item_type, item_id, metadata, created_at
       FROM favourites
       WHERE user_id = $1 AND item_type = $2 AND item_id = $3
       LIMIT 1`,
      [userId, itemType, itemId]
    );

    const row = result.rows[0];
    return {
      favourited: Boolean(row),
      favourite: row ? mapFavouriteRow(row) : null,
    };
  }

  public async removeById(userId: string, id: string): Promise<Favourite> {
    const result = await this.db.query<FavouriteRow>(
      `DELETE FROM favourites
       WHERE id = $1 AND user_id = $2
       RETURNING id, user_id, item_type, item_id, metadata, created_at`,
      [id, userId]
    );

    const row = result.rows[0];
    if (!row) {
      throw new NotFoundError('Favourite not found');
    }

    return mapFavouriteRow(row);
  }

  public async removeByItem(userId: string, query: CheckFavouriteQuery): Promise<Favourite> {
    const itemType = query.itemType.trim().toLowerCase();
    const itemId = query.itemId.trim();
    if (!itemType || !itemId) {
      throw new BadRequestError('itemType and itemId are required');
    }

    const result = await this.db.query<FavouriteRow>(
      `DELETE FROM favourites
       WHERE user_id = $1 AND item_type = $2 AND item_id = $3
       RETURNING id, user_id, item_type, item_id, metadata, created_at`,
      [userId, itemType, itemId]
    );

    const row = result.rows[0];
    if (!row) {
      throw new NotFoundError('Favourite not found');
    }

    return mapFavouriteRow(row);
  }
}
