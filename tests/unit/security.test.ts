import { describe, expect, it } from "vitest";
import {
  auditActionLabel,
  auditEntityLabel,
  buildContentSecurityPolicy,
  checkRateLimit,
  isAllowedMercadoPagoUrl,
  isAllowedPushEndpoint,
  sanitizeRedirectPath,
} from "@/lib/security";

describe("security utilities", () => {
  it("sanitizes internal redirect paths against open redirects", () => {
    expect(sanitizeRedirectPath("/mi")).toBe("/mi");
    expect(sanitizeRedirectPath("/panel?tab=resumen#top")).toBe("/panel?tab=resumen#top");
    expect(sanitizeRedirectPath("https://evil.example/phish")).toBe("/");
    expect(sanitizeRedirectPath("//evil.example")).toBe("/");
    expect(sanitizeRedirectPath("/\\evil.example")).toBe("/");
    expect(sanitizeRedirectPath("/panel\r\nSet-Cookie: a=b")).toBe("/");
    expect(sanitizeRedirectPath(null, "/login")).toBe("/login");
  });

  it("blocks SSRF and untrusted hosts for Web Push endpoints", () => {
    expect(isAllowedPushEndpoint("https://fcm.googleapis.com/fcm/send/abc123")).toBe(true);
    expect(isAllowedPushEndpoint("https://updates.push.services.mozilla.com/wpush/v2/abc")).toBe(true);
    expect(isAllowedPushEndpoint("https://web.push.apple.com/token")).toBe(true);
    expect(isAllowedPushEndpoint("https://wns2-bl2p.notify.windows.com/w/?token=1")).toBe(true);

    expect(isAllowedPushEndpoint("http://fcm.googleapis.com/fcm/send/abc123")).toBe(false);
    expect(isAllowedPushEndpoint("https://localhost/push")).toBe(false);
    expect(isAllowedPushEndpoint("https://127.0.0.1/push")).toBe(false);
    expect(isAllowedPushEndpoint("https://169.254.169.254/latest/meta-data")).toBe(false);
    expect(isAllowedPushEndpoint("https://10.0.0.1/internal")).toBe(false);
    expect(isAllowedPushEndpoint("https://evil.example/fcm.googleapis.com")).toBe(false);
  });

  it("validates official Mercado Pago checkout URLs", () => {
    expect(
      isAllowedMercadoPagoUrl("https://www.mercadopago.com.ar/checkout/v1/redirect?pref_id=123"),
    ).toBe(true);
    expect(isAllowedMercadoPagoUrl("https://mercadopago.com/checkout")).toBe(true);
    expect(isAllowedMercadoPagoUrl("http://www.mercadopago.com.ar/checkout")).toBe(false);
    expect(isAllowedMercadoPagoUrl("https://mercadopago.com.ar.evil.example/checkout")).toBe(false);
  });

  it("enforces sliding-window rate limits", () => {
    const key = `test-bucket-${Date.now()}`;
    const base = 1_000_000;
    expect(checkRateLimit({ key, limit: 2, windowMs: 10_000, nowMs: base }).allowed).toBe(true);
    expect(checkRateLimit({ key, limit: 2, windowMs: 10_000, nowMs: base + 100 }).allowed).toBe(true);

    const blocked = checkRateLimit({ key, limit: 2, windowMs: 10_000, nowMs: base + 200 });
    expect(blocked.allowed).toBe(false);
    expect(blocked.retryAfterSeconds).toBeGreaterThanOrEqual(1);

    // Una vez vencida la ventana vuelve a permitir
    expect(checkRateLimit({ key, limit: 2, windowMs: 10_000, nowMs: base + 11_000 }).allowed).toBe(true);
  });

  it("builds strict CSP with nonce and without unsafe-eval in production", () => {
    const prodCsp = buildContentSecurityPolicy({
      nonce: "abc123==",
      isDev: false,
      supabaseOrigin: "https://myproj.supabase.co",
    });
    expect(prodCsp).toContain("'nonce-abc123=='");
    expect(prodCsp).toContain("object-src 'none'");
    expect(prodCsp).toContain("frame-ancestors 'none'");
    expect(prodCsp).toContain("upgrade-insecure-requests");
    expect(prodCsp).not.toContain("'unsafe-eval'");

    const devCsp = buildContentSecurityPolicy({ nonce: "dev==", isDev: true });
    expect(devCsp).toContain("'unsafe-eval'");
  });

  it("maps audit actions and entities to readable Spanish labels", () => {
    expect(auditActionLabel("confirm_payment")).toBe("Pago confirmado");
    expect(auditActionLabel("sync")).toBe("Entreno sincronizado");
    expect(auditEntityLabel("students")).toBe("Alumnos");
    expect(auditEntityLabel("workout_sessions")).toBe("Sesiones");
  });
});

