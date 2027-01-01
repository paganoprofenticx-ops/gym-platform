import { z } from "zod";
import { CONSENT_REQUIRED_SLUGS } from "@/lib/legal/content";

const consentSlugSchema = z.enum(
  CONSENT_REQUIRED_SLUGS as [string, ...string[]],
  { error: "Documento legal no reconocido" },
);

export const acceptLegalDocumentsSchema = z.object({
  slugs: z
    .array(consentSlugSchema)
    .min(1, "No hay documentos para aceptar")
    .max(CONSENT_REQUIRED_SLUGS.length)
    .refine((slugs) => new Set(slugs).size === slugs.length, "Documentos duplicados"),
});

export const DATA_REQUEST_TYPES = [
  "access",
  "rectification",
  "deletion",
  "portability",
  "objection",
  "consent_revocation",
] as const;

export const dataSubjectRequestSchema = z.object({
  requestType: z.enum(DATA_REQUEST_TYPES, { error: "Tipo de solicitud inválido" }),
  details: z.string().trim().max(2000, "El detalle es demasiado largo").default(""),
});

export type DataSubjectRequestInput = z.infer<typeof dataSubjectRequestSchema>;
