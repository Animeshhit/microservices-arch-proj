import { updateTag } from "next/cache";
import { type NextRequest, NextResponse } from "next/server";
import {
  EngagementServiceError,
  mapBackendCommentToUiComment,
  softDeleteCommentInService,
  updateCommentInService,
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

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const body = (await request.json()) as { body: string };
    const updated = await updateCommentInService(id, body.body);
    updateTag(`comments-${updated.postId}`);
    return NextResponse.json({
      success: true,
      data: mapBackendCommentToUiComment(updated),
    });
  } catch (err) {
    return errorResponse(err, "Failed to update comment");
  }
}

export async function DELETE(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const deletedBy = request.nextUrl.searchParams.get("deletedBy") ?? undefined;
    const deleted = await softDeleteCommentInService(id, deletedBy);
    updateTag(`comments-${deleted.postId}`);
    updateTag(`post-${deleted.postId}`);
    updateTag("posts");
    return NextResponse.json({
      success: true,
      data: mapBackendCommentToUiComment(deleted),
    });
  } catch (err) {
    return errorResponse(err, "Failed to delete comment");
  }
}
