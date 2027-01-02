import {
  Building2,
  CalendarClock,
  CircleDollarSign,
  Wallet,
} from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader } from "@/components/ui/card";
import type {
  PlatformBillingDashboardMetrics,
  PlatformBillingReportRow,
} from "@/features/platform-billing/queries";
import { formatCurrencyARS } from "@/lib/utils";

export function PlatformBillingKpis({
  rows,
  today,
  metrics,
}: {
  rows: PlatformBillingReportRow[];
  today: string;
  metrics: PlatformBillingDashboardMetrics;
}) {
  const activeGyms = rows.filter(
    (row) =>
      row.subscription?.status === "active" &&
      row.subscription.periodEnd >= today,
  ).length;
  const membershipAlerts = metrics.expiredMemberships + metrics.expiringMemberships;
  const dueRows = rows.filter(
    (row) => row.alertLevel === "overdue" || row.alertLevel === "expiring",
  );
  const dueAmount = dueRows.reduce((total, row) => total + (row.subscription?.amount ?? 0), 0);
  const overdueGyms = dueRows.filter((row) => row.alertLevel === "overdue").length;
  const expiringGyms = dueRows.length - overdueGyms;

  const cards = [
    {
      label: "Ingresos de plataforma",
      value: formatCurrencyARS(metrics.incomeThisMonth),
      hint: `${metrics.paymentsThisMonth} pagos confirmados este mes`,
      icon: CircleDollarSign,
      tone: "primary",
    },
    {
      label: "Gimnasios con abono vigente",
      value: String(activeGyms),
      hint: `De ${rows.length} gimnasios registrados`,
      icon: Building2,
      tone: "default",
    },
    {
      label: "Alertas de membresías",
      value: String(membershipAlerts),
      hint: `${metrics.expiredMemberships} vencidas · ${metrics.expiringMemberships} por vencer`,
      icon: CalendarClock,
      tone: membershipAlerts > 0 ? "warning" : "default",
    },
    {
      label: "Abonos por cobrar",
      value: formatCurrencyARS(dueAmount),
      hint: `${dueRows.length} gimnasios · ${overdueGyms} vencidos · ${expiringGyms} por vencer`,
      icon: Wallet,
      tone: overdueGyms > 0 ? "danger" : dueRows.length > 0 ? "warning" : "default",
    },
  ] as const;

  return (
    <section
      aria-label="Indicadores globales de la plataforma"
      className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4"
    >
      {cards.map((card) => (
        <Card
          key={card.label}
          className={
            card.tone === "primary"
              ? "border-primary/25 bg-gradient-to-b from-primary/[0.08] to-card"
              : card.tone === "warning"
                ? "border-amber-500/25 bg-gradient-to-b from-amber-500/[0.06] to-card"
                : card.tone === "danger"
                  ? "border-destructive/25 bg-gradient-to-b from-destructive/[0.06] to-card"
                  : ""
          }
        >
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardDescription className="text-xs font-medium">{card.label}</CardDescription>
            <span
              className={
                card.tone === "danger"
                  ? "flex size-8 items-center justify-center rounded-lg bg-destructive/15 text-destructive"
                  : card.tone === "warning"
                    ? "flex size-8 items-center justify-center rounded-lg bg-amber-500/15 text-amber-400"
                    : "flex size-8 items-center justify-center rounded-lg bg-primary/12 text-primary"
              }
            >
              <card.icon className="size-4" />
            </span>
          </CardHeader>
          <CardContent>
            <p className="font-mono text-2xl font-bold tracking-tight tabular-nums">{card.value}</p>
            <p className="mt-1 text-xs text-muted-foreground">{card.hint}</p>
          </CardContent>
        </Card>
      ))}
    </section>
  );
}
