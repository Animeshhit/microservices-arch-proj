"use client";

import { PenSquare } from "lucide-react";
import * as React from "react";
import dynamic from "next/dynamic";
import { Button } from "@/components/ui/button";
import type { Topic } from "@/lib/types";

const LazyComposerDialog = dynamic(
  () => import("@/components/composer-dialog").then((mod) => mod.ComposerDialog),
  { ssr: false }
);

export function ComposerTrigger({
  topics,
  label = "New Note",
}: {
  topics: Topic[];
  label?: string;
}) {
  const [open, setOpen] = React.useState(false);
  const [everOpened, setEverOpened] = React.useState(false);

  const handleOpen = () => {
    setEverOpened(true);
    setOpen(true);
  };

  return (
    <>
      <Button
        type="button"
        onClick={handleOpen}
        className="h-11 rounded-full bg-[#0071E3] px-5 text-sm font-medium text-white shadow-[0_6px_18px_-8px_rgba(0,113,227,0.7)] hover:bg-[#0062c4] sm:h-10"
      >
        <PenSquare className="size-4" />
        {label}
      </Button>

      {everOpened && (
        <LazyComposerDialog open={open} onOpenChange={setOpen} topics={topics} />
      )}
    </>
  );
}
