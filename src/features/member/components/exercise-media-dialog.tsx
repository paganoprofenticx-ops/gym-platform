"use client";

import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { MediaPreview } from "@/features/exercises/components/media-preview";
import type { MediaType } from "@/types/database";

export function ExerciseMediaDialog({
  title,
  mediaPath,
  mediaType,
  onOpenChange,
}: {
  title: string;
  mediaPath: string | null;
  mediaType: MediaType | null;
  onOpenChange: (open: boolean) => void;
}) {
  return (
    <Dialog open={Boolean(mediaPath && mediaType)} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
        </DialogHeader>
        {mediaPath && mediaType ? (
          <MediaPreview mediaPath={mediaPath} mediaType={mediaType} />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
