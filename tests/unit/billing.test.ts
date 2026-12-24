import { createHmac } from "node:crypto";
import { describe, expect, it } from "vitest";
import { verifyWebhookSignature } from "@/lib/mercadopago";
import { membershipPlanSchema, membershipSchema, paymentSchema } from "@/lib/validation/billing";

const UUID_A = "11111111-1111-4111-8111-111111111111";
const UUID_B = "22222222-2222-4222-8222-222222222222";

function signature(secret: string, dataId: string, requestId: string, ts: string): string {
  const manifest = `id:${dataId};request-id:${requestId};ts:${ts};`;
  const hash = createHmac("sha256", secret).update(manifest).digest("hex");
  return `ts=${ts},v1=${hash}`;
}

describe("verifyWebhookSignature (Mercado Pago)", () => {
  const secret = "test-webhook-secret";
  const nowMs = 1_700_000_000_000;
  const ts = String(Math.floor(nowMs / 1000));

  it("acepta una firma válida con data.id, request-id y ts", () => {
    expect(
      verifyWebhookSignature({
        xSignature: signature(secret, "12345", "req-1", ts),
        xRequestId: "req-1",
        dataId: "12345",
        secret,
        nowMs,
      }),
    ).toBe(true);
  });

  it("rechaza una firma manipulada o con otro secreto", () => {
    expect(
      verifyWebhookSignature({
        xSignature: signature("otro-secreto", "12345", "req-1", ts),
        xRequestId: "req-1",
        dataId: "12345",
        secret,
        nowMs,
      }),
    ).toBe(false);
  });

  it("rechaza firmas fuera de la ventana de tolerancia", () => {
    const oldTs = String(Math.floor(nowMs / 1000) - 3600);
    expect(
      verifyWebhookSignature({
        xSignature: signature(secret, "12345", "req-1", oldTs),
        xRequestId: "req-1",
        dataId: "12345",
        secret,
        nowMs,
      }),
    ).toBe(false);
  });

  it("rechaza encabezados ausentes o mal formados", () => {
    expect(verifyWebhookSignature({ xSignature: null, xRequestId: null, dataId: null, secret, nowMs })).toBe(false);
    expect(
      verifyWebhookSignature({
        xSignature: "ts=abc,v1=deadbeef",
        xRequestId: "req-1",
        dataId: "12345",
        secret,
        nowMs,
      }),
    ).toBe(false);
  });

  it("admite ts en milisegundos y omite pares ausentes como el SDK oficial", () => {
    const tsMs = String(nowMs);
    const manifest = `request-id:req-1;ts:${tsMs};`;
    const v1 = createHmac("sha256", secret).update(manifest).digest("hex");
    expect(
      verifyWebhookSignature({
        xSignature: `ts=${tsMs},v1=${v1}`,
        xRequestId: "req-1",
        dataId: null,
        secret,
        nowMs,
      }),
    ).toBe(true);
  });
});

describe("validación de facturación", () => {
  it("valida planes con precio y duración positivos", () => {
    expect(
      membershipPlanSchema.safeParse({
        name: "Mensual",
        price: 25000,
        duration_days: 30,
        benefits: ["Musculación"],
      }).success,
    ).toBe(true);
    expect(
      membershipPlanSchema.safeParse({ name: "Mensual", price: -1, duration_days: 30 }).success,
    ).toBe(false);
  });

  it("exige que el vencimiento no sea anterior al inicio", () => {
    expect(
      membershipSchema.safeParse({
        student_id: UUID_A,
        plan_id: UUID_B,
        start_date: "2026-12-01",
        end_date: "2026-12-31",
      }).success,
    ).toBe(true);
    expect(
      membershipSchema.safeParse({
        student_id: UUID_A,
        plan_id: UUID_B,
        start_date: "2026-12-31",
        end_date: "2026-12-01",
      }).success,
    ).toBe(false);
  });

  it("acepta pagos en ARS y rechaza importes negativos", () => {
    const base = {
      student_id: UUID_A,
      amount: 25000,
      paid_at: "2026-12-23T12:00:00.000Z",
      method: "cash" as const,
    };
    expect(paymentSchema.safeParse(base).success).toBe(true);
    expect(paymentSchema.safeParse({ ...base, amount: -5 }).success).toBe(false);
    expect(paymentSchema.safeParse({ ...base, currency: "USD" }).success).toBe(false);
  });
});
