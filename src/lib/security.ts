/**
 * Fachada de utilidades de seguridad centralizadas de KINETIC.
 * Cada responsabilidad vive en su propio módulo bajo `src/lib/security/`
 * (SRP); este archivo conserva la API pública estable para importadores y tests.
 */

export { sanitizeRedirectPath } from "@/lib/security/redirect";
export { getTrustedAppOrigin } from "@/lib/security/origin";
export { isAllowedPushEndpoint, isAllowedMercadoPagoUrl } from "@/lib/security/url-allowlist";
export { getClientIpFromHeaders, checkRateLimit, type RateLimitResult } from "@/lib/security/rate-limit";
export { buildContentSecurityPolicy } from "@/lib/security/csp";
export { auditActionLabel, auditEntityLabel } from "@/lib/security/audit-labels";
