import type { MetadataRoute } from "next";
import { getCurrentTenantBranding } from "@/lib/tenancy/server";

export default async function manifest(): Promise<MetadataRoute.Manifest> {
  const tenant = await getCurrentTenantBranding();
  return {
    name: tenant?.name ?? "KINETIC · Gestión de gimnasios",
    short_name: tenant?.name.slice(0, 12) ?? "KINETIC",
    description: "Entrená, seguí tu progreso y gestioná tu gimnasio desde cualquier lugar.",
    id: "/",
    start_url: "/mi",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: tenant?.branding.backgroundColor ?? "#0b0d0f",
    theme_color: tenant?.branding.primaryColor ?? "#0b0d0f",
    lang: "es-AR",
    categories: ["fitness", "health", "lifestyle"],
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      {
        src: "/icons/icon-maskable-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
  };
}
