import { BadgeCheck } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { PostActions } from "@/components/post-actions";
import { formatPostTimestamp } from "@/lib/format";
import type { Post } from "@/lib/types";

export function PostCard({ post, isLcp = false }: { post: Post; isLcp?: boolean }) {
  return (
    <article className="feed-card p-4 sm:p-5">
      <div className="flex items-start gap-3">
        <Link
          href={`/profile/${post.authorHandle}`}
          className={`flex size-11 shrink-0 items-center justify-center rounded-full text-sm font-semibold ${post.authorTone}`}
          aria-label={`View ${post.authorName}'s profile`}
        >
          {post.authorInitials}
        </Link>

        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
            <Link
              href={`/profile/${post.authorHandle}`}
              className="text-foreground inline-flex items-center gap-1 text-[15px] font-semibold tracking-tight underline-offset-2 hover:underline"
            >
              {post.authorName}
              {post.authorVerified && (
                <BadgeCheck
                  className="text-brand size-4 shrink-0"
                  aria-label="Verified"
                />
              )}
            </Link>
            <span className="text-muted-foreground text-sm">@{post.authorHandle}</span>
            <span className="text-muted-foreground text-xs">·</span>
            <time dateTime={post.createdAt} className="text-muted-foreground text-xs">
              {formatPostTimestamp(post.createdAt)}
            </time>
          </div>

          <Link href={`/posts/${post.id}`} className="mt-2 block space-y-1">
            {post.title && (
              <h3 className="text-foreground text-[16px] font-semibold tracking-tight">
                {post.title}
              </h3>
            )}
            <p className="text-foreground/92 text-[15px] leading-relaxed">
              {post.content}
            </p>
          </Link>

          {(post.isDeleted || (post.visibility && post.visibility !== "public")) && (
            <div className="mt-2 flex flex-wrap items-center gap-1.5">
              {post.isDeleted && (
                <span className="bg-destructive/10 text-destructive inline-flex h-5 items-center rounded-full px-2 text-[11px] font-medium">
                  Deleted
                </span>
              )}
              {post.visibility && post.visibility !== "public" && (
                <span className="bg-secondary text-secondary-foreground inline-flex h-5 items-center rounded-full px-2 text-[11px] font-medium capitalize">
                  {post.visibility}
                </span>
              )}
            </div>
          )}

          {post.image && (
            <Link
              href={`/posts/${post.id}`}
              className="border-border/70 mt-3 block overflow-hidden rounded-2xl border"
            >
              <div className="bg-muted relative aspect-[4/3] w-full">
                <Image
                  src={post.image}
                  alt={post.imageAlt ?? post.authorName}
                  fill
                  sizes="(max-width: 768px) 100vw, 680px"
                  priority={isLcp}
                  className="object-cover transition-transform duration-300 hover:scale-[1.015]"
                />
              </div>
            </Link>
          )}

          <div className="mt-2.5 flex items-center justify-between gap-2">
            <Link
              href={`/explore?topic=${encodeURIComponent(post.topic)}`}
              className="bg-brand-soft text-brand inline-flex h-6 items-center rounded-full px-2.5 text-xs font-medium capitalize hover:opacity-85"
            >
              #{post.topic}
            </Link>
            <span className="text-muted-foreground text-xs">
              {post.readTimeMinutes} min read
            </span>
          </div>

          <PostActions
            postId={post.id}
            initialLikes={post.likes}
            initialLiked={post.liked}
            commentsCount={post.commentsCount}
            initialReposts={post.reposts}
          />
        </div>
      </div>
    </article>
  );
}
