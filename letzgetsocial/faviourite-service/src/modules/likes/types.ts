export interface LikeRow {
  id: string;
  post_id: string;
  user_id: string;
  created_at: Date;
}

export interface LikeResult {
  postId: string;
  userId: string;
  liked: boolean;
  likesCount: number;
}

export interface LikeSummary {
  postId: string;
  likesCount: number;
  liked: boolean;
}

export interface PostStats {
  postId: string;
  likesCount: number;
  commentsCount: number;
  liked: boolean;
}

export interface LikeBodyInput {
  userId?: string;
}

export interface BatchStatsInput {
  postIds: string[];
  userId?: string;
}
