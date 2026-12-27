import { BadgeCheck, MapPin } from "lucide-react";
import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AppFrame } from "@/components/app-frame";
import { FeedSkeleton } from "@/components/feed-skeleton";
import { FollowButton } from "@/components/follow-button";
import { PostCard } from "@/components/post-card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { getCreatorByHandle, getPostsByHandle } from "@/lib/data";
import { formatCompactNumber } from "@/lib/format";

export const metadata: Metadata = {
  title: "Profile",
  description: "View a creator profile and their notes on Ripple.",
};

async function ProfileContent({ params }: { params: Promise<{ handle: string }> }) {
  const { handle } = await params;
  const [creator, posts] = await Promise.all([
    getCreatorByHandle(handle),
    getPostsByHandle(handle),
  ]);

  if (!creator) {
    notFound();
  }

  const mediaPosts = posts.filter((post) => Boolean(post.image));

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      {/* Glass Profile Header */}
      <section className="glass-panel p-6 sm:p-8">
        <div className="flex flex-col gap-5 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex items-start gap-4">
            <span
              className={`flex size-16 shrink-0 items-center justify-center rounded-full text-xl font-semibold shadow-sm sm:size-20 ${creator.avatarTone}`}
            >
              {creator.initials}
            </span>
            <div className="min-w-0 space-y-1">
              <div className="flex flex-wrap items-center gap-1.5">
                <h1 className="text-foreground text-xl font-semibold tracking-tight sm:text-2xl">
                  {creator.name}
                </h1>
                {creator.verified && (
                  <BadgeCheck className="text-brand size-5 shrink-0" />
                )}
              </div>
              <p className="text-muted-foreground text-sm">
                @{creator.handle} · {creator.role}
              </p>
              <p className="text-muted-foreground inline-flex items-center gap-1 text-xs">
                <MapPin className="size-3.5" />
                {creator.location}
              </p>
            </div>
          </div>

          <FollowButton name={creator.name} />
        </div>

        <p className="text-foreground/90 mt-4 max-w-2xl text-[15px] leading-relaxed">
          {creator.bio}
        </p>

        <div className="border-border/70 mt-5 flex flex-wrap gap-6 border-t pt-4 text-sm">
          <div>
            <span className="text-foreground font-semibold tabular-nums">
              {formatCompactNumber(creator.followers)}
            </span>{" "}
            <span className="text-muted-foreground">followers</span>
          </div>
          <div>
            <span className="text-foreground font-semibold tabular-nums">
              {formatCompactNumber(creator.following)}
            </span>{" "}
            <span className="text-muted-foreground">following</span>
          </div>
          <div>
            <span className="text-foreground font-semibold tabular-nums">
              {posts.length}
            </span>{" "}
            <span className="text-muted-foreground">notes</span>
          </div>
        </div>
      </section>

      <Tabs defaultValue="posts" className="space-y-4">
        <TabsList className="h-11 rounded-full p-1 sm:h-10">
          <TabsTrigger value="posts" className="rounded-full px-5 text-sm">
            Notes ({posts.length})
          </TabsTrigger>
          <TabsTrigger value="media" className="rounded-full px-5 text-sm">
            Media ({mediaPosts.length})
          </TabsTrigger>
        </TabsList>

        <TabsContent value="posts" className="space-y-4">
          {posts.length === 0 ? (
            <div className="feed-card text-muted-foreground py-12 text-center text-sm">
              No notes published yet.
            </div>
          ) : (
            posts.map((post, idx) => (
              <PostCard key={post.id} post={post} isLcp={idx === 0} />
            ))
          )}
        </TabsContent>

        <TabsContent value="media" className="space-y-4">
          {mediaPosts.length === 0 ? (
            <div className="feed-card text-muted-foreground py-12 text-center text-sm">
              No media notes yet.{" "}
              <Link href="/explore" className="text-brand hover:underline">
                Explore photography
              </Link>
            </div>
          ) : (
            mediaPosts.map((post) => <PostCard key={post.id} post={post} />)
          )}
        </TabsContent>
      </Tabs>
    </div>
  );
}

export default function ProfilePage({ params }: { params: Promise<{ handle: string }> }) {
  return (
    <AppFrame>
      <Suspense fallback={<FeedSkeleton count={3} />}>
        <ProfileContent params={params} />
      </Suspense>
    </AppFrame>
  );
}
