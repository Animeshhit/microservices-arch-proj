import { getServerEnv } from "./env";
import type { Post, PostMedia, PostVisibility } from "./types";

interface ApiEnvelope<T> {
  success: boolean;
  data?: T;
  error?: {
    code?: string;
    message?: string;
  };
}

export interface BackendPost {
  id: string;
  userId: string;
  title: string;
  content: string;
  visibility: PostVisibility;
  isDeleted: boolean;
  deletedAt: string | null;
  deletedBy: string | null;
  createdAt: string;
  updatedAt: string;
  images: PostMedia[];
}

export interface BackendPaginatedPosts {
  items: BackendPost[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface BackendPaginatedImages {
  items: PostMedia[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export class PostServiceError extends Error {
  public readonly status: number;
  public readonly code: string;

  constructor(message: string, status = 500, code = "POST_SERVICE_ERROR") {
    super(message);
    this.name = "PostServiceError";
    this.status = status;
    this.code = code;
  }
}

async function postServiceFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  const baseUrl = getServerEnv().POST_IMAGE_SERVICE_URL.replace(/\/+$/, "");
  const headers = new Headers(init.headers);
  if (init.body !== undefined && !headers.has("content-type")) {
    headers.set("content-type", "application/json");
  }
  headers.set("accept", "application/json");

  let response: Response;
  try {
    response = await fetch(`${baseUrl}${path}`, {
      ...init,
      headers,
      cache: "no-store",
      signal: init.signal ?? AbortSignal.timeout(10000),
    });
  } catch (err) {
    const reason = err instanceof Error ? err.message : "Service unreachable";
    throw new PostServiceError(
      `Cannot connect to post-image-service at ${baseUrl} (${reason})`,
      503,
      "SERVICE_UNREACHABLE"
    );
  }

  const payload = (await response.json().catch(() => null)) as ApiEnvelope<T> | null;
  if (!response.ok || !payload?.success) {
    throw new PostServiceError(
      payload?.error?.message ?? `post-image-service returned HTTP ${response.status}`,
      response.status,
      payload?.error?.code ?? "API_ERROR"
    );
  }

  return payload.data as T;
}

function getInitials(label: string): string {
  return (
    label
      .trim()
      .split(/[\s._-]+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase() ?? "")
      .join("") || "SM"
  );
}

export function mapBackendPostToUiPost(post: BackendPost): Post {
  const authorLabel = post.userId && post.userId !== "anonymous" ? post.userId : "Community Member";
  const handle = authorLabel
    .toLowerCase()
    .replace(/[^a-z0-9_]/g, "_")
    .slice(0, 24) || "community";
  const activeImages = (post.images ?? []).filter((img) => !img.isDeleted);
  const cover = activeImages[0] ?? post.images?.[0];
  const wordCount = post.content.trim().split(/\s+/).filter(Boolean).length;

  return {
    id: post.id,
    title: post.title,
    visibility: post.visibility,
    isDeleted: post.isDeleted,
    deletedAt: post.deletedAt,
    authorId: post.userId,
    authorHandle: handle,
    authorName: authorLabel,
    authorInitials: getInitials(authorLabel),
    authorTone: "bg-[#0071E3] text-white",
    authorVerified: false,
    content: post.content,
    topic: "community",
    image: cover?.url,
    imageAlt: cover?.caption ?? post.title,
    images: post.images ?? [],
    createdAt: post.createdAt,
    updatedAt: post.updatedAt,
    likes: 0,
    commentsCount: 0,
    reposts: 0,
    readTimeMinutes: Math.max(1, Math.ceil(wordCount / 200)),
  };
}

export async function fetchPostsFromService(params?: {
  userId?: string;
  visibility?: PostVisibility;
  includeDeleted?: boolean;
  page?: number;
  limit?: number;
}): Promise<BackendPaginatedPosts> {
  const qs = new URLSearchParams();
  if (params?.userId) qs.set("userId", params.userId);
  if (params?.visibility) qs.set("visibility", params.visibility);
  if (params?.includeDeleted) qs.set("includeDeleted", "true");
  if (params?.page) qs.set("page", String(params.page));
  if (params?.limit) qs.set("limit", String(params.limit));
  const suffix = qs.toString() ? `?${qs.toString()}` : "";
  return postServiceFetch<BackendPaginatedPosts>(`/v1/posts${suffix}`);
}

export async function fetchPostFromService(
  postId: string,
  includeDeleted = false
): Promise<BackendPost> {
  const suffix = includeDeleted ? "?includeDeleted=true" : "";
  return postServiceFetch<BackendPost>(`/v1/posts/${encodeURIComponent(postId)}${suffix}`);
}

export async function createPostInService(input: {
  title: string;
  content: string;
  visibility?: PostVisibility;
  userId?: string;
}): Promise<BackendPost> {
  return postServiceFetch<BackendPost>("/v1/posts", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export async function updatePostInService(
  postId: string,
  input: {
    title?: string;
    content?: string;
    visibility?: PostVisibility;
  }
): Promise<BackendPost> {
  return postServiceFetch<BackendPost>(`/v1/posts/${encodeURIComponent(postId)}`, {
    method: "PATCH",
    body: JSON.stringify(input),
  });
}

export async function softDeletePostInService(
  postId: string,
  deletedBy?: string
): Promise<BackendPost> {
  const suffix = deletedBy ? `?deletedBy=${encodeURIComponent(deletedBy)}` : "";
  return postServiceFetch<BackendPost>(`/v1/posts/${encodeURIComponent(postId)}${suffix}`, {
    method: "DELETE",
  });
}

export async function restorePostInService(postId: string): Promise<BackendPost> {
  return postServiceFetch<BackendPost>(`/v1/posts/${encodeURIComponent(postId)}/restore`, {
    method: "POST",
  });
}

export interface BackendPresignedUpload {
  key: string;
  uploadUrl: string;
  method: "PUT";
  headers: Record<string, string>;
  expiresIn: number;
}

export async function presignPostImageUploadInService(
  postId: string,
  input: {
    userId?: string;
    originalName: string;
    mimeType: string;
    sizeBytes?: number;
    expiresIn?: number;
  }
): Promise<BackendPresignedUpload> {
  return postServiceFetch<BackendPresignedUpload>(
    `/v1/posts/${encodeURIComponent(postId)}/images/presign`,
    {
      method: "POST",
      body: JSON.stringify(input),
    }
  );
}

export async function completePostImageUploadInService(
  postId: string,
  input: {
    userId?: string;
    storageKey: string;
    originalName: string;
    mimeType: string;
    sizeBytes: number;
    caption?: string | null;
    sortOrder?: number;
  }
): Promise<PostMedia> {
  return postServiceFetch<PostMedia>(
    `/v1/posts/${encodeURIComponent(postId)}/images/complete`,
    {
      method: "POST",
      body: JSON.stringify(input),
    }
  );
}

export async function uploadPostImageInService(
  postId: string,
  input: {
    userId?: string;
    originalName: string;
    mimeType: string;
    dataBase64: string;
    caption?: string | null;
    sortOrder?: number;
  }
): Promise<PostMedia> {
  return postServiceFetch<PostMedia>(`/v1/posts/${encodeURIComponent(postId)}/images`, {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export async function fetchPostImagesFromService(
  postId: string,
  includeDeleted = false
): Promise<PostMedia[]> {
  const suffix = includeDeleted ? "?includeDeleted=true" : "";
  return postServiceFetch<PostMedia[]>(
    `/v1/posts/${encodeURIComponent(postId)}/images${suffix}`
  );
}

export async function softDeleteImageInService(
  imageId: string,
  deletedBy?: string
): Promise<PostMedia> {
  const suffix = deletedBy ? `?deletedBy=${encodeURIComponent(deletedBy)}` : "";
  return postServiceFetch<PostMedia>(`/v1/images/${encodeURIComponent(imageId)}${suffix}`, {
    method: "DELETE",
  });
}

export async function restoreImageInService(imageId: string): Promise<PostMedia> {
  return postServiceFetch<PostMedia>(`/v1/images/${encodeURIComponent(imageId)}/restore`, {
    method: "POST",
  });
}
