import { daysUntilDate } from "@/lib/billing/expiry";
import { addDays } from "@/lib/training/schedule";

export const DEFAULT_BILLING_CUTOFF_DAY = 5;
export const MONTHLY_DURATION_MIN = 28;
export const MONTHLY_DURATION_MAX = 31;

/** Los planes de 28–31 días se facturan por mes calendario con corte en el día configurado. */
export function isMonthlyPlan(durationDays: number): boolean {
  return durationDays >= MONTHLY_DURATION_MIN && durationDays <= MONTHLY_DURATION_MAX;
}

function pad(value: number): string {
  return String(value).padStart(2, "0");
}

/**
 * Día de corte del mes siguiente al de `fromDate` (AAAA-MM-DD).
 * Con corte 5: 1/1 → 5/2, 20/1 → 5/2, 6/2 → 5/3.
 * Se acota a 1..28 para que exista en todos los meses (incluido febrero).
 */
export function nextCutoffDate(fromDate: string, cutoffDay = DEFAULT_BILLING_CUTOFF_DAY): string {
  const [year = 2027, month = 1] = fromDate.slice(0, 10).split("-").map(Number);
  const day = Math.min(28, Math.max(1, Math.trunc(cutoffDay)));
  const nextMonth = month === 12 ? 1 : month + 1;
  const nextYear = month === 12 ? year + 1 : year;
  return `${nextYear}-${pad(nextMonth)}-${pad(day)}`;
}

export type ProrationInput = {
  planPrice: number;
  durationDays: number;
  startDate: string;
  cutoffDay?: number;
  activeMembershipEndDate?: string | null;
};

export type ProrationResult = {
  periodStart: string;
  endDate: string;
  amount: number;
  isProrated: boolean;
  chargedDays: number;
  cycleDays: number;
};

/**
 * Calcula la vigencia y el importe sugerido para un pago confirmado.
 * - Renovación con membresía activa: extiende hasta el corte del mes siguiente
 *   al vencimiento actual, a precio completo.
 * - Alta con membresía activa o en el día de corte/antes: hasta el corte del
 *   mes siguiente, a precio completo.
 * - Alta después del día de corte: hasta el corte del mes siguiente, cobrando
 *   sólo los días proporcionales de ese ciclo.
 * - Planes no mensuales: vigencia de `durationDays` desde la fecha de pago.
 */
export function calculateProration({
  planPrice,
  durationDays,
  startDate,
  cutoffDay = DEFAULT_BILLING_CUTOFF_DAY,
  activeMembershipEndDate = null,
}: ProrationInput): ProrationResult {
  if (!isMonthlyPlan(durationDays)) {
    return {
      periodStart: startDate,
      endDate: addDays(startDate, durationDays - 1),
      amount: Math.round(planPrice * 100) / 100,
      isProrated: false,
      chargedDays: durationDays,
      cycleDays: durationDays,
    };
  }

  const day = Math.min(28, Math.max(1, Math.trunc(cutoffDay)));
  const renewing = Boolean(activeMembershipEndDate && activeMembershipEndDate >= startDate);

  if (renewing && activeMembershipEndDate) {
    return {
      periodStart: addDays(activeMembershipEndDate, 1),
      endDate: nextCutoffDate(activeMembershipEndDate, day),
      amount: Math.round(planPrice * 100) / 100,
      isProrated: false,
      chargedDays: daysUntilDate(nextCutoffDate(activeMembershipEndDate, day), activeMembershipEndDate),
      cycleDays: daysUntilDate(nextCutoffDate(activeMembershipEndDate, day), activeMembershipEndDate),
    };
  }

  const endDate = nextCutoffDate(startDate, day);
  const startDay = Number(startDate.slice(8, 10));
  if (startDay <= day) {
    const cycleDays = daysUntilDate(endDate, startDate) + 1;
    return {
      periodStart: startDate,
      endDate,
      amount: Math.round(planPrice * 100) / 100,
      isProrated: false,
      chargedDays: cycleDays,
      cycleDays,
    };
  }

  const [year = 2027, month = 1] = startDate.slice(0, 10).split("-").map(Number);
  const cycleStart = addDays(`${year}-${pad(month)}-${pad(day)}`, 1);
  const cycleDays = daysUntilDate(endDate, cycleStart) + 1;
  const chargedDays = daysUntilDate(endDate, startDate) + 1;
  return {
    periodStart: startDate,
    endDate,
    amount: Math.round((planPrice * chargedDays) / cycleDays * 100) / 100,
    isProrated: true,
    chargedDays,
    cycleDays,
  };
}
