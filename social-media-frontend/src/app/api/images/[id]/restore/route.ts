import { updateTag } from "next/cache";
import { type NextRequest, NextResponse } from "next/server";
import { PostServiceError, restoreImageInService } from "@/lib/posts-api";

export async function POST(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const restored = await restoreImageInService(id);
    updateTag("posts");
    updateTag(`post-${restored.postId}`);
    return NextResponse.json({ success: true, data: restored });
  } catch (err) {
    if (err instanceof PostServiceError) {
      return NextResponse.json(
        { success: false, error: { code: err.code, message: err.message } },
        { status: err.status }
      );
    }
    return NextResponse.json(
      { success: false, error: { code: "INTERNAL_ERROR", message: "Failed to restore image" } },
      { status: 500 }
    );
  }
}
