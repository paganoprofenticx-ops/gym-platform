import { afterEach, describe, expect, it, vi } from "vitest";
import { getGymBranding } from "@/lib/tenancy/branding";
import { getAuthSessionId } from "@/lib/tenancy/session";
import { getTrustedAppOrigin } from "@/lib/security/origin";
import {
  getHostContext,
  getTenantOrigin,
  isHostAccessAllowed,
  isValidTenantSlug,
} from "@/lib/tenancy/host";
import { gymSchema } from "@/lib/validation/gym";

afterEach(() => vi.unstubAllEnvs());

describe("resolución segura de subdominios de gimnasios", () => {
  it("resuelve MOVE y MF-BOX, reserva admin y no interpreta previews como tenants", () => {
    expect(getHostContext("move.kinectic.com.ar")).toEqual({ kind: "tenant", slug: "move" });
    expect(getHostContext("mfbox.kinectic.com.ar:443")).toEqual({ kind: "tenant", slug: "mfbox" });
    expect(getHostContext("admin.kinectic.com.ar")).toEqual({
      kind: "platform",
      subdomain: "admin",
    });
    expect(getHostContext("gym-platform.vercel.app")).toEqual({ kind: "outside" });
  });

  it("rechaza slugs reservados, malformados y traversal de hostname", () => {
    expect(isValidTenantSlug("move-24")).toBe(true);
    expect(isValidTenantSlug("admin")).toBe(false);
    expect(isValidTenantSlug("move_box")).toBe(false);
    expect(getHostContext("bad_name.kinectic.com.ar")).toEqual({
      kind: "tenant",
      slug: "bad_name",
    });
    expect(getHostContext("x.y.kinectic.com.ar")).toEqual({
      kind: "tenant",
      slug: "x.y",
    });
    expect(gymSchema.safeParse({ name: "Admin gym", slug: "admin" }).success).toBe(false);
  });

  it("limita cada host al gimnasio activo de su sesión y reserva admin a superadmin", () => {
    expect(isHostAccessAllowed("move.kinectic.com.ar", "admin", {
      slug: "move",
      is_active: true,
    })).toBe(true);
    expect(isHostAccessAllowed("mfbox.kinectic.com.ar", "admin", {
      slug: "move",
      is_active: true,
    })).toBe(false);
    expect(isHostAccessAllowed("move.kinectic.com.ar", "admin", {
      slug: "move",
      is_active: false,
    })).toBe(false);
    expect(isHostAccessAllowed("admin.kinectic.com.ar", "admin", null)).toBe(false);
    expect(isHostAccessAllowed("admin.kinectic.com.ar", "super_admin", null)).toBe(true);
  });

  it("soporta subdominios localhost y construye links según el entorno", () => {
    vi.stubEnv("NODE_ENV", "development");
    expect(getHostContext("move.localhost:3000")).toEqual({ kind: "tenant", slug: "move" });
    expect(getTenantOrigin("move", "localhost:3000")).toBe("http://move.localhost:3000");

    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("TENANT_BASE_DOMAIN", "kinectic.com.ar");
    expect(getTenantOrigin("mfbox")).toBe("https://mfbox.kinectic.com.ar");
  });

  it("usa un origin canónico en callbacks y no refleja hosts tenant inválidos", () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("TENANT_BASE_DOMAIN", "kinectic.com.ar");
    vi.stubEnv("NEXT_PUBLIC_APP_URL", "https://kinectic.com.ar");
    expect(getTrustedAppOrigin("https://spoof.invalid", "move.kinectic.com.ar")).toBe(
      "https://move.kinectic.com.ar",
    );
    expect(getTrustedAppOrigin("https://spoof.invalid", "bad_name.kinectic.com.ar")).toBe(
      "https://kinectic.com.ar",
    );
  });

  it("obtiene el ID de sesión firmado del JWT sin aceptar tokens malformados", () => {
    const claims = Buffer.from(JSON.stringify({ session_id: "4e13d869-ea58-48a5-b597-162455a1d645" }))
      .toString("base64url");
    expect(getAuthSessionId(`header.${claims}.signature`)).toBe("4e13d869-ea58-48a5-b597-162455a1d645");
    expect(getAuthSessionId("not-a-jwt")).toBeNull();
    expect(getAuthSessionId(`header.${Buffer.from("{}").toString("base64url")}.signature`)).toBeNull();
  });

  it("valida valores de marca y usa defaults ante datos incompletos", () => {
    expect(
      getGymBranding({
        branding: {
          primaryColor: "#0088cc",
          secondaryColor: "#222222",
          backgroundColor: "url(javascript:alert(1))",
          welcomeMessage: "  Bienvenido  ",
        },
      }),
    ).toEqual({
      primaryColor: "#0088cc",
      secondaryColor: "#222222",
      backgroundColor: "#07090b",
      welcomeMessage: "Bienvenido",
    });
  });
});
