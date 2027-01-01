"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { Check, FileText, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { acceptLegalDocumentsAction } from "@/features/legal/actions";

type LegalConsentFormProps = {
  slugs: string[];
  version: string;
};

/** Aceptación expresa, registrada con versión y fecha en `legal_consents`. */
export function LegalConsentForm({ slugs, version }: LegalConsentFormProps) {
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  function onAccept() {
    setError(null);
    startTransition(async () => {
      const result = await acceptLegalDocumentsAction({ slugs });
      if (!result.ok) {
        setError(result.error.message);
        return;
      }
      toast.success("Documentos legales aceptados");
    });
  }

  return (
    <aside
      role="region"
      aria-label="Aceptación de documentos legales"
      className="rounded-xl border border-primary/25 bg-primary/[0.06] px-4 py-3 text-xs text-muted-foreground"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-start gap-2.5">
          <FileText className="mt-0.5 size-4 shrink-0 text-primary" />
          <p className="leading-relaxed">
            Antes de continuar, revisá y aceptá los{" "}
            <Link href="/legal/terminos" className="text-primary underline underline-offset-2">
              Términos y Condiciones
            </Link>{" "}
            y la{" "}
            <Link href="/legal/privacidad" className="text-primary underline underline-offset-2">
              Política de Privacidad
            </Link>{" "}
            (v{version}), incluido el tratamiento de datos sensibles de entrenamiento y salud.
          </p>
        </div>
        <Button type="button" size="sm" onClick={onAccept} disabled={isPending}>
          {isPending ? <Loader2 className="size-3.5 animate-spin" /> : <Check className="size-3.5" />}
          Acepto
        </Button>
      </div>
      {error ? (
        <p className="mt-2 text-destructive" role="alert">
          {error}
        </p>
      ) : null}
    </aside>
  );
}
