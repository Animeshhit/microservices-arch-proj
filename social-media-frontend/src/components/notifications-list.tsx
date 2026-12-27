"use client";

import { CheckCheck } from "lucide-react";
import * as React from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { formatPostTimestamp } from "@/lib/format";
import type { NotificationItem } from "@/lib/types";
import { cn } from "@/lib/utils";

export function NotificationsList({
  initialItems,
}: {
  initialItems: NotificationItem[];
}) {
  const [items, setItems] = React.useState(initialItems);
  const unreadCount = items.filter((item) => !item.read).length;

  const markAllRead = () => {
    setItems((prev) => prev.map((item) => ({ ...item, read: true })));
  };

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <p className="text-muted-foreground text-sm">
          {unreadCount > 0 ? `${unreadCount} unread` : "All caught up"}
        </p>
        {unreadCount > 0 && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={markAllRead}
            className="text-brand h-10 rounded-full px-3 text-sm"
          >
            <CheckCheck className="size-4" />
            Mark all read
          </Button>
        )}
      </div>

      <div className="feed-card divide-border/70 divide-y overflow-hidden">
        {items.map((item) => {
          const content = (
            <div
              className={cn(
                "hover:bg-secondary/60 flex items-start gap-3 p-4 transition-colors",
                !item.read && "bg-brand-soft/45"
              )}
            >
              <span
                className={`flex size-10 shrink-0 items-center justify-center rounded-full text-xs font-semibold ${item.actorTone}`}
              >
                {item.actorInitials}
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-sm leading-relaxed">
                  <span className="text-foreground font-semibold">{item.actorName}</span>{" "}
                  <span className="text-muted-foreground">{item.message}</span>
                </p>
                <p className="text-muted-foreground mt-1 text-xs">
                  {formatPostTimestamp(item.createdAt)}
                </p>
              </div>
              {!item.read && (
                <span
                  className="bg-brand mt-2 size-2 shrink-0 rounded-full"
                  aria-label="Unread"
                />
              )}
            </div>
          );

          return item.postId ? (
            <Link key={item.id} href={`/posts/${item.postId}`} className="block">
              {content}
            </Link>
          ) : (
            <Link key={item.id} href={`/profile/${item.actorHandle}`} className="block">
              {content}
            </Link>
          );
        })}
      </div>
    </div>
  );
}
