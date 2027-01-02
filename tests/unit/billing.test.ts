import { createHmac } from "node:crypto";
import { describe, expect, it } from "vitest";
import { calculateProration, nextCutoffDate } from "@/lib/billing/cutoff";
import { daysUntilDate, describeExpiryDate, describeMembershipExpiry } from "@/lib/billing/expiry";
import {
  formatPlatformBillingDate,
  getNextPlatformBillingPeriod,
  getPlatformBillingStatus,
  platformBillingPeriodKey,
} from "@/lib/billing/platform";
import { verifyWebhookSignature } from "@/lib/mercadopago";
import { formatDate } from "@/lib/utils";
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

describe("aviso de vencimiento de la membresía", () => {
  const today = "2027-01-01";

  it("calcula días calendario sin desplazarse por zona horaria", () => {
    expect(daysUntilDate("2027-01-08", today)).toBe(7);
    expect(daysUntilDate("2027-01-01", today)).toBe(0);
    expect(daysUntilDate("2026-12-28", today)).toBe(-4);
  });

  it("avisa cuántos días quedan o la fecha de vencimiento", () => {
    expect(describeMembershipExpiry("2027-01-08", today, "08 de ene de 2027")).toBe(
      "En 7 días vence tu plan (08 de ene de 2027).",
    );
    expect(describeMembershipExpiry("2027-01-02", today, "02 de ene de 2027")).toBe(
      "Mañana vence tu plan (02 de ene de 2027).",
    );
    expect(describeMembershipExpiry("2027-01-01", today, "01 de ene de 2027")).toBe(
      "Tu plan vence hoy (01 de ene de 2027).",
    );
    expect(describeMembershipExpiry("2026-12-20", today, "20 de dic de 2026")).toBe(
      "Tu plan venció el 20 de dic de 2026.",
    );
  });

  it("muestra el vencimiento en la ficha incluso cuando falta más de una semana", () => {
    expect(describeExpiryDate("2027-02-01", today, "01 de feb de 2027")).toBe(
      "Vence el 01 de feb de 2027",
    );
    expect(describeExpiryDate("2027-01-03", today, "03 de ene de 2027")).toBe(
      "Vence en 2 días (03 de ene de 2027)",
    );
  });

  it("formatea fechas calendarizadas sin desplazar un día", () => {
    expect(formatDate("2027-01-08")).toBe("08 de ene de 2027");
    expect(formatDate("2027-01-08T03:00:00.000Z")).toBe("08 de ene de 2027");
  });
});

describe("aviso del abono del gimnasio a la plataforma", () => {
  const base = {
    periodEnd: "2027-01-08",
    subscriptionStatus: "active" as const,
    today: "2027-01-01",
    formattedEndDate: "08 de ene de 2027",
    formattedAmount: "$ 25.000",
    billingDay: 5,
  };

  it("marca como alerta el vencimiento dentro de los próximos 7 días e incluye fecha e importe", () => {
    const status = getPlatformBillingStatus(base);
    expect(status.level).toBe("expiring");
    expect(status.needsAttention).toBe(true);
    expect(status.detail).toContain("08/01/2027");
    expect(status.detail).toContain("$ 25.000");
    expect(status.detail).toContain("05/02/2027");
  });

  it("no alerta si vence después de 7 días y sí alerta cuando ya venció", () => {
    expect(getPlatformBillingStatus({ ...base, periodEnd: "2027-01-09" }).needsAttention).toBe(false);
    expect(
      getPlatformBillingStatus({ ...base, periodEnd: "2026-12-31" }).level,
    ).toBe("overdue");
  });

  it("no alerta por abonos cancelados", () => {
    const status = getPlatformBillingStatus({ ...base, subscriptionStatus: "cancelled" });
    expect(status.level).toBe("cancelled");
    expect(status.needsAttention).toBe(false);
  });

  it("muestra la fecha del aviso como DD/MM/AAAA", () => {
    expect(formatPlatformBillingDate("2027-01-08")).toBe("08/01/2027");
  });

  it("renueva del vencimiento al día 5 del mes siguiente", () => {
    expect(getNextPlatformBillingPeriod("2027-01-05", 5, "2027-01-02")).toEqual({
      periodStart: "2027-01-06",
      periodEnd: "2027-02-05",
    });
  });

  it("avanza al próximo día 5 futuro si el abono lleva más de un ciclo vencido", () => {
    expect(getNextPlatformBillingPeriod("2026-12-05", 5, "2027-01-08")).toEqual({
      periodStart: "2027-01-06",
      periodEnd: "2027-02-05",
    });
  });

  it("sólo considera pagada la fecha del gimnasio correspondiente", () => {
    const paidPeriodKeys = new Set([platformBillingPeriodKey(UUID_A, "2027-02-05")]);
    expect(paidPeriodKeys.has(platformBillingPeriodKey(UUID_A, "2027-02-05"))).toBe(true);
    expect(paidPeriodKeys.has(platformBillingPeriodKey(UUID_A, "2027-03-05"))).toBe(false);
    expect(paidPeriodKeys.has(platformBillingPeriodKey(UUID_B, "2027-02-05"))).toBe(false);
  });
});

describe("corte mensual y prorrateo", () => {
  it("calcula el próximo corte del día configurado, acotado a 1..28", () => {
    expect(nextCutoffDate("2027-01-01", 5)).toBe("2027-02-05");
    expect(nextCutoffDate("2027-01-20", 5)).toBe("2027-02-05");
    expect(nextCutoffDate("2027-12-20", 5)).toBe("2028-01-05");
    expect(nextCutoffDate("2027-01-20", 31)).toBe("2027-02-28");
  });

  it("vence el día 5 del mes siguiente con cuota completa cuando se abona antes del corte", () => {
    expect(
      calculateProration({ planPrice: 30000, durationDays: 30, startDate: "2027-01-01" }),
    ).toEqual({
      periodStart: "2027-01-01",
      endDate: "2027-02-05",
      amount: 30000,
      isProrated: false,
      chargedDays: 36,
      cycleDays: 36,
    });
  });

  it("prorratea los días del ciclo cuando el alta es posterior al corte", () => {
    expect(
      calculateProration({ planPrice: 31000, durationDays: 30, startDate: "2027-01-20" }),
    ).toEqual({
      periodStart: "2027-01-20",
      endDate: "2027-02-05",
      amount: 17000,
      isProrated: true,
      chargedDays: 17,
      cycleDays: 31,
    });
  });

  it("renueva mes completo desde el día posterior al vencimiento activo", () => {
    expect(
      calculateProration({
        planPrice: 30000,
        durationDays: 30,
        startDate: "2027-01-28",
        activeMembershipEndDate: "2027-02-05",
      }),
    ).toMatchObject({
      periodStart: "2027-02-06",
      endDate: "2027-03-05",
      amount: 30000,
      isProrated: false,
    });
  });

  it("respeta la duración completa en planes no mensuales", () => {
    expect(
      calculateProration({ planPrice: 90000, durationDays: 90, startDate: "2027-01-20" }),
    ).toMatchObject({
      periodStart: "2027-01-20",
      endDate: "2027-04-19",
      amount: 90000,
      isProrated: false,
    });
  });
});
