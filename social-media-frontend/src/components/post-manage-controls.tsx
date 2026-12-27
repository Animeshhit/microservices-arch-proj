"use client";

import { ImagePlus, Loader2, Pencil, RotateCcw, Trash2 } from "lucide-react";
import * as React from "react";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  deleteImageAction,
  deletePostAction,
  restoreImageAction,
  restorePostAction,
  updatePostAction,
  uploadPostImageAction,
} from "@/app/actions";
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
import type { Post, PostMedia, PostVisibility } from "@/lib/types";

const ALLOWED_MIME_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
  "image/avif",
]);

export function PostManageControls({ post }: { post: Post }) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const fileInputRef = React.useRef<HTMLInputElement>(null);

  const [editOpen, setEditOpen] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  const [title, setTitle] = React.useState(post.title ?? "");
  const [content, setContent] = React.useState(post.content);
  const [visibility, setVisibility] = React.useState<PostVisibility>(
    post.visibility ?? "public"
  );

  const refreshAll = async () => {
    await queryClient.invalidateQueries({ queryKey: ["posts"] });
    router.refresh();
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !content.trim()) {
      toast.error("Title and content are required");
      return;
    }

    setBusy(true);
    const res = await updatePostAction({
      postId: post.id,
      title: title.trim(),
      content: content.trim(),
      visibility,
    });
    setBusy(false);

    if (!res.ok) {
      toast.error(res.error ?? "Failed to update post");
      return;
    }

    toast.success("Post updated");
    setEditOpen(false);
    await refreshAll();
  };

  const handleSoftDelete = async () => {
    setBusy(true);
    const res = await deletePostAction(post.id);
    setBusy(false);

    if (!res.ok) {
      toast.error(res.error ?? "Failed to delete post");
      return;
    }

    toast.success("Post moved to trash (soft deleted)", {
      action: {
        label: "Undo",
        onClick: () => {
          void handleRestore();
        },
      },
    });
    await refreshAll();
  };

  const handleRestore = async () => {
    setBusy(true);
    const res = await restorePostAction(post.id);
    setBusy(false);

    if (!res.ok) {
      toast.error(res.error ?? "Failed to restore post");
      return;
    }

    toast.success("Post restored");
    await refreshAll();
  };

  const handleUploadImage = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!ALLOWED_MIME_TYPES.has(file.type)) {
      toast.error("Please select a JPEG, PNG, WebP, GIF, or AVIF image");
      e.target.value = "";
      return;
    }

    if (file.size > 10 * 1024 * 1024) {
      toast.error("Image must be 10 MB or smaller");
      e.target.value = "";
      return;
    }

    const reader = new FileReader();
    reader.onload = async () => {
      const dataBase64 = typeof reader.result === "string" ? reader.result : "";
      if (!dataBase64) return;

      setBusy(true);
      const res = await uploadPostImageAction(post.id, {
        originalName: file.name,
        mimeType: file.type,
        dataBase64,
      });
      setBusy(false);
      e.target.value = "";

      if (!res.ok) {
        toast.error(res.error ?? "Failed to upload image");
        return;
      }

      toast.success("Image uploaded");
      await refreshAll();
    };
    reader.readAsDataURL(file);
  };

  const handleDeleteImage = async (img: PostMedia) => {
    setBusy(true);
    const res = await deleteImageAction(img.id);
    setBusy(false);

    if (!res.ok) {
      toast.error(res.error ?? "Failed to delete image");
      return;
    }

    toast.success("Image removed (soft deleted)");
    await refreshAll();
  };

  const handleRestoreImage = async (img: PostMedia) => {
    setBusy(true);
    const res = await restoreImageAction(img.id);
    setBusy(false);

    if (!res.ok) {
      toast.error(res.error ?? "Failed to restore image");
      return;
    }

    toast.success("Image restored");
    await refreshAll();
  };

  const images = post.images ?? [];

  return (
    <div className="feed-card space-y-4 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="text-muted-foreground text-xs font-medium">
          Post Controls {post.isDeleted ? "(Soft Deleted)" : ""}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {!post.isDeleted ? (
            <>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-8 rounded-full px-3 text-xs"
                onClick={() => fileInputRef.current?.click()}
                disabled={busy}
              >
                <ImagePlus className="mr-1.5 size-3.5" />
                Add image
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-8 rounded-full px-3 text-xs"
                onClick={() => {
                  setTitle(post.title ?? "");
                  setContent(post.content);
                  setVisibility(post.visibility ?? "public");
                  setEditOpen(true);
                }}
                disabled={busy}
              >
                <Pencil className="mr-1.5 size-3.5" />
                Edit
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="text-destructive hover:bg-destructive/10 h-8 rounded-full px-3 text-xs"
                onClick={() => void handleSoftDelete()}
                disabled={busy}
              >
                <Trash2 className="mr-1.5 size-3.5" />
                Soft delete
              </Button>
            </>
          ) : (
            <Button
              type="button"
              size="sm"
              className="h-8 rounded-full bg-[#0071E3] px-4 text-xs text-white hover:bg-[#0062c4]"
              onClick={() => void handleRestore()}
              disabled={busy}
            >
              <RotateCcw className="mr-1.5 size-3.5" />
              Restore post
            </Button>
          )}
        </div>
      </div>

      <input
        ref={fileInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/gif,image/avif"
        className="sr-only"
        onChange={handleUploadImage}
      />

      {images.length > 0 && (
        <div className="grid gap-3 sm:grid-cols-2">
          {images.map((img) => (
            <div
              key={img.id}
              className={`border-border/70 relative overflow-hidden rounded-2xl border ${
                img.isDeleted ? "opacity-55" : ""
              }`}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={img.url}
                alt={img.caption ?? img.originalName}
                className="h-36 w-full object-cover"
              />
              <div className="bg-background/90 flex items-center justify-between gap-2 px-3 py-2 text-xs">
                <span className="truncate font-medium">
                  {img.originalName}
                  {img.isDeleted ? " (deleted)" : ""}
                </span>
                {img.isDeleted ? (
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    className="h-7 px-2 text-xs"
                    disabled={busy}
                    onClick={() => void handleRestoreImage(img)}
                  >
                    <RotateCcw className="mr-1 size-3" />
                    Restore
                  </Button>
                ) : (
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    className="text-destructive h-7 px-2 text-xs"
                    disabled={busy}
                    onClick={() => void handleDeleteImage(img)}
                  >
                    <Trash2 className="mr-1 size-3" />
                    Remove
                  </Button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      <Dialog open={editOpen} onOpenChange={setEditOpen}>
        <DialogContent className="glass-panel max-w-lg rounded-3xl p-6">
          <DialogHeader>
            <DialogTitle className="text-lg font-semibold tracking-tight">
              Edit post
            </DialogTitle>
            <DialogDescription className="text-sm">
              Update the title, content, or visibility of this post.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSaveEdit} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="edit-title" className="text-sm">
                Title
              </Label>
              <Input
                id="edit-title"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="bg-background/70 h-11 rounded-xl text-sm"
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="edit-content" className="text-sm">
                Content
              </Label>
              <Textarea
                id="edit-content"
                rows={4}
                value={content}
                onChange={(e) => setContent(e.target.value)}
                className="bg-background/70 rounded-2xl text-sm"
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="edit-visibility" className="text-sm">
                Visibility
              </Label>
              <select
                id="edit-visibility"
                value={visibility}
                onChange={(e) => setVisibility(e.target.value as PostVisibility)}
                className="border-input bg-background/70 focus-visible:ring-ring h-11 w-full rounded-xl border px-3 text-sm outline-none focus-visible:ring-2"
              >
                <option value="public">Public</option>
                <option value="followers">Followers</option>
                <option value="private">Private</option>
              </select>
            </div>

            <DialogFooter className="gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setEditOpen(false)}
                className="h-10 rounded-full px-5"
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={busy}
                className="h-10 rounded-full bg-[#0071E3] px-6 text-white hover:bg-[#0062c4]"
              >
                {busy && <Loader2 className="size-4 animate-spin" />}
                Save changes
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
