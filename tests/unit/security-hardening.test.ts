import { describe, expect, it } from "vitest";
import {
  checkRateLimit,
  getClientIpFromHeaders,
  isAllowedMercadoPagoUrl,
  isAllowedPushEndpoint,
  sanitizeRedirectPath,
} from "@/lib/security";
import { toAppError } from "@/lib/errors";

describe("extracción segura de IP", () => {
  it("prioriza x-real-ip válida", () => {
    const headers = new Headers({ "x-real-ip": "203.0.113.10", "x-forwarded-for": "1.1.1.1" });
    expect(getClientIpFromHeaders(headers)).toBe("203.0.113.10");
  });

  it("descarta prefijos manipulados y toma la IP añadida por el proxy", () => {
    const headers = new Headers({ "x-forwarded-for": "9.9.9.9, 203.0.113.42" });
    expect(getClientIpFromHeaders(headers)).toBe("203.0.113.42");
  });

  it("ignora valores inválidos y devuelve unknown", () => {
    expect(getClientIpFromHeaders(new Headers({ "x-forwarded-for": "not-an-ip" }))).toBe("unknown");
    expect(getClientIpFromHeaders(new Headers())).toBe("unknown");
  });
});

describe("allowlists de URLs externas", () => {
  it("bloquea endpoints push privados o de dominios no autorizados", () => {
    expect(isAllowedPushEndpoint("https://fcm.googleapis.com/fcm/send/abc")).toBe(true);
    expect(isAllowedPushEndpoint("http://fcm.googleapis.com/fcm/send/abc")).toBe(false);
    expect(isAllowedPushEndpoint("https://127.0.0.1/push")).toBe(false);
    expect(isAllowedPushEndpoint("https://evil.example.com/fcm.googleapis.com")).toBe(false);
  });

  it("solo permite Checkout de dominios oficiales de Mercado Pago", () => {
    expect(isAllowedMercadoPagoUrl("https://www.mercadopago.com.ar/checkout/v1/redirect?pref_id=1")).toBe(true);
    expect(isAllowedMercadoPagoUrl("https://mercadopago.com.ar.evil.com/checkout")).toBe(false);
    expect(isAllowedMercadoPagoUrl("http://mercadopago.com.ar/checkout")).toBe(false);
  });

  it("sanea redirecciones relativas", () => {
    expect(sanitizeRedirectPath("/mi/perfil?tab=1")).toBe("/mi/perfil?tab=1");
    expect(sanitizeRedirectPath("//evil.com")).toBe("/");
    expect(sanitizeRedirectPath("https://evil.com")).toBe("/");
  });
});

describe("rate limiter", () => {
  it("bloquea después del límite e informa retryAfter", () => {
    const key = `test:${Math.random()}`;
    for (let i = 0; i < 3; i += 1) {
      expect(checkRateLimit({ key, limit: 3, windowMs: 1000, nowMs: 1000 }).allowed).toBe(true);
    }
    const blocked = checkRateLimit({ key, limit: 3, windowMs: 1000, nowMs: 1100 });
    expect(blocked.allowed).toBe(false);
    expect(blocked.retryAfterSeconds).toBeGreaterThan(0);
    expect(checkRateLimit({ key, limit: 3, windowMs: 1000, nowMs: 2100 }).allowed).toBe(true);
  });
});

describe("traducción de errores por reglas", () => {
  it("traduce Zod, Supabase y timeouts sin filtrar mensajes internos", () => {
    expect(toAppError({ code: "42501" }).code).toBe("FORBIDDEN");
    expect(toAppError({ code: "23505" }).code).toBe("CONFLICT");
    expect(toAppError({ code: "over_email_send_rate_limit" }).code).toBe("RATE_LIMITED");
    expect(toAppError(new DOMException("aborted", "AbortError")).code).toBe("TIMEOUT");
    expect(toAppError({ message: "ECONNRESET master password xyz" }).message).not.toContain("xyz");
  });
});
