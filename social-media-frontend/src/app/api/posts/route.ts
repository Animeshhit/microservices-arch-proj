import { updateTag } from "next/cache";
import { type NextRequest, NextResponse } from "next/server";
import { getPublicPostsPage } from "@/lib/data";
import {
  createPostInService,
  mapBackendPostToUiPost,
  PostServiceError,
} from "@/lib/posts-api";

export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl;
  const topic = searchParams.get("topic") ?? undefined;
  const query = searchParams.get("q") ?? undefined;
  const includeDeleted = searchParams.get("includeDeleted") === "true";
  const cursorRaw = Number(searchParams.get("cursor") ?? "0");
  const limitRaw = Number(searchParams.get("limit") ?? "6");

  const page = await getPublicPostsPage({
    topic,
    query,
    includeDeleted,
    cursor: Number.isFinite(cursorRaw) ? cursorRaw : 0,
    limit: Number.isFinite(limitRaw) ? limitRaw : 6,
  });

  return NextResponse.json(page, {
    headers: {
      "cache-control": "no-store",
    },
  });
}

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as {
      title?: string;
      content?: string;
      visibility?: "public" | "followers" | "private";
      userId?: string;
    };

    const created = await createPostInService({
      title: body.title ?? "",
      content: body.content ?? "",
      visibility: body.visibility,
      userId: body.userId,
    });

    updateTag("posts");
    return NextResponse.json(
      { success: true, data: mapBackendPostToUiPost(created) },
      { status: 201 }
    );
  } catch (err) {
    if (err instanceof PostServiceError) {
      return NextResponse.json(
        { success: false, error: { code: err.code, message: err.message } },
        { status: err.status }
      );
    }
    return NextResponse.json(
      { success: false, error: { code: "INTERNAL_ERROR", message: "Failed to create post" } },
      { status: 500 }
    );
  }
}
