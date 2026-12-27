import { updateTag } from "next/cache";
import { type NextRequest, NextResponse } from "next/server";
import { EngagementServiceError, toggleLikeInService } from "@/lib/engagement-api";

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const body = (await request.json().catch(() => ({}))) as { userId?: string };
    const result = await toggleLikeInService(id, body.userId);
    updateTag(`post-${id}`);
    updateTag("posts");
    return NextResponse.json({ success: true, data: result });
  } catch (err) {
    if (err instanceof EngagementServiceError) {
      return NextResponse.json(
        { success: false, error: { code: err.code, message: err.message } },
        { status: err.status }
      );
    }
    return NextResponse.json(
      { success: false, error: { code: "INTERNAL_ERROR", message: "Failed to toggle like" } },
      { status: 500 }
    );
  }
}
