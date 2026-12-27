import { updateTag } from "next/cache";
import { type NextRequest, NextResponse } from "next/server";
import {
  createCommentInService,
  EngagementServiceError,
  fetchCommentsFromService,
  mapBackendCommentToUiComment,
} from "@/lib/engagement-api";

function errorResponse(err: unknown, fallback: string) {
  if (err instanceof EngagementServiceError) {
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
    const pageRaw = Number(request.nextUrl.searchParams.get("page") ?? "1");
    const limitRaw = Number(request.nextUrl.searchParams.get("limit") ?? "50");

    const res = await fetchCommentsFromService(id, {
      includeDeleted,
      page: Number.isFinite(pageRaw) ? pageRaw : 1,
      limit: Number.isFinite(limitRaw) ? limitRaw : 50,
    });
    return NextResponse.json({
      success: true,
      data: { ...res, items: res.items.map(mapBackendCommentToUiComment) },
    });
  } catch (err) {
    return errorResponse(err, "Failed to fetch comments");
  }
}

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const body = (await request.json()) as {
      body: string;
      userId?: string;
      authorName?: string;
      parentId?: string | null;
    };
    const created = await createCommentInService(id, body);
    updateTag(`comments-${id}`);
    updateTag(`post-${id}`);
    updateTag("posts");
    return NextResponse.json(
      { success: true, data: mapBackendCommentToUiComment(created) },
      { status: 201 }
    );
  } catch (err) {
    return errorResponse(err, "Failed to create comment");
  }
}
