import { getAuthContext } from "@/lib/auth/guards";
import { LEGAL_VERSION } from "@/lib/legal/content";
import { getMissingLegalDocuments } from "@/features/legal/consent";
import { LegalConsentForm } from "@/features/legal/components/legal-consent-form";

/** Server Component: resuelve qué documentos faltan y delega la UI al formulario. */
export async function LegalConsentBanner() {
  const context = await getAuthContext();
  if (!context) return null;

  const missing = await getMissingLegalDocuments(context.userId, context.gymId);
  if (missing.length === 0) return null;

  return (
    <div className="px-4 pt-4 lg:px-8">
      <LegalConsentForm slugs={missing.map((doc) => doc.slug)} version={LEGAL_VERSION} />
    </div>
  );
}
