import { createClient } from "@/lib/supabase/server";
import { CONSENT_REQUIRED_SLUGS, LEGAL_VERSION, type LegalDocument } from "@/lib/legal/content";
import { getLegalDocument } from "@/lib/legal/content";

/**
 * Devuelve los documentos legales vigentes que el usuario aún no aceptó.
 * Si la migración 0025 todavía no se aplicó, no bloquea el acceso (fail-open
 * controlado, documentado en el plan de despliegue) pero el auditor de
 * cumplimiento lo reporta como no conforme.
 */
export async function getMissingLegalDocuments(
  userId: string,
  gymId: string,
): Promise<LegalDocument[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("legal_consents")
    .select("document_slug, document_version")
    .eq("user_id", userId)
    .eq("gym_id", gymId);

  if (error) {
    // Un fallo de consulta no debe bloquear el acceso a la plataforma; el
    // auditor de cumplimiento reporta la migración faltante como no conformidad.
    console.error("[legal/consent]", error.code ?? "unknown", error.message);
    return [];
  }

  const accepted = new Set(
    (data ?? [])
      .filter((row) => row.document_version === LEGAL_VERSION)
      .map((row) => row.document_slug),
  );

  return CONSENT_REQUIRED_SLUGS.filter((slug) => !accepted.has(slug))
    .map((slug) => getLegalDocument(slug))
    .filter((doc): doc is LegalDocument => Boolean(doc));
}
