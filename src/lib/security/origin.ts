import { getAppUrl } from "@/lib/env";
import { getHostContext, getTenantBaseDomain, getTenantOrigin, isValidTenantSlug } from "@/lib/tenancy/host";

/** Resuelve el origin confiable de la app sin confiar ciegamente en `Host`. */
export function getTrustedAppOrigin(fallbackOrigin: string, requestHost?: string | null): string {
  const hostContext = requestHost ? getHostContext(requestHost) : { kind: "outside" as const };
  if (hostContext.kind === "tenant") {
    const tenantOrigin =
      isValidTenantSlug(hostContext.slug) && getTenantOrigin(hostContext.slug, requestHost);
    if (tenantOrigin) return tenantOrigin;
    const configured = getAppUrl();
    if (configured) {
      try {
        return new URL(configured).origin;
      } catch {
        // Continue with the known platform domain if the configured URL is malformed.
      }
    }
    return `https://${getTenantBaseDomain()}`;
  }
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
