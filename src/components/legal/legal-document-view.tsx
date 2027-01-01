import type { LegalDocument } from "@/lib/legal/content";

type LegalDocumentViewProps = {
  document: LegalDocument;
  children?: React.ReactNode;
};

/** Renderiza un documento legal versionado a partir de su estructura de secciones. */
export function LegalDocumentView({ document, children }: LegalDocumentViewProps) {
  return (
    <article className="space-y-8">
      <header className="space-y-2 border-b border-white/[0.08] pb-5">
        <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-primary">
          Documento controlado · v{document.version}
        </p>
        <h1 className="font-display text-2xl font-bold tracking-tight sm:text-3xl">
          {document.title}
        </h1>
        <p className="text-sm text-muted-foreground">{document.description}</p>
        <p className="font-mono text-[11px] text-muted-foreground/70">
          Vigencia: {document.effectiveDate}
        </p>
      </header>

      {document.sections.map((section) => (
        <section key={section.heading} className="space-y-3">
          <h2 className="font-display text-lg font-semibold text-foreground">{section.heading}</h2>
          {section.paragraphs?.map((paragraph, index) => (
            <p key={index} className="text-sm leading-relaxed text-muted-foreground">
              {paragraph}
            </p>
          ))}
          {section.bullets ? (
            <ul className="list-disc space-y-2 pl-5 text-sm leading-relaxed text-muted-foreground marker:text-primary">
              {section.bullets.map((bullet, index) => (
                <li key={index}>{bullet}</li>
              ))}
            </ul>
          ) : null}
          {section.table ? (
            <div className="overflow-x-auto rounded-xl border border-white/[0.08]">
              <table className="w-full min-w-[520px] text-left text-xs">
                <thead className="bg-white/[0.04] font-mono uppercase tracking-wider text-muted-foreground">
                  <tr>
                    {section.table.headers.map((header) => (
                      <th key={header} className="px-3 py-2.5 font-medium">
                        {header}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.06]">
                  {section.table.rows.map((row, rowIndex) => (
                    <tr key={rowIndex}>
                      {row.map((cell, cellIndex) => (
                        <td key={cellIndex} className="px-3 py-2.5 align-top text-muted-foreground">
                          {cell}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : null}
        </section>
      ))}

      {children}
    </article>
  );
}
