import type { Metadata } from "next";
import { Suspense } from "react";
import { AppFrame } from "@/components/app-frame";
import { FeedSkeleton } from "@/components/feed-skeleton";
import { SettingsForm } from "@/components/settings-form";
import { getSessionUser } from "@/lib/auth";

export const metadata: Metadata = {
  title: "Settings",
  description: "Manage your Ripple profile, theme, and privacy preferences.",
};

async function SettingsContent() {
  const user = await getSessionUser();
  return <SettingsForm user={user} />;
}

export default function SettingsPage() {
  return (
    <AppFrame>
      <div className="mx-auto max-w-2xl space-y-5">
        <div>
          <h1 className="text-heading text-foreground">Settings</h1>
          <p className="text-muted-foreground text-sm">
            Tune your profile, color theme, and privacy defaults.
          </p>
        </div>

        <Suspense fallback={<FeedSkeleton count={2} />}>
          <SettingsContent />
        </Suspense>
      </div>
    </AppFrame>
  );
}
