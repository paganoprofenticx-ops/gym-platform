import type { MemberRole } from "@/types/database";

const RESERVED_SUBDOMAINS = new Set([
  "admin",
  "api",
  "app",
  "auth",
  "cdn",
  "dashboard",
  "ftp",
  "help",
  "login",
  "mail",
  "panel",
  "smtp",
  "static",
  "status",
  "superadmin",
  "www",
]);

export type HostContext =
  | { kind: "tenant"; slug: string }
  | { kind: "platform"; subdomain: string | null }
  | { kind: "outside" };

function normalizedHostname(hostname: string): string {
  return hostname
    .trim()
    .toLowerCase()
    .replace(/\.$/, "")
    .replace(/:\d+$/, "");
}

function baseDomain(): string {
  return (process.env.TENANT_BASE_DOMAIN?.trim() || "kinectic.com.ar")
    .toLowerCase()
    .replace(/^https?:\/\//, "")
    .replace(/:\d+$/, "")
    .replace(/\/+$/, "")
    .replace(/^\.+|\.+$/g, "");
}

export function getTenantBaseDomain(): string {
  return baseDomain();
}

export function isValidTenantSlug(slug: string): boolean {
  return (
    /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) &&
    !RESERVED_SUBDOMAINS.has(slug)
  );
}

export function getHostContext(hostname: string): HostContext {
  const host = normalizedHostname(hostname);
  if (!host) return { kind: "outside" };

  if (host === "localhost" || host === "127.0.0.1") {
    return { kind: "platform", subdomain: null };
  }
  if (host.endsWith(".localhost")) {
    const subdomain = host.slice(0, -".localhost".length);
    if (subdomain === "localhost" || !subdomain) return { kind: "platform", subdomain: null };
    if (RESERVED_SUBDOMAINS.has(subdomain)) return { kind: "platform", subdomain };
    return { kind: "tenant", slug: subdomain };
  }

  const domain = baseDomain();
  if (host === domain) return { kind: "platform", subdomain: null };
  if (!host.endsWith(`.${domain}`)) return { kind: "outside" };

  const subdomain = host.slice(0, -(domain.length + 1));
  if (!subdomain || subdomain.includes(".")) return { kind: "tenant", slug: subdomain };
  if (RESERVED_SUBDOMAINS.has(subdomain)) return { kind: "platform", subdomain };
  return { kind: "tenant", slug: subdomain };
}

export function isPlatformAdminHost(hostname: string): boolean {
  const context = getHostContext(hostname);
  return context.kind === "platform" && context.subdomain === "admin";
}

export function isHostAccessAllowed(
  hostname: string,
  role: MemberRole | string | null,
  gym: { slug: string; is_active: boolean } | null,
): boolean {
  const context = getHostContext(hostname);
  if (context.kind === "platform" && context.subdomain === "admin") {
    return role === "super_admin";
  }
  if (context.kind === "tenant") {
    return (
      isValidTenantSlug(context.slug) &&
      gym?.is_active === true &&
      gym.slug === context.slug
    );
  }
  return true;
}

export function getTenantOrigin(slug: string, requestHost?: string | null): string | null {
  if (!isValidTenantSlug(slug)) return null;

  const requestHostname = requestHost ? normalizedHostname(requestHost) : "";
  if (
    process.env.NODE_ENV === "development" &&
    (requestHostname === "localhost" || requestHostname.endsWith(".localhost"))
  ) {
    const port = requestHost?.match(/:\d+$/)?.[0] ?? "";
    return `http://${slug}.localhost${port}`;
  }

  const requestContext = requestHost ? getHostContext(requestHost) : { kind: "outside" as const };
  if (requestContext.kind === "tenant" && requestContext.slug === slug) {
    return `https://${slug}.${baseDomain()}`;
  }
  if (!process.env.TENANT_BASE_DOMAIN?.trim()) return null;

  const domain = baseDomain();
  return domain ? `https://${slug}.${domain}` : null;
}
