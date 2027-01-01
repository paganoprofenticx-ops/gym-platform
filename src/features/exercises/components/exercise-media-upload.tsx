"use client";

import { useState } from "react";
import { Loader2, Upload } from "lucide-react";
import { toast } from "sonner";
import { MediaPreview } from "@/features/exercises/components/media-preview";
import {
  createExerciseMediaUploadUrlAction,
} from "@/features/exercises/actions";
import {
  EXERCISE_MEDIA_MAX_BYTES,
  EXERCISE_MEDIA_MIME_TYPES,
  type ExerciseMediaMime,
} from "@/lib/validation/gym";
import type { MediaType } from "@/types/database";

export function ExerciseMediaUpload({
  mediaPath,
  mediaType,
  onMediaChange,
}: {
  mediaPath: string;
  mediaType: MediaType | "";
  onMediaChange: (value: { media_path: string; media_type: MediaType } | null) => void;
}) {
  const [uploading, setUploading] = useState(false);

  async function handleFile(file: File | undefined) {
    if (!file) return;
    const extension = EXERCISE_MEDIA_MIME_TYPES[file.type as ExerciseMediaMime];
    if (!extension) {
      toast.error("Formato no admitido. Usá JPG, PNG, WebP, MP4 o WebM.", {
        description: file.type ? `Tipo detectado: ${file.type}` : "El navegador no informó el tipo del archivo.",
      });
      return;
    }
    if (file.size > EXERCISE_MEDIA_MAX_BYTES) {
      toast.error("El archivo supera el límite de 20 MB.");
      return;
    }

    setUploading(true);
    try {
      // La URL firmada se genera en el servidor con la sesión y los permisos del rol;
      // @supabase/storage-js pesa ~116 KB y se carga solo al subir un archivo.
      const signed = await createExerciseMediaUploadUrlAction({
        mimeType: file.type,
        sizeBytes: file.size,
      });
      if (!signed.ok) {
        toast.error("No se pudo preparar la subida", { description: signed.error.message });
        return;
      }

      const { StorageClient } = await import("@supabase/storage-js");
      const storage = new StorageClient(process.env.NEXT_PUBLIC_SUPABASE_URL ?? "");
      const { error } = await storage
        .from("exercise-media")
        .uploadToSignedUrl(signed.data.path, signed.data.token, file, {
          contentType: file.type,
          upsert: false,
        });
      if (error) {
        toast.error("No se pudo subir el archivo", { description: error.message });
        return;
      }
      onMediaChange({
        media_path: signed.data.path,
        media_type: extension === "mp4" || extension === "webm" ? "video" : "image",
      });
      toast.success("Archivo subido. Guardá el ejercicio para vincularlo.");
    } catch (error) {
      toast.error("No se pudo subir el archivo", {
        description: error instanceof Error ? error.message : "Error de red o de permisos",
      });
    } finally {
      setUploading(false);
    }
  }

  return (
    <div className="space-y-2">
      <label className="block text-sm font-medium">
        Demostración (opcional: imagen o video, máx. 20 MB)
      </label>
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
