import { describe, expect, it } from "vitest";
import { shouldSkipSessionCheck } from "@/proxy";

function headers(values: Record<string, string> = {}) {
  return {
    get(name: string) {
      return values[name.toLowerCase()] ?? null;
    },
  };
}

describe("proxy session check", () => {
  it("omite la validación de sesión en endpoints /api/* (cada handler valida)", () => {
    expect(shouldSkipSessionCheck("/api/access-pass", headers())).toBe(true);
    expect(shouldSkipSessionCheck("/api/auth/callback", headers())).toBe(true);
  });

  it("omite la validación en prefetch RSC pero no en navegaciones reales", () => {
    expect(shouldSkipSessionCheck("/panel", headers({ "next-router-prefetch": "1" }))).toBe(true);
    expect(shouldSkipSessionCheck("/panel", headers({ purpose: "prefetch" }))).toBe(true);
    expect(shouldSkipSessionCheck("/panel", headers({ rsc: "1" }))).toBe(false);
    expect(shouldSkipSessionCheck("/panel", headers())).toBe(false);
  });
});
