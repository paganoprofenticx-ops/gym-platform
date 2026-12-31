"use client";

import Image from "next/image";
import { useState } from "react";
import { Loader2, Upload, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { GYM_LOGO_MAX_BYTES, GYM_LOGO_MIME_TYPES, type GymLogoMime } from "@/lib/validation/gym";

export function GymLogoUpload({
  gymId,
  logoPath,
  logoUrl,
  onChange,
}: {
  gymId: string;
  logoPath: string | null;
  logoUrl: string | null;
  onChange: (value: { path: string | null; url: string | null }) => void;
}) {
  const [uploading, setUploading] = useState(false);

  async function handleFile(file: File | undefined) {
    if (!file) return;
    const extension = GYM_LOGO_MIME_TYPES[file.type as GymLogoMime];
    if (!extension) {
      toast.error("Formato no admitido. Usá JPG, PNG o WebP.");
      return;
    }
    if (file.size > GYM_LOGO_MAX_BYTES) {
      toast.error("El logo supera el límite de 2 MB.");
      return;
    }

    const path = `${gymId}/logo-${crypto.randomUUID()}.${extension}`;
    setUploading(true);
    try {
      const { createClient } = await import("@/lib/supabase/browser");
      const supabase = createClient();
      const { error } = await supabase.storage
        .from("gym-logos")
        .upload(path, file, { contentType: file.type, upsert: false });
      if (error) {
        toast.error("No se pudo subir el logo", { description: error.message });
        return;
      }

      const { data } = supabase.storage.from("gym-logos").getPublicUrl(path);
      onChange({ path, url: data.publicUrl });
      toast.success("Logo cargado. Guardá los cambios para aplicarlo.");
    } catch (error) {
      toast.error("No se pudo subir el logo", {
        description: error instanceof Error ? error.message : "Error desconocido",
      });
    } finally {
      setUploading(false);
    }
  }

  return (
    <div className="space-y-2">
      <label className="block text-sm font-medium">Logo del gimnasio (JPG, PNG o WebP; máx. 2 MB)</label>
      <div className="flex flex-wrap items-center gap-2">
        <label className="inline-flex cursor-pointer items-center gap-2 rounded-md border border-input bg-background px-3 py-2 text-sm font-medium hover:bg-accent">
          {uploading ? <Loader2 className="size-4 animate-spin" /> : <Upload className="size-4" />}
          {uploading ? "Subiendo..." : "Elegir logo"}
          <input
            type="file"
            className="sr-only"
            accept="image/jpeg,image/png,image/webp"
            disabled={uploading}
            onChange={(event) => {
              void handleFile(event.target.files?.[0]);
              event.target.value = "";
            }}
          />
        </label>
        {logoPath ? (
          <Button
            type="button"
            size="sm"
            variant="ghost"
            disabled={uploading}
            onClick={() => onChange({ path: null, url: null })}
          >
            <X className="size-4" />
            Quitar logo
          </Button>
        ) : null}
      </div>
      {logoUrl ? (
        <Image
          src={logoUrl}
          alt="Vista previa del logo del gimnasio"
          width={72}
          height={72}
          unoptimized
          className="size-[72px] rounded-xl border border-border bg-background object-contain p-1"
        />
      ) : (
        <p className="text-xs text-muted-foreground">Se mostrará el logo de KINETIC hasta cargar uno.</p>
      )}
    </div>
  );
}
