import { BadgeCheck } from "lucide-react";
import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { AppFrame } from "@/components/app-frame";
import { ComposerTrigger } from "@/components/composer-trigger";
import { FeedSkeleton } from "@/components/feed-skeleton";
import { FeedStream } from "@/components/feed-stream";
import { FollowButton } from "@/components/follow-button";
import { getCreators, getPublicPostsPage, getTrendingTopics } from "@/lib/data";
import { formatCompactNumber } from "@/lib/format";

export const metadata: Metadata = {
  title: "Feed",
  description: "Your chronological stream of notes from creators and engineers.",
};

async function FeedContent() {
  const [initialPage, topics, creators] = await Promise.all([
    getPublicPostsPage({ cursor: 0, limit: 6 }),
    getTrendingTopics(),
    getCreators(),
  ]);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-heading text-foreground">Your stream</h1>
          <p className="text-muted-foreground text-sm">
            Chronological notes from engineers, designers, and makers.
          </p>
        </div>
        <ComposerTrigger topics={topics} />
      </div>

      <div className="grid items-start gap-6 lg:grid-cols-12">
        <div className="lg:col-span-8">
          <FeedStream initialPage={initialPage} />
        </div>

        <aside className="space-y-4 lg:sticky lg:top-24 lg:col-span-4">
          <section className="glass-panel p-5">
            <h2 className="text-foreground text-sm font-semibold tracking-tight">
              Trending topics
            </h2>
            <ul className="mt-3 space-y-2">
              {topics.map((topic) => (
                <li key={topic.slug}>
                  <Link
                    href={`/explore?topic=${encodeURIComponent(topic.slug)}`}
                    className="hover:bg-secondary/70 flex min-h-11 items-center justify-between rounded-xl px-2.5 py-1.5 transition-colors"
                  >
                    <div>
                      <p className="text-foreground text-sm font-medium">
                        #{topic.label}
                      </p>
                      <p className="text-muted-foreground text-xs">
                        {formatCompactNumber(topic.postsCount)} notes
                      </p>
                    </div>
                    <span className="text-brand text-xs font-medium">View</span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>

          <section className="feed-card p-5">
            <h2 className="text-foreground text-sm font-semibold tracking-tight">
              Suggested creators
            </h2>
            <ul className="mt-3 space-y-3">
              {creators.slice(0, 3).map((creator) => (
                <li key={creator.id} className="flex items-center justify-between gap-3">
                  <Link
                    href={`/profile/${creator.handle}`}
                    className="flex min-w-0 items-center gap-2.5"
                  >
                    <span
                      className={`flex size-10 shrink-0 items-center justify-center rounded-full text-xs font-semibold ${creator.avatarTone}`}
                    >
                      {creator.initials}
                    </span>
                    <div className="min-w-0">
                      <p className="text-foreground inline-flex items-center gap-1 truncate text-sm font-medium">
                        {creator.name}
                        {creator.verified && (
                          <BadgeCheck className="text-brand size-3.5 shrink-0" />
                        )}
                      </p>
                      <p className="text-muted-foreground truncate text-xs">
                        @{creator.handle}
                      </p>
                    </div>
                  </Link>
                  <FollowButton name={creator.name} />
                </li>
              ))}
            </ul>
          </section>
        </aside>
      </div>
    </div>
  );
}

export default function FeedPage() {
  return (
    <AppFrame>
      <Suspense fallback={<FeedSkeleton count={4} />}>
        <FeedContent />
      </Suspense>
    </AppFrame>
  );
}
