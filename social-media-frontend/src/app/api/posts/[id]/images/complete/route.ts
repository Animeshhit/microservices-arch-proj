import { updateTag } from "next/cache";
import { type NextRequest, NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import {
  completePostImageUploadInService,
  PostServiceError,
} from "@/lib/posts-api";

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const body = (await request.json()) as {
      storageKey: string;
      originalName: string;
      mimeType: string;
      sizeBytes: number;
      caption?: string | null;
      sortOrder?: number;
    };
    const user = await getSessionUser();
    const image = await completePostImageUploadInService(id, {
      ...body,
      userId: user?.sub ?? user?.email ?? "anonymous",
    });
    updateTag("posts");
    updateTag(`post-${id}`);
    return NextResponse.json({ success: true, data: image }, { status: 201 });
  } catch (err) {
    if (err instanceof PostServiceError) {
      return NextResponse.json(
        { success: false, error: { code: err.code, message: err.message } },
        { status: err.status }
      );
    }
    return NextResponse.json(
      { success: false, error: { code: "INTERNAL_ERROR", message: "Failed to complete upload" } },
      { status: 500 }
    );
  }
}
