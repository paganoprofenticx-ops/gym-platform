import Link from "next/link";
import { ArrowUpRight, FileText } from "lucide-react";
import { LEGAL_DOCUMENTS, LEGAL_VERSION, getLegalEntity } from "@/lib/legal/content";

export const metadata = { title: "Información legal" };

export default function LegalIndexPage() {
  const entity = getLegalEntity();
  return (
    <div className="space-y-10">
      <section className="space-y-3">
        <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-primary">
          Centro de documentación · v{LEGAL_VERSION}
        </p>
        <h1 className="font-display text-3xl font-bold tracking-tight sm:text-4xl">
          Términos, privacidad y transparencia
        </h1>
        <p className="max-w-2xl text-sm leading-relaxed text-muted-foreground">
          Publicamos de forma permanente y gratuita los documentos que regulan el uso de KINETIC,
          el tratamiento de datos personales y las licencias de los componentes que utilizamos.
          Todos los documentos están versionados para acreditar qué aceptó cada usuario.
        </p>
      </section>

      <section className="grid gap-3 sm:grid-cols-2">
        {LEGAL_DOCUMENTS.map((doc) => (
          <Link
            key={doc.slug}
            href={`/legal/${doc.slug}`}
            className="group rounded-2xl border border-white/[0.08] bg-white/[0.02] p-5 transition-colors hover:border-primary/35 hover:bg-white/[0.04]"
          >
            <div className="flex items-start justify-between gap-3">
              <FileText className="size-5 text-primary" />
              <ArrowUpRight className="size-4 text-muted-foreground transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
            </div>
            <h2 className="mt-3 font-display text-base font-semibold">{doc.title}</h2>
            <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">{doc.description}</p>
            <p className="mt-3 font-mono text-[10px] uppercase tracking-wider text-muted-foreground/70">
              v{doc.version} {doc.requiresConsent ? "· requiere aceptación" : "· informativo"}
            </p>
          </Link>
        ))}
      </section>

      <section className="rounded-2xl border border-primary/20 bg-primary/[0.05] p-5">
        <h2 className="font-display text-base font-semibold">Tus derechos sobre tus datos</h2>
        <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
          Podés pedir acceso, rectificación, supresión, oposición, limitación y portabilidad de tus
          datos personales, y revocar tu consentimiento, desde «Mi perfil → Mis datos y derechos» o
          escribiendo a{" "}
          {entity.contactEmail ? (
            <a href={`mailto:${entity.contactEmail}`} className="text-primary underline underline-offset-2">
              {entity.contactEmail}
            </a>
          ) : (
            <span className="text-amber-400">el contacto de privacidad a configurar</span>
          )}
          . Respondemos dentro de los 10 días hábiles previstos por la Ley 25.326.
        </p>
      </section>
    </div>
  );
}
