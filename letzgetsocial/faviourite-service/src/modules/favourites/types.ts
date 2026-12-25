export interface FavouriteRow {
  id: string;
  user_id: string;
  item_type: string;
  item_id: string;
  metadata: Record<string, unknown>;
  created_at: Date;
}

export interface Favourite {
  id: string;
  userId: string;
  itemType: string;
  itemId: string;
  metadata: Record<string, unknown>;
  createdAt: string;
}

export interface AddFavouriteInput {
  itemType: string;
  itemId: string;
  metadata?: Record<string, unknown>;
}

export interface ListFavouritesQuery {
  itemType?: string;
  page?: number;
  limit?: number;
}

export interface CheckFavouriteQuery {
  itemType: string;
  itemId: string;
}

export interface PaginatedFavourites {
  items: Favourite[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export function mapFavouriteRow(row: FavouriteRow): Favourite {
  return {
    id: row.id,
    userId: row.user_id,
    itemType: row.item_type,
    itemId: row.item_id,
    metadata: row.metadata ?? {},
    createdAt:
      row.created_at instanceof Date ? row.created_at.toISOString() : String(row.created_at),
  };
}
