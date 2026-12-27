"use client";

import { Pencil, RotateCcw, Trash2 } from "lucide-react";
import * as React from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { toast } from "sonner";
import {
  deleteCommentAction,
  restoreCommentAction,
  updateCommentAction,
} from "@/app/actions";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { formatPostTimestamp } from "@/lib/format";
import type { Comment } from "@/lib/types";

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function CommentsList({ comments }: { comments: Comment[] }) {
  const router = useRouter();
  const [editingId, setEditingId] = React.useState<string | null>(null);
  const [editBody, setEditBody] = React.useState("");
  const [busyId, setBusyId] = React.useState<string | null>(null);

  if (comments.length === 0) {
    return (
      <div className="feed-card text-muted-foreground py-10 text-center text-sm">
        No replies yet. Be the first to share a perspective.
      </div>
    );
  }

  const handleSave = async (commentId: string) => {
    if (!editBody.trim()) {
      toast.error("Comment cannot be empty");
      return;
    }
    setBusyId(commentId);
    const res = await updateCommentAction(commentId, editBody);
    setBusyId(null);

    if (!res.ok) {
      toast.error(res.error ?? "Failed to update comment");
      return;
    }

    toast.success("Comment updated");
    setEditingId(null);
    router.refresh();
  };

  const handleRestore = async (commentId: string) => {
    setBusyId(commentId);
    const res = await restoreCommentAction(commentId);
    setBusyId(null);

    if (!res.ok) {
      toast.error(res.error ?? "Failed to restore comment");
      return;
    }

    toast.success("Comment restored");
    router.refresh();
  };

  const handleDelete = async (commentId: string) => {
    setBusyId(commentId);
    const res = await deleteCommentAction(commentId);
    setBusyId(null);

    if (!res.ok) {
      toast.error(res.error ?? "Failed to delete comment");
      return;
    }

    toast.success("Comment deleted", {
      action: {
        label: "Undo",
        onClick: () => {
          void handleRestore(commentId);
        },
      },
    });
    router.refresh();
  };

  return (
    <div className="space-y-3">
      {comments.map((comment) => {
        const isBackend = UUID_PATTERN.test(comment.id);
        const isEditing = editingId === comment.id;
        const isBusy = busyId === comment.id;

        return (
          <article
            key={comment.id}
            className={`feed-card p-4 ${comment.isDeleted ? "opacity-60" : ""}`}
          >
            <div className="flex items-start gap-3">
              <Link
                href={`/profile/${comment.authorHandle}`}
                className={`flex size-9 shrink-0 items-center justify-center rounded-full text-xs font-semibold ${comment.authorTone}`}
              >
                {comment.authorInitials}
              </Link>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                    <Link
                      href={`/profile/${comment.authorHandle}`}
                      className="text-foreground text-sm font-semibold hover:underline"
                    >
                      {comment.authorName}
                    </Link>
                    <span className="text-muted-foreground text-xs">
                      @{comment.authorHandle}
                    </span>
                    <span className="text-muted-foreground text-xs">·</span>
                    <time
                      dateTime={comment.createdAt}
                      className="text-muted-foreground text-xs"
                    >
                      {formatPostTimestamp(comment.createdAt)}
                    </time>
                    {comment.isDeleted && (
                      <span className="bg-destructive/10 text-destructive rounded-full px-2 py-0.5 text-[10px] font-medium">
                        Deleted
                      </span>
                    )}
                  </div>

                  {isBackend && !isEditing && (
                    <div className="flex items-center gap-1">
                      {comment.isDeleted ? (
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          className="h-7 px-2 text-xs"
                          disabled={isBusy}
                          onClick={() => void handleRestore(comment.id)}
                        >
                          <RotateCcw className="mr-1 size-3" />
                          Restore
                        </Button>
                      ) : (
                        <>
                          <Button
                            type="button"
                            size="icon-sm"
                            variant="ghost"
                            aria-label="Edit comment"
                            disabled={isBusy}
                            onClick={() => {
                              setEditingId(comment.id);
                              setEditBody(comment.body);
                            }}
                          >
                            <Pencil className="size-3.5" />
                          </Button>
                          <Button
                            type="button"
                            size="icon-sm"
                            variant="ghost"
                            aria-label="Delete comment"
                            disabled={isBusy}
                            onClick={() => void handleDelete(comment.id)}
                          >
                            <Trash2 className="text-destructive size-3.5" />
                          </Button>
                        </>
                      )}
                    </div>
                  )}
                </div>

                {isEditing ? (
                  <div className="mt-2 space-y-2">
                    <Textarea
                      rows={3}
                      value={editBody}
                      onChange={(e) => setEditBody(e.target.value)}
                      className="bg-background/70 rounded-xl text-sm"
                    />
                    <div className="flex items-center gap-2">
                      <Button
                        type="button"
                        size="sm"
                        disabled={isBusy}
                        className="h-8 rounded-full bg-[#0071E3] px-4 text-xs text-white hover:bg-[#0062c4]"
                        onClick={() => void handleSave(comment.id)}
                      >
                        Save
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        className="h-8 rounded-full px-4 text-xs"
                        onClick={() => setEditingId(null)}
                      >
                        Cancel
                      </Button>
                    </div>
                  </div>
                ) : (
                  <p className="text-foreground/90 mt-1.5 text-sm leading-relaxed">
                    {comment.body}
                  </p>
                )}
              </div>
            </div>
          </article>
        );
      })}
    </div>
  );
}
