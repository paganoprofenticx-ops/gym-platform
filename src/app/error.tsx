"use client";

import { useEffect } from "react";
import Link from "next/link";
import { AlertTriangle, Home, RotateCcw } from "lucide-react";
import { Brand } from "@/components/shared/brand";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

export default function ErrorPage({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("[app-error]", error);
  }, [error]);

  return (
    <div className="relative flex min-h-dvh flex-col items-center justify-center overflow-hidden p-4">
      <div aria-hidden="true" className="kinetic-grid-bg pointer-events-none absolute inset-0 opacity-50" />
      <div className="relative w-full max-w-md space-y-6 animate-kinetic-rise">
        <div className="flex justify-center">
          <Brand />
        </div>
        <Card className="kinetic-surface overflow-hidden border-white/[0.1]">
          <div className="h-px w-full bg-gradient-to-r from-transparent via-destructive/60 to-transparent" />
          <CardHeader className="text-center">
            <div className="mx-auto mb-2 flex size-12 items-center justify-center rounded-2xl border border-destructive/30 bg-destructive/12 text-destructive">
              <AlertTriangle className="size-6" />
            </div>
            <CardTitle className="font-display text-xl">Algo salió mal</CardTitle>
            <CardDescription className="text-sm leading-relaxed">
              No pudimos completar esta carga o el servidor tardó demasiado en responder. Podés
              reintentar ahora o volver al inicio.
            </CardDescription>
            {error.digest ? (
              <p className="mt-2 font-mono text-[10px] uppercase tracking-wider text-muted-foreground/75">
                Ref: {error.digest}
              </p>
            ) : null}
          </CardHeader>
          <CardContent className="flex gap-2.5">
            <Button onClick={reset} className="flex-1">
              <RotateCcw className="size-4" />
              Reintentar
            </Button>
            <Button asChild variant="outline" className="flex-1">
              <Link href="/">
                <Home className="size-4" />
                Ir al inicio
              </Link>
            </Button>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
