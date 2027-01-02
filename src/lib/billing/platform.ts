import { nextCutoffDate } from "@/lib/billing/cutoff";
import { daysUntilDate } from "@/lib/billing/expiry";
import { addDays } from "@/lib/training/schedule";
import type { PlatformSubscriptionStatus } from "@/types/database";

export const PLATFORM_BILLING_WARNING_DAYS = 7;
const PLATFORM_TIME_ZONE = "America/Argentina/Buenos_Aires";

export function getPlatformBillingToday(date = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    timeZone: PLATFORM_TIME_ZONE,
  }).formatToParts(date);
  const year = parts.find((part) => part.type === "year")?.value ?? "1970";
  const month = parts.find((part) => part.type === "month")?.value ?? "01";
  const day = parts.find((part) => part.type === "day")?.value ?? "01";
  return `${year}-${month}-${day}`;
}

export function formatPlatformBillingDate(date: string): string {
  const [year = "", month = "", day = ""] = date.slice(0, 10).split("-");
  return `${day}/${month}/${year}`;
}

export function platformBillingPeriodKey(gymId: string, periodEnd: string): string {
  return `${gymId}:${periodEnd}`;
}

export function getNextPlatformBillingPeriod(
  currentPeriodEnd: string,
  billingDay: number,
  today: string,
): { periodStart: string; periodEnd: string } {
  let periodStart = addDays(currentPeriodEnd, 1);
  let periodEnd = nextCutoffDate(currentPeriodEnd, billingDay);

  while (periodEnd <= today) {
    periodStart = addDays(periodEnd, 1);
    periodEnd = nextCutoffDate(periodEnd, billingDay);
  }

  return { periodStart, periodEnd };
}

export type PlatformBillingAlertLevel = "overdue" | "expiring" | "current" | "cancelled";

export type PlatformBillingStatus = {
  daysLeft: number;
  level: PlatformBillingAlertLevel;
  needsAttention: boolean;
  headline: string;
  detail: string;
};

export type PlatformBillingStatusInput = {
  periodEnd: string;
  subscriptionStatus: PlatformSubscriptionStatus;
  today: string;
  formattedEndDate: string;
  formattedAmount: string;
  billingDay?: number;
  warningDays?: number;
};

/**
 * Estado del abono del gimnasio a la plataforma, con aviso cuando vence en los
 * próximos `warningDays` días o ya está vencido (7 días por defecto).
 * Usa fechas calendarizadas AAAA-MM-DD para no desplazarse por zona horaria.
 */
export function getPlatformBillingStatus({
  periodEnd,
  subscriptionStatus,
  today,
  formattedEndDate,
  formattedAmount,
  billingDay = 5,
  warningDays = PLATFORM_BILLING_WARNING_DAYS,
}: PlatformBillingStatusInput): PlatformBillingStatus {
  const daysLeft = daysUntilDate(periodEnd, today);
  const nextEnd = formatPlatformBillingDate(nextCutoffDate(periodEnd, billingDay));

  if (subscriptionStatus === "cancelled") {
    return {
      daysLeft,
      level: "cancelled",
      needsAttention: false,
      headline: "Abono a KINETIC cancelado",
      detail: `Último período cubierto hasta el ${formattedEndDate}.`,
    };
  }

  if (daysLeft < 0) {
    const overdueDays = Math.abs(daysLeft);
    return {
      daysLeft,
      level: "overdue",
      needsAttention: true,
      headline: `El pago de tu abono a KINETIC está vencido hace ${overdueDays} ${
        overdueDays === 1 ? "día" : "días"
      }`,
      detail: `Venció el ${formattedEndDate} · Importe a pagar: ${formattedAmount}. Regularizá el pago para mantener el servicio activo.`,
    };
  }

  if (daysLeft === 0) {
    return {
      daysLeft,
      level: "expiring",
      needsAttention: true,
      headline: "El pago de tu abono a KINETIC vence hoy",
      detail: `Vencimiento hoy (${formattedEndDate}) · Importe a pagar: ${formattedAmount}. Al pagarlo, tu abono se extiende hasta el ${nextEnd}.`,
    };
  }

  if (daysLeft === 1) {
    return {
      daysLeft,
      level: "expiring",
      needsAttention: true,
      headline: "Mañana vence el pago de tu abono a KINETIC",
      detail: `Vencimiento mañana (${formattedEndDate}) · Importe a pagar: ${formattedAmount}. Al pagarlo, tu abono se extiende hasta el ${nextEnd}.`,
    };
  }

  if (daysLeft <= warningDays) {
    return {
      daysLeft,
      level: "expiring",
      needsAttention: true,
      headline: `En ${daysLeft} días vence el pago de tu abono a KINETIC`,
      detail: `Vencimiento el ${formattedEndDate} · Importe a pagar: ${formattedAmount}. Al pagarlo, tu abono se extiende hasta el ${nextEnd}.`,
    };
  }

  return {
    daysLeft,
    level: "current",
    needsAttention: false,
    headline: `Tu abono a KINETIC está al día hasta el ${formattedEndDate}`,
    detail: `Próximo pago: ${formattedEndDate} · Importe: ${formattedAmount}.`,
  };
}

/** Texto breve para el banner del panel, con fecha y monto. */
export function describePlatformBillingNotice(
  status: PlatformBillingStatus,
  formattedEndDate: string,
  formattedAmount: string,
): string {
  if (status.level === "overdue") {
    return `Abono vencido el ${formattedEndDate} · ${formattedAmount} pendientes de pago.`;
  }
  if (status.level === "expiring") {
    return `Vence el ${formattedEndDate} · Importe: ${formattedAmount}.`;
  }
  return `Vigente hasta el ${formattedEndDate} · ${formattedAmount}.`;
}
