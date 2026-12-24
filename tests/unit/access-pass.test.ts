import { describe, expect, it } from "vitest";
import {
  QR_WINDOW_SECONDS,
  createAccessPassToken,
  verifyAccessPassToken,
} from "@/lib/attendance/token";
import { can } from "@/lib/auth/permissions";

const GYM_A = "efda3744-2e4e-4512-b4ed-e564344f5375";
const GYM_B = "11111111-2222-4333-8444-555555555555";
const STUDENT = "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee";
const SECRET = "test-secret-key-for-kinetic-access-pass-1234";

describe("dynamic 20s QR access pass", () => {
  it("rotates tokens every 20 seconds and verifies valid passes", () => {
    expect(QR_WINDOW_SECONDS).toBe(20);
    const t0 = 1_700_000_000_000;
    const pass1 = createAccessPassToken({ gymId: GYM_A, studentId: STUDENT, nowMs: t0, secret: SECRET });
    const pass2 = createAccessPassToken({
      gymId: GYM_A,
      studentId: STUDENT,
      nowMs: t0 + 20_000,
      secret: SECRET,
    });

    expect(pass1.token).not.toBe(pass2.token);
    expect(pass1.expiresAt - pass1.issuedAt).toBe(20_000);

    expect(
      verifyAccessPassToken({ token: pass1.token, expectedGymId: GYM_A, nowMs: t0 + 5_000, secret: SECRET }),
    ).toEqual({ ok: true, gymId: GYM_A, studentId: STUDENT, slot: pass1.slot });
  });

  it("rejects expired, tampered, malformed, and cross-gym passes", () => {
    const t0 = 1_700_000_000_000;
    const pass = createAccessPassToken({ gymId: GYM_A, studentId: STUDENT, nowMs: t0, secret: SECRET });

    // Vencido más allá de la ventana de tolerancia (±1 ventana = 20s)
    expect(
      verifyAccessPassToken({
        token: pass.token,
        expectedGymId: GYM_A,
        nowMs: t0 + 60_000,
        secret: SECRET,
      }),
    ).toEqual({ ok: false, reason: "expired" });

    // Sede distinta
    expect(
      verifyAccessPassToken({ token: pass.token, expectedGymId: GYM_B, nowMs: t0, secret: SECRET }),
    ).toEqual({ ok: false, reason: "wrong_gym" });

    // Firma alterada
    const tampered = `${pass.token.slice(0, -1)}${pass.token.endsWith("A") ? "B" : "A"}`;
    expect(
      verifyAccessPassToken({ token: tampered, expectedGymId: GYM_A, nowMs: t0, secret: SECRET }),
    ).toEqual({ ok: false, reason: "invalid_signature" });

    // Malformado
    expect(
      verifyAccessPassToken({ token: "not-a-valid-pass", expectedGymId: GYM_A, nowMs: t0, secret: SECRET }),
    ).toEqual({ ok: false, reason: "malformed" });
  });

  it("assigns attendance permissions properly by role", () => {
    expect(can("super_admin", "attendance:scan")).toBe(true);
    expect(can("admin", "attendance:scan")).toBe(true);
    expect(can("trainer", "attendance:scan")).toBe(true);
    expect(can("student", "attendance:scan")).toBe(false);

    expect(can("student", "attendance:pass:self")).toBe(true);
    expect(can("admin", "attendance:pass:self")).toBe(false);
    expect(can("trainer", "attendance:pass:self")).toBe(false);
  });
});
