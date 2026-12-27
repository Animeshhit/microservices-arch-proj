import { ArrowLeft } from "lucide-react";
import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AppFrame } from "@/components/app-frame";
import { CommentForm } from "@/components/comment-form";
import { FeedSkeleton } from "@/components/feed-skeleton";
import { PostCard } from "@/components/post-card";
import { PostManageControls } from "@/components/post-manage-controls";
import { getCommentsByPostId, getPostById } from "@/lib/data";
import { formatPostTimestamp } from "@/lib/format";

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
    getCommentsByPostId(id),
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

        {comments.length === 0 ? (
          <div className="feed-card text-muted-foreground py-10 text-center text-sm">
            No replies yet. Be the first to share a perspective.
          </div>
        ) : (
          <div className="space-y-3">
            {comments.map((comment) => (
              <article key={comment.id} className="feed-card p-4">
                <div className="flex items-start gap-3">
                  <Link
                    href={`/profile/${comment.authorHandle}`}
                    className={`flex size-9 shrink-0 items-center justify-center rounded-full text-xs font-semibold ${comment.authorTone}`}
                  >
                    {comment.authorInitials}
                  </Link>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                      <Link
                        href={`/profile/${comment.authorHandle}`}
                        className="text-foreground text-sm font-semibold hover:underline"
                      >
                        {comment.authorName}
                      </Link>
                      <span className="text-muted-foreground text-xs">
                        @{comment.authorHandle}
                      </span>
                      <span className="text-muted-foreground text-xs">·</span>
                      <time
                        dateTime={comment.createdAt}
                        className="text-muted-foreground text-xs"
                      >
                        {formatPostTimestamp(comment.createdAt)}
                      </time>
                    </div>
                    <p className="text-foreground/90 mt-1.5 text-sm leading-relaxed">
                      {comment.body}
                    </p>
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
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
