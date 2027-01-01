import type { ReactNode } from "react";
import Link from "next/link";
import { ArrowLeft, Scale } from "lucide-react";
import { Brand } from "@/components/shared/brand";
import { LegalFooter } from "@/components/legal/legal-footer";
import { LEGAL_DOCUMENTS, LEGAL_VERSION } from "@/lib/legal/content";

export const metadata = {
  title: { default: "Información legal", template: "%s · KINETIC" },
  description: "Términos y condiciones, privacidad, cookies, aviso legal y licencias de terceros de KINETIC.",
  robots: { index: true, follow: true },
};

export default function LegalLayout({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="kinetic-glass sticky top-0 z-20 border-b border-white/[0.06]">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-4 px-5 py-3.5">
          <Brand />
          <Link
            href="/login"
            className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.1] px-3 py-1.5 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground"
          >
            <ArrowLeft className="size-3.5" />
            Ingresar
          </Link>
        </div>
        <nav
          aria-label="Navegación legal"
          className="mx-auto flex max-w-5xl gap-1 overflow-x-auto px-5 pb-2.5"
        >
          <Link
            href="/legal"
            className="shrink-0 rounded-lg px-3 py-1.5 text-xs font-medium text-muted-foreground transition-colors hover:bg-white/[0.06] hover:text-foreground"
          >
            Resumen
          </Link>
          {LEGAL_DOCUMENTS.map((doc) => (
            <Link
              key={doc.slug}
              href={`/legal/${doc.slug}`}
              className="shrink-0 rounded-lg px-3 py-1.5 text-xs font-medium text-muted-foreground transition-colors hover:bg-white/[0.06] hover:text-foreground"
            >
              {doc.shortTitle}
            </Link>
          ))}
        </nav>
      </header>

      <main className="mx-auto w-full max-w-5xl flex-1 px-5 py-8 sm:py-12">{children}</main>

      <div className="mx-auto w-full max-w-5xl px-5 pb-4">
        <p className="flex items-center gap-2 font-mono text-[11px] text-muted-foreground/70">
          <Scale className="size-3.5 text-primary/80" />
          Documentación legal vigente · {LEGAL_VERSION}
        </p>
      </div>
      <LegalFooter />
    </div>
  );
}
