"use server";

import { updateTag } from "next/cache";
import { redirect } from "next/navigation";
import { clearSessionCookie, getSessionUser, setSessionCookie } from "@/lib/auth";
import { insertCommentRecord } from "@/lib/data";
import { getServerEnv } from "@/lib/env";
import {
  createPostInService,
  mapBackendPostToUiPost,
  restoreImageInService,
  restorePostInService,
  softDeleteImageInService,
  softDeletePostInService,
  updatePostInService,
  uploadPostImageInService,
} from "@/lib/posts-api";
import type { ActionResult, Comment, Post, PostMedia, PostVisibility } from "@/lib/types";
import {
  createCommentSchema,
  createPostSchema,
  loginSchema,
  registerSchema,
  settingsSchema,
  updatePostSchema,
} from "@/lib/validation";

interface AuthResponseEnvelope {
  success: boolean;
  data?: {
    token: string;
    user: {
      id: string;
      name: string;
      email: string;
      role: string;
    };
  };
  error?: {
    message?: string;
  };
}

function getInitials(name: string): string {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
}

export async function loginAction(input: {
  email: string;
  password: string;
}): Promise<ActionResult<{ name: string; email: string }>> {
  const parsed = loginSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid input" };
  }

  const env = getServerEnv();
  try {
    const response = await fetch(`${env.AUTH_SERVICE_URL}/v1/auth/login`, {
      method: "POST",
      headers: { "content-type": "application/json", accept: "application/json" },
      body: JSON.stringify(parsed.data),
      cache: "no-store",
      signal: AbortSignal.timeout(8000),
    });

    const payload = (await response
      .json()
      .catch(() => null)) as AuthResponseEnvelope | null;
    if (!response.ok || !payload?.success || !payload.data?.token) {
      return {
        ok: false,
        error: payload?.error?.message ?? "Invalid email or password",
      };
    }

    await setSessionCookie(payload.data.token);
    return {
      ok: true,
      data: { name: payload.data.user.name, email: payload.data.user.email },
    };
  } catch (err) {
    const reason = err instanceof Error ? err.message : "Service unavailable";
    return {
      ok: false,
      error: `Unable to reach auth-service at ${env.AUTH_SERVICE_URL} (${reason})`,
    };
  }
}

export async function registerAction(input: {
  name: string;
  email: string;
  password: string;
}): Promise<ActionResult<{ name: string; email: string }>> {
  const parsed = registerSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid input" };
  }

  const env = getServerEnv();
  try {
    const response = await fetch(`${env.AUTH_SERVICE_URL}/v1/auth/register`, {
      method: "POST",
      headers: { "content-type": "application/json", accept: "application/json" },
      body: JSON.stringify(parsed.data),
      cache: "no-store",
      signal: AbortSignal.timeout(8000),
    });

    const payload = (await response
      .json()
      .catch(() => null)) as AuthResponseEnvelope | null;
    if (!response.ok || !payload?.success || !payload.data?.token) {
      return {
        ok: false,
        error: payload?.error?.message ?? "Unable to create account",
      };
    }

    await setSessionCookie(payload.data.token);
    return {
      ok: true,
      data: { name: payload.data.user.name, email: payload.data.user.email },
    };
  } catch (err) {
    const reason = err instanceof Error ? err.message : "Service unavailable";
    return {
      ok: false,
      error: `Unable to reach auth-service at ${env.AUTH_SERVICE_URL} (${reason})`,
    };
  }
}

export async function logoutAction(): Promise<never> {
  await clearSessionCookie();
  redirect("/login");
}

function toErrorMessage(err: unknown, fallback: string): string {
  return err instanceof Error ? err.message : fallback;
}

export async function createPostAction(input: {
  title?: string;
  content: string;
  topic: string;
  visibility?: PostVisibility;
  image?: {
    originalName: string;
    mimeType: string;
    dataBase64: string;
    caption?: string | null;
  };
}): Promise<ActionResult<Post>> {
  const parsed = createPostSchema.safeParse({
    title: input.title,
    content: input.content,
    topic: input.topic,
    visibility: input.visibility,
  });
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid post" };
  }

  const user = await getSessionUser();
  const userId = user?.sub ?? user?.email ?? "anonymous";
  const derivedTitle =
    parsed.data.title?.trim() ||
    parsed.data.content.trim().slice(0, 60) ||
    "Untitled Post";

  try {
    const created = await createPostInService({
      title: derivedTitle,
      content: parsed.data.content,
      visibility: parsed.data.visibility ?? "public",
      userId,
    });

    if (input.image?.dataBase64) {
      const uploaded = await uploadPostImageInService(created.id, {
        userId,
        originalName: input.image.originalName,
        mimeType: input.image.mimeType,
        dataBase64: input.image.dataBase64,
        caption: input.image.caption ?? null,
      });
      created.images = [uploaded];
    }

    updateTag("posts");
    return { ok: true, data: mapBackendPostToUiPost(created) };
  } catch (err) {
    return { ok: false, error: toErrorMessage(err, "Unable to publish post") };
  }
}

export async function updatePostAction(input: {
  postId: string;
  title?: string;
  content?: string;
  visibility?: PostVisibility;
}): Promise<ActionResult<Post>> {
  const parsed = updatePostSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid update" };
  }

  try {
    const updated = await updatePostInService(parsed.data.postId, {
      title: parsed.data.title,
      content: parsed.data.content,
      visibility: parsed.data.visibility,
    });
    updateTag("posts");
    updateTag(`post-${parsed.data.postId}`);
    return { ok: true, data: mapBackendPostToUiPost(updated) };
  } catch (err) {
    return { ok: false, error: toErrorMessage(err, "Unable to update post") };
  }
}

export async function deletePostAction(postId: string): Promise<ActionResult<Post>> {
  const user = await getSessionUser();
  try {
    const deleted = await softDeletePostInService(postId, user?.sub ?? user?.email);
    updateTag("posts");
    updateTag(`post-${postId}`);
    return { ok: true, data: mapBackendPostToUiPost(deleted) };
  } catch (err) {
    return { ok: false, error: toErrorMessage(err, "Unable to delete post") };
  }
}

export async function restorePostAction(postId: string): Promise<ActionResult<Post>> {
  try {
    const restored = await restorePostInService(postId);
    updateTag("posts");
    updateTag(`post-${postId}`);
    return { ok: true, data: mapBackendPostToUiPost(restored) };
  } catch (err) {
    return { ok: false, error: toErrorMessage(err, "Unable to restore post") };
  }
}

export async function uploadPostImageAction(
  postId: string,
  input: {
    originalName: string;
    mimeType: string;
    dataBase64: string;
    caption?: string | null;
    sortOrder?: number;
  }
): Promise<ActionResult<PostMedia>> {
  const user = await getSessionUser();
  try {
    const uploaded = await uploadPostImageInService(postId, {
      ...input,
      userId: user?.sub ?? user?.email ?? "anonymous",
    });
    updateTag("posts");
    updateTag(`post-${postId}`);
    return { ok: true, data: uploaded };
  } catch (err) {
    return { ok: false, error: toErrorMessage(err, "Unable to upload image") };
  }
}

export async function deleteImageAction(imageId: string): Promise<ActionResult<PostMedia>> {
  const user = await getSessionUser();
  try {
    const deleted = await softDeleteImageInService(imageId, user?.sub ?? user?.email);
    updateTag("posts");
    updateTag(`post-${deleted.postId}`);
    return { ok: true, data: deleted };
  } catch (err) {
    return { ok: false, error: toErrorMessage(err, "Unable to delete image") };
  }
}

export async function restoreImageAction(imageId: string): Promise<ActionResult<PostMedia>> {
  try {
    const restored = await restoreImageInService(imageId);
    updateTag("posts");
    updateTag(`post-${restored.postId}`);
    return { ok: true, data: restored };
  } catch (err) {
    return { ok: false, error: toErrorMessage(err, "Unable to restore image") };
  }
}

export async function createCommentAction(input: {
  postId: string;
  body: string;
}): Promise<ActionResult<Comment>> {
  const parsed = createCommentSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid reply" };
  }

  const user = await getSessionUser();
  const displayName = user?.name ?? "Guest Reader";
  const handle = user
    ? user.email
        .split("@")[0]
        ?.replace(/[^a-z0-9_]/gi, "_")
        .toLowerCase() || "reader"
    : "guest_reader";

  const comment: Comment = {
    id: `cmt-${Date.now()}`,
    postId: parsed.data.postId,
    authorHandle: handle,
    authorName: displayName,
    authorInitials: getInitials(displayName) || "GR",
    authorTone: "bg-[#0284c7] text-white",
    body: parsed.data.body,
    createdAt: new Date().toISOString(),
    likes: 0,
  };

  insertCommentRecord(comment);
  updateTag(`comments-${parsed.data.postId}`);
  updateTag(`post-${parsed.data.postId}`);
  updateTag("posts");
  return { ok: true, data: comment };
}

export async function updateSettingsAction(input: {
  displayName: string;
  handle: string;
  bio: string;
  location: string;
  digestEmails: boolean;
  reduceMotionHint: boolean;
  privateProfile: boolean;
}): Promise<ActionResult> {
  const parsed = settingsSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid settings" };
  }
  return { ok: true };
}
