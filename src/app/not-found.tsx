import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { Brand } from "@/components/shared/brand";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

export default function NotFound() {
  return (
    <div className="relative flex min-h-dvh flex-col items-center justify-center overflow-hidden p-4">
      <div aria-hidden="true" className="kinetic-grid-bg pointer-events-none absolute inset-0 opacity-50" />
      <div className="relative w-full max-w-md space-y-6 animate-kinetic-rise">
        <div className="flex justify-center">
          <Brand />
        </div>
        <Card className="kinetic-surface overflow-hidden border-white/[0.1]">
          <div className="h-px w-full bg-gradient-to-r from-transparent via-primary/60 to-transparent" />
          <CardHeader className="text-center">
            <p className="font-mono text-4xl font-bold tracking-tight text-primary">404</p>
            <CardTitle className="mt-1 font-display text-xl">Página no encontrada</CardTitle>
            <CardDescription className="leading-relaxed">
              La sección que buscás no existe, fue movida o no tenés acceso.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Button asChild className="w-full">
              <Link href="/">
                <ArrowLeft className="size-4" />
                Volver al inicio
              </Link>
            </Button>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
