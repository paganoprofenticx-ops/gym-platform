import type { MetadataRoute } from "next";
import { getAppUrl } from "@/lib/env";
import { LEGAL_DOCUMENTS } from "@/lib/legal/content";

export default function sitemap(): MetadataRoute.Sitemap {
  const base = (getAppUrl() || "http://localhost:3000").replace(/\/+$/, "");
  const lastModified = new Date(LEGAL_DOCUMENTS[0]!.effectiveDate);
  return [
    { url: `${base}/legal`, lastModified, changeFrequency: "monthly", priority: 0.8 },
    ...LEGAL_DOCUMENTS.map((doc) => ({
      url: `${base}/legal/${doc.slug}`,
      lastModified: new Date(doc.effectiveDate),
      changeFrequency: "monthly" as const,
      priority: 0.7,
    })),
  ];
}
