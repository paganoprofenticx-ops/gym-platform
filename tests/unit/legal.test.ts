import { describe, expect, it } from "vitest";
import {
  CONSENT_REQUIRED_SLUGS,
  LEGAL_DOCUMENTS,
  LEGAL_VERSION,
  getLegalDocument,
} from "@/lib/legal/content";
import { acceptLegalDocumentsSchema, dataSubjectRequestSchema } from "@/lib/validation/legal";
import { EXTERNAL_SERVICES, THIRD_PARTY_PACKAGES } from "@/lib/legal/notices.generated";

describe("documentación legal versionada", () => {
  it("publica todos los documentos con versión y vigencia coherentes", () => {
    expect(LEGAL_VERSION).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(LEGAL_DOCUMENTS.map((doc) => doc.slug)).toEqual([
      "terminos",
      "privacidad",
      "cookies",
      "aviso-legal",
      "licencias",
    ]);
    for (const doc of LEGAL_DOCUMENTS) {
      expect(doc.version).toBe(LEGAL_VERSION);
      expect(doc.effectiveDate).toBe(LEGAL_VERSION);
      expect(doc.sections.length).toBeGreaterThan(0);
      expect(getLegalDocument(doc.slug)).toBe(doc);
    }
    expect(getLegalDocument("inexistente")).toBeUndefined();
  });

  it("exige aceptación expresa solo de términos y privacidad", () => {
    expect(CONSENT_REQUIRED_SLUGS).toEqual(["terminos", "privacidad"]);
  });

  it("declara retracto, plazo AAIP y datos sensibles", () => {
    const terminos = getLegalDocument("terminos")?.sections.map((s) => s.bullets?.join(" ") ?? "").join(" ") ?? "";
    const privacidad = getLegalDocument("privacidad")?.sections.map((s) => s.paragraphs?.join(" ") ?? "").join(" ") ?? "";
    expect(terminos).toContain("diez (10) días hábiles");
    expect(privacidad).toContain("datos personales sensibles");
    expect(privacidad).toContain("diez (10) días hábiles");
  });
});

describe("validación de consentimientos y solicitudes de derechos", () => {
  it("acepta documentos requeridos y rechaza slugs no registrados o duplicados", () => {
    expect(acceptLegalDocumentsSchema.parse({ slugs: ["terminos", "privacidad"] }).slugs).toEqual([
      "terminos",
      "privacidad",
    ]);
    expect(acceptLegalDocumentsSchema.safeParse({ slugs: ["cookies"] }).success).toBe(false);
    expect(acceptLegalDocumentsSchema.safeParse({ slugs: ["terminos", "terminos"] }).success).toBe(false);
  });

  it("valida tipos ARCO y límite de detalle", () => {
    expect(
      dataSubjectRequestSchema.parse({ requestType: "portability", details: "  " }).details,
    ).toBe("");
    expect(dataSubjectRequestSchema.safeParse({ requestType: "delete" }).success).toBe(false);
    expect(
      dataSubjectRequestSchema.safeParse({ requestType: "access", details: "x".repeat(2001) }).success,
    ).toBe(false);
  });
});

describe("inventario de licencias generado", () => {
  it("incluye dependencias reales, servicios externos y licencias conocidas", () => {
    expect(THIRD_PARTY_PACKAGES.length).toBeGreaterThan(30);
    expect(THIRD_PARTY_PACKAGES.find((p) => p.name === "next")?.license).toBe("MIT");
    expect(THIRD_PARTY_PACKAGES.find((p) => p.name === "web-push")?.license).toBe("MPL-2.0");
    expect(EXTERNAL_SERVICES.some((s) => s.name.includes("Supabase"))).toBe(true);
    expect(EXTERNAL_SERVICES.some((s) => s.name.includes("Mercado Pago"))).toBe(true);
  });
});
