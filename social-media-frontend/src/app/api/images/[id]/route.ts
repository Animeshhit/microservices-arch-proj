import { updateTag } from "next/cache";
import { type NextRequest, NextResponse } from "next/server";
import { PostServiceError, softDeleteImageInService } from "@/lib/posts-api";

export async function DELETE(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const deletedBy = request.nextUrl.searchParams.get("deletedBy") ?? undefined;
    const removed = await softDeleteImageInService(id, deletedBy);
    updateTag("posts");
    updateTag(`post-${removed.postId}`);
    return NextResponse.json({ success: true, data: removed });
  } catch (err) {
    if (err instanceof PostServiceError) {
      return NextResponse.json(
        { success: false, error: { code: err.code, message: err.message } },
        { status: err.status }
      );
    }
    return NextResponse.json(
      { success: false, error: { code: "INTERNAL_ERROR", message: "Failed to delete image" } },
      { status: 500 }
    );
  }
}
