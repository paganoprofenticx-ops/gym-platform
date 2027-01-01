import { getAppUrl } from "@/lib/env";

/** Resuelve el origin confiable de la app sin confiar ciegamente en `Host`. */
export function getTrustedAppOrigin(fallbackOrigin: string): string {
  const configured = getAppUrl();
  if (configured) {
    try {
      return new URL(configured).origin;
    } catch {
      // Si la env está mal formada, caemos al fallback.
    }
  }
  return fallbackOrigin;
}
