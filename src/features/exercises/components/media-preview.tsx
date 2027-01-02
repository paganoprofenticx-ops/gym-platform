"use client";

import { useEffect, useState } from "react";
import { Loader2, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { getExerciseMediaUrlAction } from "@/features/exercises/actions";
import type { MediaType } from "@/types/database";

export function MediaPreview({
  mediaPath,
  mediaType,
  onRemove,
}: {
  mediaPath: string;
  mediaType: MediaType;
  onRemove?: () => void;
}) {
  const [resolved, setResolved] = useState<{ path: string; url: string } | null>(null);
  const isPublicImage = mediaPath.startsWith("/imagenes/");
  const url = isPublicImage ? mediaPath : resolved?.path === mediaPath ? resolved.url : null;

  useEffect(() => {
    if (isPublicImage) return;
    let active = true;
    getExerciseMediaUrlAction(mediaPath)
      .then((result) => {
        if (!active) return;
        if (result.ok) setResolved({ path: mediaPath, url: result.data.url });
        else toast.error(result.error.message);
      })
      .catch(() => {
        if (active) toast.error("No se pudo cargar el archivo");
      });
    return () => {
      active = false;
    };
  }, [mediaPath, isPublicImage]);

  return (
    <div className="space-y-2 rounded-xl border border-border bg-accent/30 p-3">
      {url ? (
        mediaType === "video" ? (
          <video
            src={url}
            controls
            playsInline
            className="max-h-64 w-full rounded-lg bg-black object-contain"
          />
        ) : (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={url}
            alt="Demostración del ejercicio"
            className="max-h-64 w-full rounded-lg object-contain"
          />
        )
      ) : (
        <p className="flex items-center gap-2 text-xs text-muted-foreground">
          <Loader2 className="size-4 animate-spin" />
          Cargando demostración…
        </p>
      )}
      {onRemove ? (
        <Button type="button" size="sm" variant="outline" onClick={onRemove}>
          <Trash2 />
          Quitar archivo
        </Button>
      ) : null}
    </div>
  );
}
