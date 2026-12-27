import { updateTag } from "next/cache";
import { type NextRequest, NextResponse } from "next/server";
import {
  fetchPostImagesFromService,
  PostServiceError,
  uploadPostImageInService,
} from "@/lib/posts-api";

function errorResponse(err: unknown, fallback: string) {
  if (err instanceof PostServiceError) {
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
    const items = await fetchPostImagesFromService(id, includeDeleted);
    return NextResponse.json({ success: true, data: items });
  } catch (err) {
    return errorResponse(err, "Failed to fetch post images");
  }
}

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const body = (await request.json()) as {
      userId?: string;
      originalName: string;
      mimeType: string;
      dataBase64: string;
      caption?: string | null;
      sortOrder?: number;
    };
    const uploaded = await uploadPostImageInService(id, body);
    updateTag("posts");
    updateTag(`post-${id}`);
    return NextResponse.json({ success: true, data: uploaded }, { status: 201 });
  } catch (err) {
    return errorResponse(err, "Failed to upload image");
  }
}
