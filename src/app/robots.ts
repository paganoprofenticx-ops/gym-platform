import type { MetadataRoute } from "next";
import { getAppUrl } from "@/lib/env";

/** Solo se indexa el centro de documentación legal; las rutas privadas quedan excluidas. */
export default function robots(): MetadataRoute.Robots {
  const base = (getAppUrl() || "http://localhost:3000").replace(/\/+$/, "");
  return {
    rules: {
      userAgent: "*",
      allow: "/legal",
      disallow: ["/", "/api/", "/login", "/mi", "/panel", "/alumnos", "/membresias", "/auditoria"],
    },
    sitemap: `${base}/sitemap.xml`,
  };
}
