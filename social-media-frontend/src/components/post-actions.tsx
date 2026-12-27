"use client";

import { Bookmark, Heart, MessageCircle, Repeat2, Share2 } from "lucide-react";
import * as React from "react";
import Link from "next/link";
import { toast } from "sonner";
import { toggleLikeAction } from "@/app/actions";
import { formatCompactNumber } from "@/lib/format";
import { cn } from "@/lib/utils";

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function PostActions({
  postId,
  initialLikes,
  initialLiked = false,
  commentsCount,
  initialReposts,
}: {
  postId: string;
  initialLikes: number;
  initialLiked?: boolean;
  commentsCount: number;
  initialReposts: number;
}) {
  const [liked, setLiked] = React.useState(initialLiked);
  const [likesCount, setLikesCount] = React.useState(initialLikes);
  const [likeBusy, setLikeBusy] = React.useState(false);
  const [reposted, setReposted] = React.useState(false);
  const [saved, setSaved] = React.useState(false);

  const repostsCount = initialReposts + (reposted ? 1 : 0);

  const handleToggleLike = async () => {
    const nextLiked = !liked;
    const prevLiked = liked;
    const prevCount = likesCount;

    setLiked(nextLiked);
    setLikesCount(Math.max(0, prevCount + (nextLiked ? 1 : -1)));

    // Demo seed posts are local-only; UUID posts persist in faviourite-service
    if (!UUID_PATTERN.test(postId)) return;

    setLikeBusy(true);
    const res = await toggleLikeAction(postId);
    setLikeBusy(false);

    if (!res.ok || !res.data) {
      setLiked(prevLiked);
      setLikesCount(prevCount);
      toast.error(res.error ?? "Unable to update like");
      return;
    }

    setLiked(res.data.liked);
    setLikesCount(res.data.likesCount);
  };

  const handleShare = async () => {
    try {
      const url = `${window.location.origin}/posts/${postId}`;
      await navigator.clipboard.writeText(url);
      toast.success("Post link copied");
    } catch {
      toast.error("Unable to copy link");
    }
  };

  return (
    <div className="flex items-center justify-between gap-1 pt-2">
      <div className="flex items-center gap-1 sm:gap-2">
        <button
          type="button"
          onClick={() => void handleToggleLike()}
          disabled={likeBusy}
          aria-pressed={liked}
          aria-label={liked ? "Unlike post" : "Like post"}
          className={cn(
            "inline-flex min-h-11 items-center gap-1.5 rounded-full px-3 text-xs font-medium transition-colors sm:min-h-9",
            liked
              ? "bg-brand-soft text-brand"
              : "text-muted-foreground hover:bg-secondary hover:text-foreground"
          )}
        >
          <Heart className={cn("size-4", liked && "fill-current")} />
          <span className="tabular-nums">{formatCompactNumber(likesCount)}</span>
        </button>

        <Link
          href={`/posts/${postId}`}
          aria-label="View replies"
          className="text-muted-foreground hover:bg-secondary hover:text-foreground inline-flex min-h-11 items-center gap-1.5 rounded-full px-3 text-xs font-medium transition-colors sm:min-h-9"
        >
          <MessageCircle className="size-4" />
          <span className="tabular-nums">{formatCompactNumber(commentsCount)}</span>
        </Link>

        <button
          type="button"
          onClick={() => setReposted((prev) => !prev)}
          aria-pressed={reposted}
          aria-label="Repost"
          className={cn(
            "inline-flex min-h-11 items-center gap-1.5 rounded-full px-3 text-xs font-medium transition-colors sm:min-h-9",
            reposted
              ? "bg-brand-soft text-brand"
              : "text-muted-foreground hover:bg-secondary hover:text-foreground"
          )}
        >
          <Repeat2 className="size-4" />
          <span className="tabular-nums">{formatCompactNumber(repostsCount)}</span>
        </button>
      </div>

      <div className="flex items-center gap-0.5">
        <button
          type="button"
          onClick={() => {
            setSaved((prev) => !prev);
            toast.success(!saved ? "Saved to bookmarks" : "Removed from bookmarks");
          }}
          aria-pressed={saved}
          aria-label={saved ? "Remove bookmark" : "Bookmark post"}
          className={cn(
            "inline-flex size-11 items-center justify-center rounded-full transition-colors sm:size-9",
            saved
              ? "bg-brand-soft text-brand"
              : "text-muted-foreground hover:bg-secondary hover:text-foreground"
          )}
        >
          <Bookmark className={cn("size-4", saved && "fill-current")} />
        </button>

        <button
          type="button"
          onClick={handleShare}
          aria-label="Copy link to post"
          className="text-muted-foreground hover:bg-secondary hover:text-foreground inline-flex size-11 items-center justify-center rounded-full transition-colors sm:size-9"
        >
          <Share2 className="size-4" />
        </button>
      </div>
    </div>
  );
}
