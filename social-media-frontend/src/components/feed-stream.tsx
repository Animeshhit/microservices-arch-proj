"use client";

import * as React from "react";
import { useInfiniteQuery } from "@tanstack/react-query";
import { useWindowVirtualizer } from "@tanstack/react-virtual";
import { Loader2 } from "lucide-react";
import { PostCard } from "@/components/post-card";
import { Button } from "@/components/ui/button";
import type { PostsPage } from "@/lib/data";

const VIRTUALIZATION_THRESHOLD = 12;

export function FeedStream({
  initialPage,
  topic,
  query,
}: {
  initialPage: PostsPage;
  topic?: string;
  query?: string;
}) {
  const listRef = React.useRef<HTMLDivElement>(null);
  const [scrollMargin, setScrollMargin] = React.useState(0);

  const { data, fetchNextPage, hasNextPage, isFetchingNextPage, isError, refetch } =
    useInfiniteQuery<PostsPage>({
      queryKey: ["posts", topic ?? "all", query ?? ""],
      initialPageParam: 0,
      queryFn: async ({ pageParam }) => {
        const qs = new URLSearchParams();
        if (topic && topic !== "all") qs.set("topic", topic);
        if (query) qs.set("q", query);
        qs.set("cursor", String(pageParam));
        qs.set("limit", "6");

        const res = await fetch(`/api/posts?${qs.toString()}`);
        if (!res.ok) throw new Error("Failed to load posts");
        return (await res.json()) as PostsPage;
      },
      getNextPageParam: (lastPage) => lastPage.nextCursor ?? undefined,
      initialData: {
        pages: [initialPage],
        pageParams: [0],
      },
    });

  const posts = React.useMemo(
    () => data?.pages.flatMap((page) => page.items) ?? [],
    [data]
  );

  const useVirtual = posts.length > VIRTUALIZATION_THRESHOLD;

  React.useLayoutEffect(() => {
    if (!useVirtual || !listRef.current) return;
    setScrollMargin(listRef.current.offsetTop);
  }, [useVirtual]);

  const virtualizer = useWindowVirtualizer({
    count: useVirtual ? posts.length : 0,
    estimateSize: () => 280,
    overscan: 4,
    scrollMargin,
  });

  if (posts.length === 0) {
    return (
      <div className="feed-card py-14 text-center">
        <p className="text-base font-semibold">No posts match this view</p>
        <p className="text-muted-foreground mt-1 text-sm">
          Try another topic or share the first note.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div ref={listRef} className="relative w-full">
        {useVirtual ? (
          <div
            style={{
              height: `${virtualizer.getTotalSize()}px`,
              width: "100%",
              position: "relative",
            }}
          >
            {virtualizer.getVirtualItems().map((virtualRow) => {
              const post = posts[virtualRow.index];
              if (!post) return null;
              return (
                <div
                  key={post.id}
                  data-index={virtualRow.index}
                  ref={virtualizer.measureElement}
                  className="pb-4"
                  style={{
                    position: "absolute",
                    top: 0,
                    left: 0,
                    width: "100%",
                    transform: `translateY(${
                      virtualRow.start - virtualizer.options.scrollMargin
                    }px)`,
                  }}
                >
                  <PostCard post={post} isLcp={virtualRow.index === 0} />
                </div>
              );
            })}
          </div>
        ) : (
          <div className="space-y-4">
            {posts.map((post, index) => (
              <PostCard key={post.id} post={post} isLcp={index === 0} />
            ))}
          </div>
        )}
      </div>

      {isError && (
        <div className="feed-card flex items-center justify-between gap-3 p-4 text-sm">
          <span className="text-destructive">Unable to load more posts.</span>
          <Button
            variant="outline"
            size="sm"
            onClick={() => void refetch()}
            className="h-10 rounded-full"
          >
            Retry
          </Button>
        </div>
      )}

      {hasNextPage && (
        <div className="flex justify-center pt-1">
          <Button
            type="button"
            variant="outline"
            disabled={isFetchingNextPage}
            onClick={() => void fetchNextPage()}
            className="h-11 rounded-full px-6 text-sm"
          >
            {isFetchingNextPage && <Loader2 className="size-4 animate-spin" />}
            {isFetchingNextPage ? "Loading..." : "Load more notes"}
          </Button>
        </div>
      )}
    </div>
  );
}
