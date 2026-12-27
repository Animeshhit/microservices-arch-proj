"use client";

import { Loader2 } from "lucide-react";
import * as React from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useTheme } from "next-themes";
import { useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";
import { updateSettingsAction } from "@/app/actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import type { SessionUser } from "@/lib/types";
import { settingsSchema, type SettingsValues } from "@/lib/validation";

export function SettingsForm({ user }: { user: SessionUser | null }) {
  const { theme, setTheme } = useTheme();
  const [saving, setSaving] = React.useState(false);

  const form = useForm<SettingsValues>({
    resolver: zodResolver(settingsSchema),
    defaultValues: {
      displayName: user?.name ?? "Arjun Mehta",
      handle:
        user?.email
          .split("@")[0]
          ?.replace(/[^a-z0-9_]/gi, "_")
          .toLowerCase() ?? "arjun_m",
      bio: "Distributed systems & interface performance. Writing notes about fast web software.",
      location: "Bengaluru, IN",
      digestEmails: true,
      reduceMotionHint: false,
      privateProfile: false,
    },
  });

  const handleSubmit = form.handleSubmit(async (values) => {
    setSaving(true);
    const result = await updateSettingsAction(values);
    setSaving(false);
    if (!result.ok) {
      toast.error(result.error ?? "Unable to save settings");
      return;
    }
    toast.success("Preferences updated");
  });

  const digestEmails = useWatch({ control: form.control, name: "digestEmails" });
  const privateProfile = useWatch({ control: form.control, name: "privateProfile" });
  const reduceMotionHint = useWatch({
    control: form.control,
    name: "reduceMotionHint",
  });

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      <section className="feed-card space-y-4 p-5 sm:p-6">
        <div>
          <h2 className="text-base font-semibold tracking-tight">Profile</h2>
          <p className="text-muted-foreground text-sm">
            How your name and bio appear across posts and replies.
          </p>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="set-name">Display name</Label>
            <Input
              id="set-name"
              className="h-11 rounded-xl"
              {...form.register("displayName")}
            />
            {form.formState.errors.displayName && (
              <p className="text-destructive text-xs">
                {form.formState.errors.displayName.message}
              </p>
            )}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="set-handle">Handle</Label>
            <Input
              id="set-handle"
              className="h-11 rounded-xl font-mono text-sm"
              {...form.register("handle")}
            />
            {form.formState.errors.handle && (
              <p className="text-destructive text-xs">
                {form.formState.errors.handle.message}
              </p>
            )}
          </div>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="set-bio">Bio</Label>
          <Textarea
            id="set-bio"
            rows={3}
            className="rounded-2xl"
            {...form.register("bio")}
          />
          {form.formState.errors.bio && (
            <p className="text-destructive text-xs">
              {form.formState.errors.bio.message}
            </p>
          )}
        </div>

        <div className="space-y-1.5 sm:max-w-xs">
          <Label htmlFor="set-location">Location</Label>
          <Input
            id="set-location"
            className="h-11 rounded-xl"
            {...form.register("location")}
          />
        </div>
      </section>

      <section className="feed-card space-y-4 p-5 sm:p-6">
        <div>
          <h2 className="text-base font-semibold tracking-tight">Appearance</h2>
          <p className="text-muted-foreground text-sm">
            Choose light, dark, or match your system preference.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          {(["light", "dark", "system"] as const).map((option) => (
            <Button
              key={option}
              type="button"
              variant={theme === option ? "default" : "outline"}
              onClick={() => setTheme(option)}
              className={
                theme === option
                  ? "h-11 rounded-full bg-[#0071E3] px-5 text-white capitalize hover:bg-[#0062c4] sm:h-10"
                  : "h-11 rounded-full px-5 capitalize sm:h-10"
              }
            >
              {option}
            </Button>
          ))}
        </div>
      </section>

      <section className="feed-card space-y-4 p-5 sm:p-6">
        <div>
          <h2 className="text-base font-semibold tracking-tight">
            Notifications & Privacy
          </h2>
          <p className="text-muted-foreground text-sm">
            Control emails, motion sensitivity, and profile visibility.
          </p>
        </div>

        <div className="divide-border/70 divide-y">
          <div className="flex items-center justify-between gap-4 py-3">
            <div>
              <p className="text-sm font-medium">Weekly digest emails</p>
              <p className="text-muted-foreground text-xs">
                Receive a calm summary of replies and saved threads.
              </p>
            </div>
            <Switch
              checked={digestEmails}
              onCheckedChange={(checked) => form.setValue("digestEmails", checked)}
            />
          </div>

          <div className="flex items-center justify-between gap-4 py-3">
            <div>
              <p className="text-sm font-medium">Private profile</p>
              <p className="text-muted-foreground text-xs">
                Require approval before new followers can view your notes.
              </p>
            </div>
            <Switch
              checked={privateProfile}
              onCheckedChange={(checked) => form.setValue("privateProfile", checked)}
            />
          </div>

          <div className="flex items-center justify-between gap-4 py-3">
            <div>
              <p className="text-sm font-medium">Reduced motion preference</p>
              <p className="text-muted-foreground text-xs">
                Always respects your OS prefers-reduced-motion setting automatically.
              </p>
            </div>
            <Switch
              checked={reduceMotionHint}
              onCheckedChange={(checked) => form.setValue("reduceMotionHint", checked)}
            />
          </div>
        </div>
      </section>

      <div className="flex justify-end">
        <Button
          type="submit"
          disabled={saving}
          className="h-11 rounded-full bg-[#0071E3] px-7 text-sm font-medium text-white hover:bg-[#0062c4] sm:h-10"
        >
          {saving && <Loader2 className="size-4 animate-spin" />}
          Save changes
        </Button>
      </div>
    </form>
  );
}
