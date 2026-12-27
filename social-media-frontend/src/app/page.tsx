import { ArrowRight, Compass, Layers, Zap } from "lucide-react";
import { Suspense } from "react";
import Image from "next/image";
import Link from "next/link";
import { AppFrame } from "@/components/app-frame";
import { FeedSkeleton } from "@/components/feed-skeleton";
import { HeroReveal } from "@/components/hero-reveal";
import { PostCard } from "@/components/post-card";
import { Button } from "@/components/ui/button";
import { getFeaturedPosts } from "@/lib/data";

async function FeaturedPreview() {
  const posts = await getFeaturedPosts(2);
  return (
    <div className="grid gap-4 md:grid-cols-2">
      {posts.map((post) => (
        <PostCard key={post.id} post={post} />
      ))}
    </div>
  );
}

const PILLARS = [
  {
    icon: Zap,
    title: "Built for speed",
    description:
      "Server Components, Cache Components, and the React Compiler keep every route crisp on mobile and desktop.",
  },
  {
    icon: Layers,
    title: "Glass with restraint",
    description:
      "Translucent surfaces frame navigation and modals while reading cards stay opaque for effortless legibility.",
  },
  {
    icon: Compass,
    title: "Signal over noise",
    description:
      "Follow topics and creators you respect in a calm chronological stream without aggressive engagement traps.",
  },
];

export default function LandingPage() {
  return (
    <AppFrame>
      <div className="space-y-12 pb-6 sm:space-y-16">
        {/* Hero Glass Card */}
        <section className="glass-panel overflow-hidden p-6 sm:p-10 lg:p-12">
          <div className="grid items-center gap-8 lg:grid-cols-12">
            <HeroReveal className="space-y-5 lg:col-span-6">
              <p className="text-brand text-sm font-semibold tracking-tight">
                Introducing Ripple
              </p>
              <h1 className="text-display text-foreground">
                Quiet conversations for people who build.
              </h1>
              <p className="text-muted-foreground max-w-xl text-base leading-relaxed sm:text-lg">
                Share crisp notes, design studies, and engineering takeaways in a fast,
                chronological community crafted for clarity.
              </p>
              <div className="flex flex-wrap items-center gap-3 pt-1">
                <Button
                  size="lg"
                  nativeButton={false}
                  render={<Link href="/feed" />}
                  className="h-12 rounded-full bg-[#0071E3] px-7 text-[15px] font-medium text-white shadow-[0_10px_24px_-10px_rgba(0,113,227,0.75)] hover:bg-[#0062c4]"
                >
                  Open the stream
                  <ArrowRight className="size-4" />
                </Button>
                <Button
                  size="lg"
                  variant="outline"
                  nativeButton={false}
                  render={<Link href="/register" />}
                  className="h-12 rounded-full px-6 text-[15px]"
                >
                  Create account
                </Button>
              </div>
            </HeroReveal>

            <HeroReveal delay={0.08} className="lg:col-span-6">
              <div className="relative aspect-[16/10] w-full overflow-hidden rounded-3xl border border-white/50 shadow-[0_24px_60px_-24px_rgba(0,55,120,0.45)] dark:border-white/10">
                <Image
                  src="/images/hero-glass.jpg"
                  alt="Translucent frosted blue architectural glass catching morning light"
                  fill
                  priority
                  sizes="(max-width: 1024px) 100vw, 520px"
                  className="object-cover"
                />
              </div>
            </HeroReveal>
          </div>
        </section>

        {/* Pillars */}
        <section className="grid gap-4 md:grid-cols-3">
          {PILLARS.map((pillar) => {
            const Icon = pillar.icon;
            return (
              <div key={pillar.title} className="feed-card p-6">
                <span className="bg-brand-soft text-brand mb-4 inline-flex size-10 items-center justify-center rounded-2xl">
                  <Icon className="size-5" />
                </span>
                <h2 className="text-foreground text-base font-semibold tracking-tight">
                  {pillar.title}
                </h2>
                <p className="text-muted-foreground mt-1.5 text-sm leading-relaxed">
                  {pillar.description}
                </p>
              </div>
            );
          })}
        </section>

        {/* Cached Community Preview */}
        <section className="space-y-4">
          <div className="flex flex-wrap items-end justify-between gap-2">
            <div>
              <h2 className="text-heading text-foreground">From the community</h2>
              <p className="text-muted-foreground mt-1 text-sm">
                Cached edge-ready notes streaming live from the Ripple feed.
              </p>
            </div>
            <Link
              href="/feed"
              className="text-brand inline-flex min-h-11 items-center gap-1 text-sm font-medium underline-offset-2 hover:underline"
            >
              Browse full feed
              <ArrowRight className="size-4" />
            </Link>
          </div>

          <Suspense fallback={<FeedSkeleton count={2} />}>
            <FeaturedPreview />
          </Suspense>
        </section>
      </div>
    </AppFrame>
  );
}
