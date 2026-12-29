import { describe, expect, it } from "vitest";
import {
  hasExplicitAuthError,
  OTP_TYPES,
  parseOtpType,
  verifyOtpByHash,
} from "@/lib/auth/callback";

describe("auth callback OTP helpers", () => {
  it("accepts all supported email OTP types including legacy magiclink", () => {
    expect(parseOtpType("invite")).toBe("invite");
    expect(parseOtpType("recovery")).toBe("recovery");
    expect(parseOtpType("magiclink")).toBe("magiclink");
    expect(parseOtpType("unknown")).toBeNull();
    expect(OTP_TYPES.size).toBeGreaterThanOrEqual(6);
  });

  it("detecta errores explícitos de GoTrue en el callback", () => {
    expect(hasExplicitAuthError(new URLSearchParams("error=otp_expired"))).toBe(true);
    expect(hasExplicitAuthError(new URLSearchParams("error_code=otp_expired"))).toBe(true);
    expect(hasExplicitAuthError(new URLSearchParams("token_hash=abc&type=invite"))).toBe(false);
  });

  it("tries the declared type first and falls back to other OTP types on mismatch", async () => {
    const attempts: string[] = [];
    const supabase = {
      auth: {
        verifyOtp: async ({ type }: { type: string }) => {
          attempts.push(type);
          if (type === "recovery") {
            return { data: { user: { id: "user-1" } }, error: null };
          }
          return { data: null, error: new Error("Email link is invalid or has expired") };
        },
      },
    };

    const result = await verifyOtpByHash(
      supabase as unknown as Parameters<typeof verifyOtpByHash>[0],
      "token-hash",
      "invite",
    );

    expect(result.matchedType).toBe("recovery");
    expect(result.data?.user?.id).toBe("user-1");
    expect(attempts[0]).toBe("invite");
    expect(attempts).toContain("recovery");
  });

  it("returns an error when no OTP type matches the token hash", async () => {
    const supabase = {
      auth: {
        verifyOtp: async () => ({ data: null, error: new Error("Email link is invalid or has expired") }),
      },
    };

    const result = await verifyOtpByHash(
      supabase as unknown as Parameters<typeof verifyOtpByHash>[0],
      "invalid-hash",
      "invite",
    );

    expect(result.matchedType).toBeNull();
    expect(result.error?.message).toMatch(/invalid or has expired/i);
  });
});
