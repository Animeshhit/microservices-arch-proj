import { cacheLife, cacheTag } from "next/cache";
import {
  SEED_COMMENTS,
  SEED_CREATORS,
  SEED_NOTIFICATIONS,
  SEED_POSTS,
  SEED_TOPICS,
} from "./mock-data";
import {
  fetchBatchPostStatsFromService,
  fetchCommentsFromService,
  fetchPostStatsFromService,
  mapBackendCommentToUiComment,
} from "./engagement-api";
import {
  fetchPostFromService,
  fetchPostsFromService,
  mapBackendPostToUiPost,
} from "./posts-api";
import type { Comment, Creator, NotificationItem, Post, Topic } from "./types";

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// In-memory runtime store for fallback demo sessions when post-image-service is offline.
const runtimePosts: Post[] = [...SEED_POSTS];
const runtimeComments: Comment[] = [...SEED_COMMENTS];

export function insertPostRecord(post: Post): Post {
  runtimePosts.unshift(post);
  return post;
}

export function insertCommentRecord(comment: Comment): Comment {
  runtimeComments.push(comment);
  const target = runtimePosts.find((p) => p.id === comment.postId);
  if (target) {
    target.commentsCount += 1;
  }
  return comment;
}

export interface PostsPage {
  items: Post[];
  nextCursor: number | null;
  total: number;
}

async function loadCombinedPosts(includeDeleted = false): Promise<Post[]> {
  try {
    const res = await fetchPostsFromService({ limit: 50, includeDeleted });
    const livePosts = res.items.map(mapBackendPostToUiPost);
    if (livePosts.length > 0) {
      try {
        const statsMap = await fetchBatchPostStatsFromService(livePosts.map((p) => p.id));
        for (const post of livePosts) {
          const stats = statsMap[post.id];
          if (stats) {
            post.likes = stats.likesCount;
            post.commentsCount = stats.commentsCount;
            post.liked = stats.liked;
          }
        }
      } catch {
        // Keep posts visible even if faviourite-service is offline
      }
      return [...livePosts, ...runtimePosts];
    }
  } catch {
    // Gracefully fall back to demo seed posts when post-image-service is offline.
  }
  return runtimePosts;
}

export async function getPublicPostsPage(options?: {
  topic?: string;
  query?: string;
  cursor?: number;
  limit?: number;
  includeDeleted?: boolean;
}): Promise<PostsPage> {
  "use cache";
  cacheLife("minutes");
  cacheTag("posts");

  const topic = options?.topic?.trim().toLowerCase();
  const query = options?.query?.trim().toLowerCase();
  const cursor = Math.max(0, options?.cursor ?? 0);
  const limit = Math.min(20, Math.max(1, options?.limit ?? 6));

  let filtered = await loadCombinedPosts(Boolean(options?.includeDeleted));
  if (topic && topic !== "all") {
    filtered = filtered.filter((p) => p.topic.toLowerCase() === topic);
  }
  if (query) {
    filtered = filtered.filter(
      (p) =>
        p.content.toLowerCase().includes(query) ||
        (p.title?.toLowerCase().includes(query) ?? false) ||
        p.authorName.toLowerCase().includes(query) ||
        p.authorHandle.toLowerCase().includes(query) ||
        p.topic.toLowerCase().includes(query)
    );
  }

  const items = filtered.slice(cursor, cursor + limit);
  const nextCursor = cursor + limit < filtered.length ? cursor + limit : null;

  return {
    items,
    nextCursor,
    total: filtered.length,
  };
}

export async function getFeaturedPosts(limit = 3): Promise<Post[]> {
  "use cache";
  cacheLife("minutes");
  cacheTag("posts");
  const all = await loadCombinedPosts(false);
  return all.slice(0, limit);
}

export async function getPostById(id: string, includeDeleted = false): Promise<Post | null> {
  "use cache";
  cacheLife("minutes");
  cacheTag("posts", `post-${id}`);

  // UUIDs come from post-image-service
  if (UUID_PATTERN.test(id)) {
    try {
      const backendPost = await fetchPostFromService(id, includeDeleted);
      const post = mapBackendPostToUiPost(backendPost);
      try {
        const stats = await fetchPostStatsFromService(id);
        post.likes = stats.likesCount;
        post.commentsCount = stats.commentsCount;
        post.liked = stats.liked;
      } catch {
        // Keep post detail visible if faviourite-service is offline
      }
      return post;
    } catch {
      return null;
    }
  }

  return runtimePosts.find((p) => p.id === id) ?? null;
}

export async function getCommentsByPostId(
  postId: string,
  includeDeleted = false
): Promise<Comment[]> {
  "use cache";
  cacheLife("minutes");
  cacheTag(`comments-${postId}`);

  if (UUID_PATTERN.test(postId)) {
    try {
      const res = await fetchCommentsFromService(postId, { includeDeleted, limit: 100 });
      return res.items.map(mapBackendCommentToUiComment);
    } catch {
      return [];
    }
  }

  return runtimeComments.filter((c) => c.postId === postId);
}

export async function getTrendingTopics(): Promise<Topic[]> {
  "use cache";
  cacheLife("hours");
  cacheTag("topics");
  return SEED_TOPICS;
}

export async function getCreators(): Promise<Creator[]> {
  "use cache";
  cacheLife("hours");
  cacheTag("creators");
  return SEED_CREATORS;
}

export async function getCreatorByHandle(handle: string): Promise<Creator | null> {
  "use cache";
  cacheLife("hours");
  cacheTag("creators", `creator-${handle}`);
  const normalized = handle.trim().toLowerCase();
  return SEED_CREATORS.find((c) => c.handle.toLowerCase() === normalized) ?? null;
}

export async function getPostsByHandle(handle: string): Promise<Post[]> {
  "use cache";
  cacheLife("minutes");
  cacheTag("posts", `creator-posts-${handle}`);
  const normalized = handle.trim().toLowerCase();
  return runtimePosts.filter((p) => p.authorHandle.toLowerCase() === normalized);
}

export async function getNotifications(): Promise<NotificationItem[]> {
  "use cache";
  cacheLife("minutes");
  cacheTag("notifications");
  return SEED_NOTIFICATIONS;
}
