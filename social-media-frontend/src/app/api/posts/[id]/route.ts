import { updateTag } from "next/cache";
import { type NextRequest, NextResponse } from "next/server";
import {
  fetchPostFromService,
  mapBackendPostToUiPost,
  PostServiceError,
  softDeletePostInService,
  updatePostInService,
} from "@/lib/posts-api";

function errorResponse(err: unknown, fallback: string) {
  if (err instanceof PostServiceError) {
    return NextResponse.json(
      { success: false, error: { code: err.code, message: err.message } },
      { status: err.status }
    );
  }
  return NextResponse.json(
    { success: false, error: { code: "INTERNAL_ERROR", message: fallback } },
    { status: 500 }
  );
}

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const includeDeleted = request.nextUrl.searchParams.get("includeDeleted") === "true";
    const post = await fetchPostFromService(id, includeDeleted);
    return NextResponse.json({ success: true, data: mapBackendPostToUiPost(post) });
  } catch (err) {
    return errorResponse(err, "Failed to fetch post");
  }
}

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const body = (await request.json()) as {
      title?: string;
      content?: string;
      visibility?: "public" | "followers" | "private";
    };
    const updated = await updatePostInService(id, body);
    updateTag("posts");
    updateTag(`post-${id}`);
    return NextResponse.json({ success: true, data: mapBackendPostToUiPost(updated) });
  } catch (err) {
    return errorResponse(err, "Failed to update post");
  }
}

export async function DELETE(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const deletedBy = request.nextUrl.searchParams.get("deletedBy") ?? undefined;
    const deleted = await softDeletePostInService(id, deletedBy);
    updateTag("posts");
    updateTag(`post-${id}`);
    return NextResponse.json({ success: true, data: mapBackendPostToUiPost(deleted) });
  } catch (err) {
    return errorResponse(err, "Failed to delete post");
  }
}
