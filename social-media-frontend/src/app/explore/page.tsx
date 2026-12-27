import { BadgeCheck } from "lucide-react";
import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { AppFrame } from "@/components/app-frame";
import { ExploreSearch } from "@/components/explore-search";
import { FeedSkeleton } from "@/components/feed-skeleton";
import { FeedStream } from "@/components/feed-stream";
import { FollowButton } from "@/components/follow-button";
import { getCreators, getPublicPostsPage, getTrendingTopics } from "@/lib/data";
import { formatCompactNumber } from "@/lib/format";

export const metadata: Metadata = {
  title: "Explore",
  description: "Discover notes, topics, and creators across Ripple.",
};

async function ExploreResults({
  searchParams,
}: {
  searchParams: Promise<{ topic?: string; q?: string }>;
}) {
  const params = await searchParams;
  const topic = params.topic?.trim().toLowerCase() || "all";
  const query = params.q?.trim() || "";

  const [initialPage, topics, creators] = await Promise.all([
    getPublicPostsPage({
      topic: topic === "all" ? undefined : topic,
      query: query || undefined,
      cursor: 0,
      limit: 6,
    }),
    getTrendingTopics(),
    getCreators(),
  ]);

  return (
    <div className="space-y-6">
      <ExploreSearch topics={topics} initialTopic={topic} initialQuery={query} />

      <div className="grid items-start gap-6 lg:grid-cols-12">
        <div className="space-y-3 lg:col-span-8">
          <p className="text-muted-foreground text-xs font-medium tracking-wider uppercase">
            {initialPage.total} {initialPage.total === 1 ? "result" : "results"}
            {topic !== "all" ? ` in #${topic}` : ""}
            {query ? ` for "${query}"` : ""}
          </p>
          <FeedStream
            key={`${topic}:${query}`}
            initialPage={initialPage}
            topic={topic === "all" ? undefined : topic}
            query={query || undefined}
          />
        </div>

        <aside className="space-y-4 lg:sticky lg:top-24 lg:col-span-4">
          <section className="glass-panel p-5">
            <h2 className="text-foreground text-sm font-semibold tracking-tight">
              Creators directory
            </h2>
            <ul className="mt-3 space-y-3.5">
              {creators.map((creator) => (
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
                        {formatCompactNumber(creator.followers)} followers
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

export default function ExplorePage({
  searchParams,
}: {
  searchParams: Promise<{ topic?: string; q?: string }>;
}) {
  return (
    <AppFrame>
      <div className="space-y-5">
        <div>
          <h1 className="text-heading text-foreground">Explore</h1>
          <p className="text-muted-foreground text-sm">
            Search thoughtful notes by topic, keyword, or creator.
          </p>
        </div>

        <Suspense fallback={<FeedSkeleton count={4} />}>
          <ExploreResults searchParams={searchParams} />
        </Suspense>
      </div>
    </AppFrame>
  );
}
