"use client";

import { ImagePlus, Loader2, X } from "lucide-react";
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
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { uploadImageDirectToPost } from "@/lib/direct-upload";
import type { PostVisibility, Topic } from "@/lib/types";
import { createPostSchema, type CreatePostValues } from "@/lib/validation";

const ALLOWED_MIME_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
  "image/avif",
]);

interface PendingImage {
  file: File;
  previewUrl: string;
}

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
  const [pendingImage, setPendingImage] = React.useState<PendingImage | null>(null);
  const [inputKey, setInputKey] = React.useState(0);
  const fileInputRef = React.useRef<HTMLInputElement>(null);

  React.useEffect(() => {
    return () => {
      if (pendingImage?.previewUrl) {
        URL.revokeObjectURL(pendingImage.previewUrl);
      }
    };
  }, [pendingImage]);

  const form = useForm<CreatePostValues>({
    resolver: zodResolver(createPostSchema),
    defaultValues: {
      title: "",
      content: "",
      topic: topics[0]?.slug ?? "engineering",
      visibility: "public",
    },
  });

  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    if (!ALLOWED_MIME_TYPES.has(file.type)) {
      toast.error("Please select a JPEG, PNG, WebP, GIF, or AVIF image");
      event.target.value = "";
      return;
    }

    if (file.size > 10 * 1024 * 1024) {
      toast.error("Image must be 10 MB or smaller");
      event.target.value = "";
      return;
    }

    setPendingImage({
      file,
      previewUrl: URL.createObjectURL(file),
    });
  };

  const clearImage = () => {
    setPendingImage(null);
    setInputKey((k) => k + 1);
  };

  const handleSubmit = form.handleSubmit(async (values) => {
    setSubmitting(true);
    const result = await createPostAction({
      title: values.title,
      content: values.content,
      topic: values.topic,
      visibility: (values.visibility ?? "public") as PostVisibility,
    });

    if (!result.ok || !result.data) {
      setSubmitting(false);
      toast.error(result.error ?? "Unable to publish post");
      return;
    }

    if (pendingImage) {
      try {
        await uploadImageDirectToPost(
          result.data.id,
          pendingImage.file,
          values.title?.trim() || null
        );
      } catch (err) {
        setSubmitting(false);
        toast.error(
          err instanceof Error
            ? `Post created, but image upload failed: ${err.message}`
            : "Post created, but image upload failed"
        );
        await queryClient.invalidateQueries({ queryKey: ["posts"] });
        router.refresh();
        return;
      }
    }

    setSubmitting(false);
    toast.success("Post published to stream");
    form.reset({
      title: "",
      content: "",
      topic: topics[0]?.slug ?? "engineering",
      visibility: "public",
    });
    setPendingImage(null);
    setInputKey((k) => k + 1);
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
            Share a post
          </DialogTitle>
          <DialogDescription className="text-sm">
            Publish directly to post-image-service with optional media upload.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="composer-title" className="text-sm">
              Title (optional)
            </Label>
            <Input
              id="composer-title"
              placeholder="Give your post a short title"
              className="bg-background/70 h-11 rounded-xl text-sm"
              {...form.register("title")}
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="composer-content" className="text-sm">
              Your note
            </Label>
            <Textarea
              id="composer-content"
              rows={4}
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

          {/* Image Upload */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <Label htmlFor="composer-image" className="text-sm">
                Image (optional)
              </Label>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-8 rounded-full px-3 text-xs"
                onClick={() => fileInputRef.current?.click()}
              >
                <ImagePlus className="mr-1.5 size-3.5" />
                {pendingImage ? "Change image" : "Attach image"}
              </Button>
            </div>
            <input
              key={inputKey}
              ref={fileInputRef}
              id="composer-image"
              type="file"
              accept="image/jpeg,image/png,image/webp,image/gif,image/avif"
              className="sr-only"
              onChange={handleFileChange}
            />
            {pendingImage && (
              <div className="border-border/70 relative overflow-hidden rounded-2xl border">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={pendingImage.previewUrl}
                  alt={pendingImage.file.name}
                  className="max-h-48 w-full object-cover"
                />
                <button
                  type="button"
                  onClick={clearImage}
                  aria-label="Remove attached image"
                  className="bg-background/80 text-foreground absolute top-2 right-2 inline-flex size-7 items-center justify-center rounded-full backdrop-blur"
                >
                  <X className="size-4" />
                </button>
              </div>
            )}
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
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

            <div className="space-y-1.5">
              <Label htmlFor="composer-visibility" className="text-sm">
                Visibility
              </Label>
              <select
                id="composer-visibility"
                className="border-input bg-background/70 focus-visible:ring-ring h-11 w-full rounded-xl border px-3 text-sm outline-none focus-visible:ring-2"
                {...form.register("visibility")}
              >
                <option value="public">Public</option>
                <option value="followers">Followers</option>
                <option value="private">Private</option>
              </select>
            </div>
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
