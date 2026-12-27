import { updateTag } from "next/cache";
import { type NextRequest, NextResponse } from "next/server";
import {
  mapBackendPostToUiPost,
  PostServiceError,
  restorePostInService,
} from "@/lib/posts-api";

export async function POST(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const restored = await restorePostInService(id);
    updateTag("posts");
    updateTag(`post-${id}`);
    return NextResponse.json({ success: true, data: mapBackendPostToUiPost(restored) });
  } catch (err) {
    if (err instanceof PostServiceError) {
      return NextResponse.json(
        { success: false, error: { code: err.code, message: err.message } },
        { status: err.status }
      );
    }
    return NextResponse.json(
      { success: false, error: { code: "INTERNAL_ERROR", message: "Failed to restore post" } },
      { status: 500 }
    );
  }
}
