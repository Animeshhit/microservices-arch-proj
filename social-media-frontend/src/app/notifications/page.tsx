import type { Metadata } from "next";
import { Suspense } from "react";
import { AppFrame } from "@/components/app-frame";
import { FeedSkeleton } from "@/components/feed-skeleton";
import { NotificationsList } from "@/components/notifications-list";
import { getNotifications } from "@/lib/data";

export const metadata: Metadata = {
  title: "Activity",
  description: "Recent likes, replies, mentions, and follows on Ripple.",
};

async function ActivityContent() {
  const items = await getNotifications();
  return <NotificationsList initialItems={items} />;
}

export default function NotificationsPage() {
  return (
    <AppFrame>
      <div className="mx-auto max-w-2xl space-y-5">
        <div>
          <h1 className="text-heading text-foreground">Activity</h1>
          <p className="text-muted-foreground text-sm">
            Calm updates for replies, likes, mentions, and new followers.
          </p>
        </div>

        <Suspense fallback={<FeedSkeleton count={3} />}>
          <ActivityContent />
        </Suspense>
      </div>
    </AppFrame>
  );
}
