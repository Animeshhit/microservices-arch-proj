import { type NextRequest, NextResponse } from "next/server";
import { getPublicPostsPage } from "@/lib/data";

export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl;
  const topic = searchParams.get("topic") ?? undefined;
  const query = searchParams.get("q") ?? undefined;
  const cursorRaw = Number(searchParams.get("cursor") ?? "0");
  const limitRaw = Number(searchParams.get("limit") ?? "6");

  const page = await getPublicPostsPage({
    topic,
    query,
    cursor: Number.isFinite(cursorRaw) ? cursorRaw : 0,
    limit: Number.isFinite(limitRaw) ? limitRaw : 6,
  });

  return NextResponse.json(page, {
    headers: {
      "cache-control": "public, s-maxage=30, stale-while-revalidate=120",
    },
  });
}
