import Link from "next/link";
import { LEGAL_DOCUMENTS, getLegalEntity } from "@/lib/legal/content";

type LegalFooterProps = {
  compact?: boolean;
};

/** Pie de página común con acceso público a todos los documentos legales. */
export function LegalFooter({ compact = false }: LegalFooterProps) {
  const entity = getLegalEntity();

  return (
    <footer
      className={
        compact
          ? "border-t border-white/[0.06] px-4 py-3 text-center text-[11px] text-muted-foreground/75"
          : "border-t border-white/[0.06] px-5 py-6 text-center text-xs text-muted-foreground/75"
      }
    >
      <nav aria-label="Documentos legales" className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1.5">
        {LEGAL_DOCUMENTS.map((doc) => (
          <Link
            key={doc.slug}
            href={`/legal/${doc.slug}`}
            className="transition-colors hover:text-foreground"
          >
            {doc.shortTitle}
          </Link>
        ))}
      </nav>
      {!compact ? (
        <div className="mt-2.5 space-y-1">
          {entity.contactEmail ? (
            <p>
              Privacidad y derechos:{" "}
              <a href={`mailto:${entity.contactEmail}`} className="underline underline-offset-2 hover:text-foreground">
                {entity.contactEmail}
              </a>
            </p>
          ) : (
            <p className="text-amber-400/90">
              Configurá NEXT_PUBLIC_LEGAL_CONTACT_EMAIL antes de publicar la plataforma.
            </p>
          )}
          <p>© {new Date().getFullYear()} KINETIC · Todos los derechos reservados</p>
        </div>
      ) : null}
    </footer>
  );
}
