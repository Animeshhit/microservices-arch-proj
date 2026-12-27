import { ArrowLeft } from "lucide-react";
import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AppFrame } from "@/components/app-frame";
import { CommentForm } from "@/components/comment-form";
import { CommentsList } from "@/components/comments-list";
import { FeedSkeleton } from "@/components/feed-skeleton";
import { PostCard } from "@/components/post-card";
import { PostManageControls } from "@/components/post-manage-controls";
import { getCommentsByPostId, getPostById } from "@/lib/data";

export const metadata: Metadata = {
  title: "Post",
  description: "Read a note and join the conversation on Ripple.",
};

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function PostDetailContent({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ includeDeleted?: string }>;
}) {
  const { id } = await params;
  const sp = await searchParams;
  const includeDeleted = sp.includeDeleted === "true";

  const [post, comments] = await Promise.all([
    getPostById(id, includeDeleted),
    getCommentsByPostId(id, includeDeleted),
  ]);

  if (!post) {
    notFound();
  }

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <Link
        href="/feed"
        className="text-muted-foreground hover:text-foreground inline-flex min-h-11 items-center gap-1.5 rounded-full px-2 text-sm font-medium"
      >
        <ArrowLeft className="size-4" />
        Back to stream
      </Link>

      <PostCard post={post} isLcp />

      {UUID_PATTERN.test(post.id) && <PostManageControls post={post} />}

      <CommentForm postId={post.id} />

      <section className="space-y-3">
        <h2 className="text-foreground text-sm font-semibold tracking-tight">
          Replies ({comments.length})
        </h2>

        <CommentsList comments={comments} />
      </section>
    </div>
  );
}

export default function PostDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ includeDeleted?: string }>;
}) {
  return (
    <AppFrame>
      <Suspense fallback={<FeedSkeleton count={3} />}>
        <PostDetailContent params={params} searchParams={searchParams} />
      </Suspense>
    </AppFrame>
  );
}
