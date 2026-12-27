"use server";

import { updateTag } from "next/cache";
import { redirect } from "next/navigation";
import { clearSessionCookie, getSessionUser, setSessionCookie } from "@/lib/auth";
import { insertCommentRecord, insertPostRecord } from "@/lib/data";
import { getServerEnv } from "@/lib/env";
import type { ActionResult, Comment, Post } from "@/lib/types";
import {
  createCommentSchema,
  createPostSchema,
  loginSchema,
  registerSchema,
  settingsSchema,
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

export async function createPostAction(input: {
  content: string;
  topic: string;
}): Promise<ActionResult<Post>> {
  const parsed = createPostSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid post" };
  }

  const user = await getSessionUser();
  const displayName = user?.name ?? "Guest Creator";
  const handle = user
    ? user.email
        .split("@")[0]
        ?.replace(/[^a-z0-9_]/gi, "_")
        .toLowerCase() || "member"
    : "arjun_m";

  const newPost: Post = {
    id: `post-${Date.now()}`,
    authorHandle: handle,
    authorName: displayName,
    authorInitials: getInitials(displayName) || "RP",
    authorTone: "bg-[#0071E3] text-white",
    authorVerified: Boolean(user),
    content: parsed.data.content,
    topic: parsed.data.topic.toLowerCase(),
    createdAt: new Date().toISOString(),
    likes: 0,
    commentsCount: 0,
    reposts: 0,
    readTimeMinutes: 1,
  };

  insertPostRecord(newPost);
  updateTag("posts");
  return { ok: true, data: newPost };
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
