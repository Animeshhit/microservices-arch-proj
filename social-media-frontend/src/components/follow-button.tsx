"use client";

import * as React from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";

export function FollowButton({ name }: { name: string }) {
  const [following, setFollowing] = React.useState(false);

  return (
    <Button
      type="button"
      variant={following ? "outline" : "default"}
      onClick={() => {
        const next = !following;
        setFollowing(next);
        toast.success(next ? `Following ${name}` : `Unfollowed ${name}`);
      }}
      className={
        following
          ? "h-11 rounded-full px-5 text-sm sm:h-9"
          : "h-11 rounded-full bg-[#0071E3] px-5 text-sm text-white hover:bg-[#0062c4] sm:h-9"
      }
    >
      {following ? "Following" : "Follow"}
    </Button>
  );
}
