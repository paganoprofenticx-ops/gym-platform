import { notFound } from "next/navigation";
import { LegalDocumentView } from "@/components/legal/legal-document-view";
import { LEGAL_DOCUMENTS, getLegalDocument } from "@/lib/legal/content";
import { EXTERNAL_SERVICES, THIRD_PARTY_PACKAGES } from "@/lib/legal/notices.generated";

export function generateStaticParams() {
  return LEGAL_DOCUMENTS.map((doc) => ({ slug: doc.slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const doc = getLegalDocument(slug);
  if (!doc) return { title: "Documento no encontrado" };
  return { title: doc.title, description: doc.description };
}

function LicenseTables() {
  return (
    <div className="space-y-10">
      <section className="space-y-3">
        <h2 className="font-display text-lg font-semibold">Servicios externos y recursos</h2>
        <div className="overflow-x-auto rounded-xl border border-white/[0.08]">
          <table className="w-full min-w-[560px] text-left text-xs">
            <thead className="bg-white/[0.04] font-mono uppercase tracking-wider text-muted-foreground">
              <tr>
                <th className="px-3 py-2.5 font-medium">Servicio</th>
                <th className="px-3 py-2.5 font-medium">Función</th>
                <th className="px-3 py-2.5 font-medium">Marco / licencia</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.06]">
              {EXTERNAL_SERVICES.map((service) => (
                <tr key={service.name}>
                  <td className="px-3 py-2.5 font-medium text-foreground">{service.name}</td>
                  <td className="px-3 py-2.5 text-muted-foreground">{service.role}</td>
                  <td className="px-3 py-2.5">
                    <a
                      href={service.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-primary underline underline-offset-2"
                    >
                      {service.license}
                    </a>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="space-y-3">
        <h2 className="font-display text-lg font-semibold">
          Dependencias npm ({THIRD_PARTY_PACKAGES.length})
        </h2>
        <div className="overflow-x-auto rounded-xl border border-white/[0.08]">
          <table className="w-full min-w-[560px] text-left text-xs">
            <thead className="bg-white/[0.04] font-mono uppercase tracking-wider text-muted-foreground">
              <tr>
                <th className="px-3 py-2.5 font-medium">Paquete</th>
                <th className="px-3 py-2.5 font-medium">Versión</th>
                <th className="px-3 py-2.5 font-medium">Licencia</th>
                <th className="px-3 py-2.5 font-medium">Uso</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.06]">
              {THIRD_PARTY_PACKAGES.map((pkg) => (
                <tr key={pkg.name}>
                  <td className="px-3 py-2.5 font-mono text-foreground">{pkg.name}</td>
                  <td className="px-3 py-2.5 font-mono text-muted-foreground">{pkg.version}</td>
                  <td className="px-3 py-2.5">
                    {pkg.licenseUrl ? (
                      <a
                        href={pkg.licenseUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-primary underline underline-offset-2"
                      >
                        {pkg.license}
                      </a>
                    ) : (
                      pkg.license
                    )}
                  </td>
                  <td className="px-3 py-2.5 text-muted-foreground">
                    {pkg.dev ? "Desarrollo / pruebas" : "Producción"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

export default async function LegalDocumentPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const document = getLegalDocument(slug);
  if (!document) notFound();

  return (
    <LegalDocumentView document={document}>
      {slug === "licencias" ? <LicenseTables /> : null}
    </LegalDocumentView>
  );
}
