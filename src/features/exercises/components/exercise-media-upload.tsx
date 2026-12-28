"use client";

import { useState } from "react";
import { Loader2, Upload } from "lucide-react";
import { toast } from "sonner";
import { MediaPreview } from "@/features/exercises/components/media-preview";
import {
  EXERCISE_MEDIA_MAX_BYTES,
  EXERCISE_MEDIA_MIME_TYPES,
  type ExerciseMediaMime,
} from "@/lib/validation/gym";
import type { MediaType } from "@/types/database";

export function ExerciseMediaUpload({
  gymId,
  mediaPath,
  mediaType,
  onMediaChange,
}: {
  gymId: string;
  mediaPath: string;
  mediaType: MediaType | "";
  onMediaChange: (value: { media_path: string; media_type: MediaType } | null) => void;
}) {
  const [uploading, setUploading] = useState(false);

  async function handleFile(file: File | undefined) {
    if (!file) return;
    const extension = EXERCISE_MEDIA_MIME_TYPES[file.type as ExerciseMediaMime];
    if (!extension) {
      toast.error("Formato no admitido. Usá JPG, PNG, WebP, MP4 o WebM.");
      return;
    }
    if (file.size > EXERCISE_MEDIA_MAX_BYTES) {
      toast.error("El archivo supera el límite de 20 MB.");
      return;
    }

    const path = `${gymId}/exercises/${crypto.randomUUID()}.${extension}`;
    setUploading(true);
    try {
      // @supabase/ssr pesa ~275 KB en cliente: solo se carga al subir un archivo.
      const { createClient } = await import("@/lib/supabase/browser");
      const supabase = createClient();
      const { error } = await supabase.storage
        .from("exercise-media")
        .upload(path, file, { contentType: file.type, upsert: false });
      if (error) {
        toast.error("No se pudo subir el archivo", { description: error.message });
        return;
      }
      onMediaChange({
        media_path: path,
        media_type: extension === "mp4" || extension === "webm" ? "video" : "image",
      });
      toast.success("Archivo subido. Guardá el ejercicio para vincularlo.");
    } catch {
      toast.error("No se pudo subir el archivo");
    } finally {
      setUploading(false);
    }
  }

  return (
    <div className="space-y-2">
      <label className="block text-sm font-medium">Demostración (imagen o video, máx. 20 MB)</label>
      <div className="flex flex-wrap items-center gap-2">
        <label className="inline-flex cursor-pointer items-center gap-2 rounded-md border border-input bg-background px-3 py-2 text-sm font-medium hover:bg-accent">
          {uploading ? <Loader2 className="size-4 animate-spin" /> : <Upload className="size-4" />}
          {uploading ? "Subiendo…" : "Elegir archivo"}
          <input
            type="file"
            className="sr-only"
            accept="image/jpeg,image/png,image/webp,video/mp4,video/webm"
            disabled={uploading}
            onChange={(event) => {
              void handleFile(event.target.files?.[0]);
              event.target.value = "";
            }}
          />
        </label>
        <span className="text-xs text-muted-foreground">JPG, PNG, WebP, MP4 o WebM</span>
      </div>
      {mediaPath && mediaType ? (
        <MediaPreview
          mediaPath={mediaPath}
          mediaType={mediaType}
          onRemove={() => onMediaChange(null)}
        />
      ) : null}
    </div>
  );
}
