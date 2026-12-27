"use client";

import { Search, X } from "lucide-react";
import * as React from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { Topic } from "@/lib/types";
import { cn } from "@/lib/utils";

export function ExploreSearch({
  topics,
  initialTopic,
  initialQuery,
}: {
  topics: Topic[];
  initialTopic: string;
  initialQuery: string;
}) {
  const router = useRouter();
  const [query, setQuery] = React.useState(initialQuery);

  const navigate = (nextTopic: string, nextQuery: string) => {
    const qs = new URLSearchParams();
    if (nextTopic && nextTopic !== "all") qs.set("topic", nextTopic);
    if (nextQuery.trim()) qs.set("q", nextQuery.trim());
    const suffix = qs.toString();
    router.push(suffix ? `/explore?${suffix}` : "/explore");
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    navigate(initialTopic, query);
  };

  return (
    <div className="space-y-3">
      <form onSubmit={handleSubmit} className="flex gap-2">
        <div className="relative flex-1">
          <Search className="text-muted-foreground pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2" />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search notes, topics, or creators..."
            className="bg-background/75 h-11 rounded-full pr-10 pl-10 text-sm"
          />
          {query && (
            <button
              type="button"
              onClick={() => {
                setQuery("");
                navigate(initialTopic, "");
              }}
              aria-label="Clear search"
              className="text-muted-foreground hover:text-foreground absolute top-1/2 right-1 inline-flex size-9 -translate-y-1/2 items-center justify-center rounded-full"
            >
              <X className="size-4" />
            </button>
          )}
        </div>
        <Button
          type="submit"
          className="h-11 rounded-full bg-[#0071E3] px-5 text-sm text-white hover:bg-[#0062c4]"
        >
          Search
        </Button>
      </form>

      <div className="flex gap-2 overflow-x-auto pb-1">
        <button
          type="button"
          onClick={() => navigate("all", query)}
          className={cn(
            "min-h-11 shrink-0 rounded-full px-4 text-sm font-medium transition-colors sm:min-h-9",
            initialTopic === "all"
              ? "bg-[#0071E3] text-white"
              : "border-border bg-background/70 text-foreground hover:bg-secondary border"
          )}
        >
          All topics
        </button>
        {topics.map((topic) => (
          <button
            key={topic.slug}
            type="button"
            onClick={() => navigate(topic.slug, query)}
            className={cn(
              "min-h-11 shrink-0 rounded-full px-4 text-sm font-medium transition-colors sm:min-h-9",
              initialTopic === topic.slug
                ? "bg-[#0071E3] text-white"
                : "border-border bg-background/70 text-foreground hover:bg-secondary border"
            )}
          >
            {topic.label}
          </button>
        ))}
      </div>
    </div>
  );
}
