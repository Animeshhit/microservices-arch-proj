import { updateTag } from "next/cache";
import { type NextRequest, NextResponse } from "next/server";
import {
  EngagementServiceError,
  mapBackendCommentToUiComment,
  restoreCommentInService,
} from "@/lib/engagement-api";

export async function POST(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const restored = await restoreCommentInService(id);
    updateTag(`comments-${restored.postId}`);
    updateTag(`post-${restored.postId}`);
    updateTag("posts");
    return NextResponse.json({
      success: true,
      data: mapBackendCommentToUiComment(restored),
    });
  } catch (err) {
    if (err instanceof EngagementServiceError) {
      return NextResponse.json(
        { success: false, error: { code: err.code, message: err.message } },
        { status: err.status }
      );
    }
    return NextResponse.json(
      { success: false, error: { code: "INTERNAL_ERROR", message: "Failed to restore comment" } },
      { status: 500 }
    );
  }
}
