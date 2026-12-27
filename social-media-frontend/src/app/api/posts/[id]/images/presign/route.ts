import { type NextRequest, NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import {
  PostServiceError,
  presignPostImageUploadInService,
} from "@/lib/posts-api";

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const body = (await request.json()) as {
      originalName: string;
      mimeType: string;
      sizeBytes?: number;
      expiresIn?: number;
    };
    const user = await getSessionUser();
    const result = await presignPostImageUploadInService(id, {
      ...body,
      userId: user?.sub ?? user?.email ?? "anonymous",
    });
    return NextResponse.json({ success: true, data: result });
  } catch (err) {
    if (err instanceof PostServiceError) {
      return NextResponse.json(
        { success: false, error: { code: err.code, message: err.message } },
        { status: err.status }
      );
    }
    return NextResponse.json(
      { success: false, error: { code: "INTERNAL_ERROR", message: "Failed to presign upload" } },
      { status: 500 }
    );
  }
}
