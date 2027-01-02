import { requireRole, requirePermission } from "@/lib/auth/guards";
import { AppError } from "@/lib/errors";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { addDays } from "@/lib/training/schedule";
import { formatCurrencyARS, formatDate } from "@/lib/utils";
import {
  formatPlatformBillingDate,
  getPlatformBillingToday,
  getPlatformBillingStatus,
  platformBillingPeriodKey,
  PLATFORM_BILLING_WARNING_DAYS,
  type PlatformBillingAlertLevel,
} from "@/lib/billing/platform";
import type { PlatformSubscriptionStatus } from "@/types/database";

export type PlatformBillingNoticeData = {
  level: Exclude<PlatformBillingAlertLevel, "current" | "cancelled">;
  headline: string;
  detail: string;
  amount: number;
  periodEnd: string;
};

export async function getPlatformBillingNotice(
  gymId: string,
): Promise<PlatformBillingNoticeData | null> {
  const context = await requireRole("admin");
  if (context.role !== "admin") {
    throw new AppError("FORBIDDEN", "El aviso de facturación está disponible para administradores de gimnasios");
  }
  if (context.gymId !== gymId) {
    throw new Error("El aviso de facturación debe pertenecer al gimnasio activo");
  }
  const supabase = await createClient();
  const { data: subscription, error } = await supabase
    .from("platform_subscriptions")
    .select("amount, billing_day, period_end, status")
    .eq("gym_id", gymId)
    .maybeSingle();
  if (error) throw error;
  if (!subscription) return null;

  const periodEnd = subscription.period_end;
  const amount = Number(subscription.amount);
  const status = getPlatformBillingStatus({
    periodEnd,
    subscriptionStatus: subscription.status,
    today: getPlatformBillingToday(),
    formattedEndDate: formatPlatformBillingDate(periodEnd),
    formattedAmount: formatCurrencyARS(amount),
    billingDay: subscription.billing_day,
  });
  if (!status.needsAttention || status.level === "cancelled" || status.level === "current") {
    return null;
  }
  return {
    level: status.level,
    headline: status.headline,
    detail: status.detail,
    amount,
    periodEnd,
  };
}

export type PlatformBillingReportRow = {
  gymId: string;
  gymName: string;
  subscription: {
    planName: string;
    amount: number;
    billingDay: number;
    periodStart: string;
    periodEnd: string;
    status: PlatformSubscriptionStatus;
    notes: string | null;
    paid: boolean;
  } | null;
  alertLevel: PlatformBillingAlertLevel | "unconfigured";
  daysLeft: number | null;
};

export type PlatformBillingDashboardMetrics = {
  incomeThisMonth: number;
  paymentsThisMonth: number;
  expiredMemberships: number;
  expiringMemberships: number;
};

function monthRangeInBuenosAires(today: string): { start: string; end: string } {
  const [year = 1970, month = 1] = today.slice(0, 7).split("-").map(Number);
  const nextMonth = month === 12 ? 1 : month + 1;
  const nextYear = month === 12 ? year + 1 : year;
  const startDate = `${year}-${String(month).padStart(2, "0")}-01`;
  const endDate = `${nextYear}-${String(nextMonth).padStart(2, "0")}-01`;
  return {
    start: new Date(`${startDate}T00:00:00-03:00`).toISOString(),
    end: new Date(`${endDate}T00:00:00-03:00`).toISOString(),
  };
}

export async function getPlatformBillingDashboardMetrics(): Promise<PlatformBillingDashboardMetrics> {
  await requirePermission("gyms:manage");
  const admin = createAdminClient();
  const today = getPlatformBillingToday();
  const monthRange = monthRangeInBuenosAires(today);
  const warningEnd = addDays(today, PLATFORM_BILLING_WARNING_DAYS);

  const [
    { data: payments, error: paymentsError },
    { count: expiredStatusCount, error: expiredStatusError },
    { count: expiredActiveCount, error: expiredActiveError },
    { count: expiringCount, error: expiringError },
  ] = await Promise.all([
    admin
      .from("platform_payments")
      .select("amount")
      .eq("status", "confirmed")
      .gte("paid_at", monthRange.start)
      .lt("paid_at", monthRange.end),
    admin
      .from("memberships")
      .select("id", { count: "exact", head: true })
      .eq("status", "expired"),
    admin
      .from("memberships")
      .select("id", { count: "exact", head: true })
      .eq("status", "active")
      .lt("end_date", today),
    admin
      .from("memberships")
      .select("id", { count: "exact", head: true })
      .eq("status", "active")
      .gte("end_date", today)
      .lte("end_date", warningEnd),
  ]);
  if (paymentsError) throw paymentsError;
  if (expiredStatusError) throw expiredStatusError;
  if (expiredActiveError) throw expiredActiveError;
  if (expiringError) throw expiringError;

  return {
    incomeThisMonth: (payments ?? []).reduce((total, payment) => total + Number(payment.amount), 0),
    paymentsThisMonth: payments?.length ?? 0,
    expiredMemberships: (expiredStatusCount ?? 0) + (expiredActiveCount ?? 0),
    expiringMemberships: expiringCount ?? 0,
  };
}

export async function getPlatformBillingReport(): Promise<{
  today: string;
  rows: PlatformBillingReportRow[];
}> {
  await requirePermission("gyms:manage");
  const admin = createAdminClient();
  const [{ data: gyms, error: gymsError }, { data: subscriptions, error: subscriptionsError }] =
    await Promise.all([
      admin.from("gyms").select("id, name").order("name"),
      admin
        .from("platform_subscriptions")
        .select("gym_id, plan_name, amount, billing_day, period_start, period_end, status, notes"),
    ]);
  if (gymsError) throw gymsError;
  if (subscriptionsError) throw subscriptionsError;

  const today = getPlatformBillingToday();
  const subscriptionRows = subscriptions ?? [];
  const gymIds = subscriptionRows.map((row) => row.gym_id);
  const periodEnds = [...new Set(subscriptionRows.map((row) => row.period_end))];
  const { data: paidPeriods, error: paidPeriodsError } =
    gymIds.length > 0 && periodEnds.length > 0
      ? await admin
          .from("platform_payments")
          .select("gym_id, period_end")
          .eq("status", "confirmed")
          .in("gym_id", gymIds)
          .in("period_end", periodEnds)
      : { data: [], error: null };
  if (paidPeriodsError) throw paidPeriodsError;

  const paidPeriodKeys = new Set(
    (paidPeriods ?? []).map((payment) =>
      platformBillingPeriodKey(payment.gym_id, payment.period_end),
    ),
  );
  const subscriptionsByGym = new Map(subscriptionRows.map((row) => [row.gym_id, row]));
  const rows = (gyms ?? []).map((gym): PlatformBillingReportRow => {
    const subscription = subscriptionsByGym.get(gym.id);
    if (!subscription) {
      return {
        gymId: gym.id,
        gymName: gym.name,
        subscription: null,
        alertLevel: "unconfigured",
        daysLeft: null,
      };
    }

    const amount = Number(subscription.amount);
    const status = getPlatformBillingStatus({
      periodEnd: subscription.period_end,
      subscriptionStatus: subscription.status,
      today,
      formattedEndDate: formatDate(subscription.period_end),
      formattedAmount: formatCurrencyARS(amount),
      billingDay: subscription.billing_day,
    });
    return {
      gymId: gym.id,
      gymName: gym.name,
      subscription: {
        planName: subscription.plan_name,
        amount,
        billingDay: subscription.billing_day,
        periodStart: subscription.period_start,
        periodEnd: subscription.period_end,
        status: subscription.status,
        notes: subscription.notes,
        paid: paidPeriodKeys.has(platformBillingPeriodKey(gym.id, subscription.period_end)),
      },
      alertLevel: status.level,
      daysLeft: status.daysLeft,
    };
  });

  return { today, rows };
}

export { PLATFORM_BILLING_WARNING_DAYS };
