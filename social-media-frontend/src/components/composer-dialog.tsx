"use client";

import { Loader2 } from "lucide-react";
import * as React from "react";
import { useRouter } from "next/navigation";
import { zodResolver } from "@hookform/resolvers/zod";
import { useQueryClient } from "@tanstack/react-query";
import { useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";
import { createPostAction } from "@/app/actions";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import type { Topic } from "@/lib/types";
import { createPostSchema, type CreatePostValues } from "@/lib/validation";

export function ComposerDialog({
  open,
  onOpenChange,
  topics,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  topics: Topic[];
}) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [submitting, setSubmitting] = React.useState(false);

  const form = useForm<CreatePostValues>({
    resolver: zodResolver(createPostSchema),
    defaultValues: {
      content: "",
      topic: topics[0]?.slug ?? "engineering",
    },
  });

  const handleSubmit = form.handleSubmit(async (values) => {
    setSubmitting(true);
    const result = await createPostAction(values);
    setSubmitting(false);

    if (!result.ok) {
      toast.error(result.error ?? "Unable to publish post");
      return;
    }

    toast.success("Post published to stream");
    form.reset({ content: "", topic: topics[0]?.slug ?? "engineering" });
    onOpenChange(false);
    await queryClient.invalidateQueries({ queryKey: ["posts"] });
    router.refresh();
  });

  const contentValue = useWatch({ control: form.control, name: "content" });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="glass-panel max-w-lg rounded-3xl p-6">
        <DialogHeader>
          <DialogTitle className="text-lg font-semibold tracking-tight">
            Share a note
          </DialogTitle>
          <DialogDescription className="text-sm">
            Keep it clear, thoughtful, and useful to your peers.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="composer-content" className="text-sm">
              Your note
            </Label>
            <Textarea
              id="composer-content"
              rows={5}
              placeholder="What are you building, learning, or noticing today?"
              className="bg-background/70 rounded-2xl text-[15px] leading-relaxed"
              {...form.register("content")}
            />
            <div className="flex items-center justify-between text-xs">
              <span className="text-destructive">
                {form.formState.errors.content?.message ?? ""}
              </span>
              <span className="text-muted-foreground tabular-nums">
                {contentValue.length}/600
              </span>
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="composer-topic" className="text-sm">
              Topic
            </Label>
            <select
              id="composer-topic"
              className="border-input bg-background/70 focus-visible:ring-ring h-11 w-full rounded-xl border px-3 text-sm outline-none focus-visible:ring-2"
              {...form.register("topic")}
            >
              {topics.map((topic) => (
                <option key={topic.slug} value={topic.slug}>
                  {topic.label}
                </option>
              ))}
            </select>
          </div>

          <DialogFooter className="gap-2 pt-1">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              className="h-11 rounded-full px-5 sm:h-10"
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={submitting}
              className="h-11 rounded-full bg-[#0071E3] px-6 text-white hover:bg-[#0062c4] sm:h-10"
            >
              {submitting && <Loader2 className="size-4 animate-spin" />}
              Publish
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
