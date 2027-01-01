"use server";

import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { getAuthContext } from "@/lib/auth/guards";
import { AppError, failure, success, type ActionResult } from "@/lib/errors";
import { logSystemAudit } from "@/lib/audit";
import { checkRateLimit } from "@/lib/security";
import { createClient } from "@/lib/supabase/server";
import { CONSENT_REQUIRED_SLUGS, LEGAL_VERSION } from "@/lib/legal/content";
import {
  acceptLegalDocumentsSchema,
  dataSubjectRequestSchema,
  type DataSubjectRequestInput,
} from "@/lib/validation/legal";
import { buildPersonalDataExport, type PersonalDataExport } from "@/features/legal/export";

/** Registra la aceptación expresa y versionada de los documentos legales vigentes. */
export async function acceptLegalDocumentsAction(input: {
  slugs: string[];
}): Promise<ActionResult<{ accepted: string[] }>> {
  try {
    const context = await getAuthContext();
    if (!context) throw new AppError("UNAUTHORIZED", "Iniciá sesión para continuar");

    const rate = checkRateLimit({
      key: `legal:consent:${context.userId}`,
      limit: 20,
      windowMs: 60_000,
    });
    if (!rate.allowed) throw new AppError("RATE_LIMITED", "Demasiados intentos. Esperá unos segundos");

    const parsed = acceptLegalDocumentsSchema.parse(input);
    const slugs = parsed.slugs.filter((slug) => CONSENT_REQUIRED_SLUGS.includes(slug));
    if (slugs.length === 0) throw new AppError("VALIDATION_ERROR", "No hay documentos para aceptar");

    const userAgent = (await headers()).get("user-agent")?.slice(0, 256) ?? null;
    const supabase = await createClient();
    const { error } = await supabase.from("legal_consents").upsert(
      slugs.map((slug) => ({
        gym_id: context.gymId,
        user_id: context.userId,
        document_slug: slug,
        document_version: LEGAL_VERSION,
        user_agent: userAgent,
      })),
      { onConflict: "gym_id,user_id,document_slug,document_version", ignoreDuplicates: true },
    );
    if (error) throw error;

    await logSystemAudit({
      gymId: context.gymId,
      actorUserId: context.userId,
      action: "insert",
      entityType: "legal_consents",
      details: { slugs, version: LEGAL_VERSION },
    });

    revalidatePath("/mi");
    revalidatePath("/panel");
    return success({ accepted: slugs });
  } catch (error) {
    return failure(error);
  }
}

/** Registra una solicitud de derechos ARCO / portabilidad / revocación para su resolución. */
export async function submitDataSubjectRequestAction(
  input: DataSubjectRequestInput,
): Promise<ActionResult<{ id: string }>> {
  try {
    const context = await getAuthContext();
    if (!context) throw new AppError("UNAUTHORIZED", "Iniciá sesión para continuar");

    const rate = checkRateLimit({
      key: `legal:request:${context.userId}`,
      limit: 10,
      windowMs: 60 * 60_000,
    });
    if (!rate.allowed) {
      throw new AppError("RATE_LIMITED", "Ya enviaste varias solicitudes. Esperá antes de reintentar");
    }

    const parsed = dataSubjectRequestSchema.parse(input);
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("data_subject_requests")
      .insert({
        gym_id: context.gymId,
        user_id: context.userId,
        request_type: parsed.requestType,
        details: parsed.details,
      })
      .select("id")
      .single();
    if (error) throw error;

    await logSystemAudit({
      gymId: context.gymId,
      actorUserId: context.userId,
      action: "insert",
      entityType: "data_subject_requests",
      entityId: data.id,
      details: { request_type: parsed.requestType },
    });

    revalidatePath("/perfil");
    revalidatePath("/mi/perfil");
    revalidatePath("/auditoria");
    return success({ id: data.id });
  } catch (error) {
    return failure(error);
  }
}

/** Entrega al titular un JSON con sus propios datos para ejercer portabilidad/acceso. */
export async function exportMyDataAction(): Promise<ActionResult<PersonalDataExport>> {
  try {
    const context = await getAuthContext();
    if (!context) throw new AppError("UNAUTHORIZED", "Iniciá sesión para continuar");

    const rate = checkRateLimit({
      key: `legal:export:${context.userId}`,
      limit: 5,
      windowMs: 60 * 60_000,
    });
    if (!rate.allowed) {
      throw new AppError("RATE_LIMITED", "Ya descargaste tus datos varias veces. Esperá antes de reintentar");
    }

    const supabase = await createClient();
    const data = await buildPersonalDataExport(context, supabase);

    await logSystemAudit({
      gymId: context.gymId,
      actorUserId: context.userId,
      action: "insert",
      entityType: "data_subject_requests",
      details: { operation: "self_service_export" },
    });

    return success(data);
  } catch (error) {
    return failure(error);
  }
}
