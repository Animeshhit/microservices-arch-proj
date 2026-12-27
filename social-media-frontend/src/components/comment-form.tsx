"use client";

import { Loader2 } from "lucide-react";
import * as React from "react";
import { useRouter } from "next/navigation";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { createCommentAction } from "@/app/actions";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { createCommentSchema, type CreateCommentValues } from "@/lib/validation";

export function CommentForm({ postId }: { postId: string }) {
  const router = useRouter();
  const [submitting, setSubmitting] = React.useState(false);

  const form = useForm<CreateCommentValues>({
    resolver: zodResolver(createCommentSchema),
    defaultValues: { postId, body: "" },
  });

  const handleSubmit = form.handleSubmit(async (values) => {
    setSubmitting(true);
    const result = await createCommentAction(values);
    setSubmitting(false);

    if (!result.ok) {
      toast.error(result.error ?? "Unable to post reply");
      return;
    }

    toast.success("Reply posted");
    form.reset({ postId, body: "" });
    router.refresh();
  });

  return (
    <form onSubmit={handleSubmit} className="feed-card space-y-3 p-4">
      <label htmlFor="reply-body" className="text-foreground text-sm font-medium">
        Add to the conversation
      </label>
      <Textarea
        id="reply-body"
        rows={3}
        placeholder="Write a thoughtful reply..."
        className="bg-background/60 rounded-2xl text-[15px]"
        {...form.register("body")}
      />
      <div className="flex items-center justify-between gap-2">
        <span className="text-destructive text-xs">
          {form.formState.errors.body?.message ?? ""}
        </span>
        <Button
          type="submit"
          disabled={submitting}
          className="h-11 rounded-full bg-[#0071E3] px-5 text-sm text-white hover:bg-[#0062c4] sm:h-9"
        >
          {submitting && <Loader2 className="size-4 animate-spin" />}
          Reply
        </Button>
      </div>
    </form>
  );
}
