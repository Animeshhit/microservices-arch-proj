import { getServerEnv } from "./env";
import type { Comment } from "./types";

interface ApiEnvelope<T> {
  success: boolean;
  data?: T;
  error?: {
    code?: string;
    message?: string;
  };
}

export interface BackendComment {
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

export interface BackendPaginatedComments {
  items: BackendComment[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface BackendLikeResult {
  postId: string;
  userId: string;
  liked: boolean;
  likesCount: number;
}

export interface BackendPostStats {
  postId: string;
  likesCount: number;
  commentsCount: number;
  liked: boolean;
}

export class EngagementServiceError extends Error {
  public readonly status: number;
  public readonly code: string;

  constructor(message: string, status = 500, code = "ENGAGEMENT_SERVICE_ERROR") {
    super(message);
    this.name = "EngagementServiceError";
    this.status = status;
    this.code = code;
  }
}

async function engagementFetch<T>(
  path: string,
  init: RequestInit = {},
  token?: string | null
): Promise<T> {
  const baseUrl = getServerEnv().FAVIOURITE_SERVICE_URL.replace(/\/+$/, "");
  const headers = new Headers(init.headers);
  if (init.body !== undefined && !headers.has("content-type")) {
    headers.set("content-type", "application/json");
  }
  if (token && !headers.has("authorization")) {
    headers.set("authorization", `Bearer ${token}`);
  }
  headers.set("accept", "application/json");

  let response: Response;
  try {
    response = await fetch(`${baseUrl}${path}`, {
      ...init,
      headers,
      cache: "no-store",
      signal: init.signal ?? AbortSignal.timeout(8000),
    });
  } catch (err) {
    const reason = err instanceof Error ? err.message : "Service unreachable";
    throw new EngagementServiceError(
      `Cannot connect to faviourite-service at ${baseUrl} (${reason})`,
      503,
      "SERVICE_UNREACHABLE"
    );
  }

  const payload = (await response.json().catch(() => null)) as ApiEnvelope<T> | null;
  if (!response.ok || !payload?.success) {
    throw new EngagementServiceError(
      payload?.error?.message ?? `faviourite-service returned HTTP ${response.status}`,
      response.status,
      payload?.error?.code ?? "API_ERROR"
    );
  }

  return payload.data as T;
}

function getInitials(name: string): string {
  return (
    name
      .trim()
      .split(/[\s._-]+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase() ?? "")
      .join("") || "CM"
  );
}

export function mapBackendCommentToUiComment(comment: BackendComment): Comment {
  const authorName = comment.authorName || "Community Member";
  const handle =
    authorName
      .toLowerCase()
      .replace(/[^a-z0-9_]/g, "_")
      .slice(0, 24) || "member";

  return {
    id: comment.id,
    postId: comment.postId,
    userId: comment.userId,
    parentId: comment.parentId,
    authorHandle: handle,
    authorName,
    authorInitials: getInitials(authorName),
    authorTone: "bg-[#0284c7] text-white",
    body: comment.body,
    isDeleted: comment.isDeleted,
    createdAt: comment.createdAt,
    updatedAt: comment.updatedAt,
    likes: 0,
  };
}

export async function fetchCommentsFromService(
  postId: string,
  options?: { includeDeleted?: boolean; page?: number; limit?: number }
): Promise<BackendPaginatedComments> {
  const qs = new URLSearchParams();
  if (options?.includeDeleted) qs.set("includeDeleted", "true");
  if (options?.page) qs.set("page", String(options.page));
  if (options?.limit) qs.set("limit", String(options.limit));
  const suffix = qs.toString() ? `?${qs.toString()}` : "";
  return engagementFetch<BackendPaginatedComments>(
    `/v1/posts/${encodeURIComponent(postId)}/comments${suffix}`
  );
}

export async function createCommentInService(
  postId: string,
  input: {
    body: string;
    userId?: string;
    authorName?: string;
    parentId?: string | null;
  },
  token?: string | null
): Promise<BackendComment> {
  return engagementFetch<BackendComment>(
    `/v1/posts/${encodeURIComponent(postId)}/comments`,
    {
      method: "POST",
      body: JSON.stringify(input),
    },
    token
  );
}

export async function updateCommentInService(
  commentId: string,
  body: string,
  token?: string | null
): Promise<BackendComment> {
  return engagementFetch<BackendComment>(
    `/v1/comments/${encodeURIComponent(commentId)}`,
    {
      method: "PATCH",
      body: JSON.stringify({ body }),
    },
    token
  );
}

export async function softDeleteCommentInService(
  commentId: string,
  deletedBy?: string,
  token?: string | null
): Promise<BackendComment> {
  const suffix = deletedBy ? `?deletedBy=${encodeURIComponent(deletedBy)}` : "";
  return engagementFetch<BackendComment>(
    `/v1/comments/${encodeURIComponent(commentId)}${suffix}`,
    { method: "DELETE" },
    token
  );
}

export async function restoreCommentInService(
  commentId: string,
  token?: string | null
): Promise<BackendComment> {
  return engagementFetch<BackendComment>(
    `/v1/comments/${encodeURIComponent(commentId)}/restore`,
    { method: "POST" },
    token
  );
}

export async function toggleLikeInService(
  postId: string,
  userId?: string,
  token?: string | null
): Promise<BackendLikeResult> {
  return engagementFetch<BackendLikeResult>(
    `/v1/posts/${encodeURIComponent(postId)}/likes/toggle`,
    {
      method: "POST",
      body: JSON.stringify(userId ? { userId } : {}),
    },
    token
  );
}

export async function fetchPostStatsFromService(
  postId: string,
  userId?: string,
  token?: string | null
): Promise<BackendPostStats> {
  const suffix = userId ? `?userId=${encodeURIComponent(userId)}` : "";
  return engagementFetch<BackendPostStats>(
    `/v1/posts/${encodeURIComponent(postId)}/stats${suffix}`,
    {},
    token
  );
}

export async function fetchBatchPostStatsFromService(
  postIds: string[],
  userId?: string,
  token?: string | null
): Promise<Record<string, BackendPostStats>> {
  return engagementFetch<Record<string, BackendPostStats>>(
    "/v1/posts/stats/batch",
    {
      method: "POST",
      body: JSON.stringify({ postIds, ...(userId ? { userId } : {}) }),
    },
    token
  );
}
