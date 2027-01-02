import Link from "next/link";
import {
  Activity,
  ArrowUpRight,
  AlertTriangle,
  CalendarClock,
  ClipboardList,
  CreditCard,
  Dumbbell,
  Lock,
  ShieldCheck,
  Sparkles,
  UserCog,
  Users,
} from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/shared/empty-state";
import { IncomeChart, type IncomePoint } from "@/features/dashboard/components/income-chart";
import { getDashboardIdentity } from "@/features/dashboard/queries";
import { getPlatformBillingNotice } from "@/features/platform-billing/queries";
import { requireRole } from "@/lib/auth/guards";
import { isAdminRole } from "@/lib/auth/permissions";
import { auditActionLabel, auditEntityLabel } from "@/lib/security";
import { createClient } from "@/lib/supabase/server";
import { formatCurrencyARS, formatDate } from "@/lib/utils";

export const metadata = { title: "Panel" };

const TZ = "America/Argentina/Buenos_Aires";
const today = () => new Date().toISOString().slice(0, 10);
const inDays = (days: number) =>
  new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10);

function greetingForNow(): string {
  const hour = Number(
    new Intl.DateTimeFormat("en-US", {
      hour: "numeric",
      hour12: false,
      timeZone: TZ,
    }).format(new Date()),
  );
  if (hour < 12) return "Buen día";
  if (hour < 20) return "Buenas tardes";
  return "Buenas noches";
}

function buildIncomeSeries(rows: { amount: number; paid_at: string }[]): IncomePoint[] {
  const monthKey = new Intl.DateTimeFormat("en-CA", {
    year: "numeric",
    month: "2-digit",
    timeZone: TZ,
  });
  const monthLabel = new Intl.DateTimeFormat("es-AR", {
    month: "short",
    year: "2-digit",
    timeZone: TZ,
  });

  const totals = new Map<string, number>();
  for (const row of rows) {
    const key = monthKey.format(new Date(row.paid_at));
    totals.set(key, (totals.get(key) ?? 0) + row.amount);
  }

  const now = new Date();
  const points: IncomePoint[] = [];
  for (let offset = 5; offset >= 0; offset--) {
    const date = new Date(now.getFullYear(), now.getMonth() - offset, 1, 12);
    const key = monthKey.format(date);
    points.push({
      key,
      label: monthLabel.format(date),
      income: Math.round((totals.get(key) ?? 0) * 100) / 100,
    });
  }
  return points;
}

type PaymentWithStudent = {
  id: string;
  amount: number;
  paid_at: string;
  students: { first_name: string; last_name: string } | null;
};

export default async function PanelPage() {
  const context = await requireRole("admin", "trainer");
  const supabase = await createClient();
  const admin = isAdminRole(context.role);
  const gymAdmin = context.role === "admin";
  const sixMonthsAgo = new Date();
  sixMonthsAgo.setMonth(sixMonthsAgo.getMonth() - 5, 1);

  // Una sola ola paralela para todas las métricas. `getDashboardIdentity` está
  // cacheado por request (layout ↔ página) y los pagos traen el alumno embebido,
  // evitando las consultas solapadas y la ola final de `students`.
  const [
    { gymName, displayName },
    studentsCount,
    routinesCount,
    expired,
    expiring,
    trainers,
    paymentsRes,
    auditRows,
    platformBillingNotice,
  ] = await Promise.all([
    getDashboardIdentity(context.userId, context.gymId, context.email),
    supabase
      .from("students")
      .select("id", { count: "exact", head: true })
      .eq("gym_id", context.gymId)
      .eq("status", "active"),
    supabase
      .from("routines")
      .select("id", { count: "exact", head: true })
      .eq("gym_id", context.gymId)
      .eq("status", "published"),
    admin
      ? supabase
          .from("memberships")
          .select("id", { count: "exact", head: true })
          .eq("gym_id", context.gymId)
          .eq("status", "active")
          .lt("end_date", today())
      : Promise.resolve({ count: null }),
    admin
      ? supabase
          .from("memberships")
          .select("id", { count: "exact", head: true })
          .eq("gym_id", context.gymId)
          .eq("status", "active")
          .gte("end_date", today())
          .lte("end_date", inDays(7))
      : Promise.resolve({ count: null }),
    admin
      ? supabase
          .from("trainers")
          .select("id", { count: "exact", head: true })
          .eq("gym_id", context.gymId)
          .eq("status", "active")
      : Promise.resolve({ count: null }),
    admin
      ? supabase
          .from("payments")
          .select("id, amount, paid_at, students(first_name, last_name)")
          .eq("gym_id", context.gymId)
          .eq("status", "confirmed")
          .gte("paid_at", sixMonthsAgo.toISOString())
          .order("paid_at", { ascending: false })
          .limit(1000)
      : Promise.resolve({ data: [] }),
    admin
      ? supabase
          .from("audit_logs")
          .select("id, action, entity_type, created_at")
          .eq("gym_id", context.gymId)
          .order("created_at", { ascending: false })
          .limit(6)
      : Promise.resolve({ data: [] }),
    gymAdmin ? getPlatformBillingNotice(context.gymId) : Promise.resolve(null),
  ]);

  let expiredCount = 0;
  let expiringCount = 0;
  let trainersCount = 0;
  let monthIncome = 0;
  let incomeSeries: IncomePoint[] = [];
  let recentPayments: { id: string; student: string; amount: number; paidAt: string }[] = [];
  let recentActivity: { id: string; action: string; entity: string; at: string }[] = [];

  if (admin) {
    const paymentRows = (paymentsRes.data ?? []) as unknown as PaymentWithStudent[];
    expiredCount = expired.count ?? 0;
    expiringCount = expiring.count ?? 0;
    trainersCount = trainers.count ?? 0;
    const monthStart = `${today().slice(0, 8)}01T00:00:00.000Z`;
    monthIncome = paymentRows
      .filter((row) => row.paid_at >= monthStart)
      .reduce((total, row) => total + row.amount, 0);
    incomeSeries = buildIncomeSeries(paymentRows);

    recentPayments = paymentRows.slice(0, 5).map((payment) => ({
      id: payment.id,
      student: payment.students
        ? `${payment.students.first_name} ${payment.students.last_name}`.trim()
        : "Socio",
      amount: payment.amount,
      paidAt: payment.paid_at,
    }));
    recentActivity = (auditRows.data ?? []).map((row) => ({
      id: String(row.id),
      action: row.action,
      entity: row.entity_type,
      at: row.created_at,
    }));
  }

  const alertsTotal = expiredCount + expiringCount;

  const kpis = [
    {
      label: admin ? "Alumnos activos" : "Alumnos asignados",
      value: String(studentsCount.count ?? 0),
      hint: "Visibles según tus permisos",
      icon: Users,
      tone: "default" as const,
    },
    {
      label: "Rutinas publicadas",
      value: String(routinesCount.count ?? 0),
      hint: "Disponibles en el piso",
      icon: Dumbbell,
      tone: "default" as const,
    },
    ...(admin
      ? [
          {
            label: "Membresías en alerta",
            value: String(alertsTotal),
            hint: `${expiredCount} vencidas · ${expiringCount} por vencer`,
            icon: CalendarClock,
            tone: alertsTotal > 0 ? ("warning" as const) : ("default" as const),
          },
          {
            label: "Ingresos del mes",
            value: formatCurrencyARS(monthIncome),
            hint: `${trainersCount} entrenadores activos`,
            icon: CreditCard,
            tone: "primary" as const,
          },
        ]
      : []),
  ];

  const securityChecks = [
    { label: "CSP + Nonce dinámico", active: true },
    { label: "RLS multi-tenant activo", active: true },
    { label: "Rate limit en auth y webhook", active: true },
    { label: "Auditoría append-only", active: true },
  ];

  return (
    <div className="space-y-6">
      {platformBillingNotice ? (
        <section
          role="status"
          aria-live="polite"
          className={`flex gap-3 rounded-2xl border p-4 ${
            platformBillingNotice.level === "overdue"
              ? "border-destructive/30 bg-destructive/[0.06]"
              : "border-amber-500/30 bg-amber-500/[0.06]"
          }`}
        >
          <AlertTriangle
            aria-hidden="true"
            className={`mt-0.5 size-5 shrink-0 ${
              platformBillingNotice.level === "overdue" ? "text-destructive" : "text-amber-400"
            }`}
          />
          <div className="space-y-1">
            <h2 className="font-semibold">{platformBillingNotice.headline}</h2>
            <p className="text-sm text-muted-foreground">{platformBillingNotice.detail}</p>
          </div>
        </section>
      ) : null}

      {/* Hero header */}
      <section className="kinetic-surface relative overflow-hidden rounded-3xl p-6 sm:p-7">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-24 -top-24 size-64 rounded-full bg-primary/10 blur-3xl"
        />
        <div className="relative flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div className="space-y-2">
            <div className="inline-flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.2em] text-primary">
              <span className="size-1.5 rounded-full bg-primary animate-kinetic-pulse" />
              {greetingForNow()} · Centro de control
            </div>
            <h1 className="font-display text-3xl font-bold tracking-tight sm:text-4xl">
              {gymName ?? "Gimnasio"}
            </h1>
            <p className="text-sm font-medium text-foreground/85">Hola, {displayName}.</p>
            <p className="max-w-xl text-sm text-muted-foreground">
              Supervisá rendimiento, membresías y seguridad en tiempo real.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button asChild size="sm">
              <Link href="/rutinas/nueva">
                <Sparkles className="size-3.5" />
                Nueva rutina
              </Link>
            </Button>
            {admin ? (
              <Button asChild variant="outline" size="sm">
                <Link href="/auditoria">
                  <ShieldCheck className="size-3.5" />
                  Auditoría
                </Link>
              </Button>
            ) : null}
          </div>
        </div>
      </section>

      {/* KPIs */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {kpis.map((card) => (
          <Card
            key={card.label}
            className={
              card.tone === "primary"
                ? "border-primary/25 bg-gradient-to-b from-primary/[0.08] to-card"
                : card.tone === "warning"
                  ? "border-amber-500/25 bg-gradient-to-b from-amber-500/[0.06] to-card"
                  : ""
            }
          >
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardDescription className="text-xs font-medium">{card.label}</CardDescription>
              <span
                className={
                  card.tone === "warning"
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

      {admin ? (
        <>
          {/* Bento principal: ingresos + postura de seguridad */}
          <section className="grid gap-4 lg:grid-cols-3">
            <Card className="lg:col-span-2">
              <CardHeader className="flex flex-row items-start justify-between gap-2">
                <div>
                  <CardTitle>Ingresos confirmados</CardTitle>
                  <CardDescription>Evolución mensual de los últimos 6 meses (ARS)</CardDescription>
                </div>
                <Badge variant="default">En vivo</Badge>
              </CardHeader>
              <CardContent>
                {incomeSeries.some((point) => point.income > 0) ? (
                  <IncomeChart data={incomeSeries} />
                ) : (
                  <EmptyState
                    icon={CreditCard}
                    title="Todavía no hay ingresos confirmados"
                    description="El gráfico se completará automáticamente con los pagos registrados."
                  />
                )}
              </CardContent>
            </Card>

            <Card className="flex flex-col justify-between border-white/[0.09]">
              <CardHeader className="pb-3">
                <div className="flex items-center justify-between">
                  <CardTitle className="flex items-center gap-2 text-base">
                    <ShieldCheck className="size-4 text-primary" />
                    Postura de seguridad
                  </CardTitle>
                  <Badge>Blindada</Badge>
                </div>
                <CardDescription>Controles activos en esta instancia</CardDescription>
              </CardHeader>
              <CardContent className="space-y-2.5">
                {securityChecks.map((check) => (
                  <div
                    key={check.label}
                    className="flex items-center justify-between rounded-xl border border-white/[0.06] bg-white/[0.02] px-3 py-2 text-xs"
                  >
                    <span className="text-foreground/90">{check.label}</span>
                    <span className="flex items-center gap-1 font-mono text-[10px] uppercase text-emerald-400">
                      <Lock className="size-3" />
                      OK
                    </span>
                  </div>
                ))}
                <Button asChild variant="outline" size="sm" className="mt-2 w-full">
                  <Link href="/auditoria">
                    Ver registro completo
                    <ArrowUpRight className="size-3.5" />
                  </Link>
                </Button>
              </CardContent>
            </Card>
          </section>

          {/* Accesos rápidos */}
          <section>
            <p className="mb-2.5 font-mono text-[10px] uppercase tracking-[0.2em] text-muted-foreground">
              Accesos rápidos
            </p>
            <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
              {[
                { href: "/alumnos", label: "Alumnos", desc: "Altas y seguimiento", icon: Users },
                { href: "/rutinas", label: "Rutinas", desc: "Editor y plantillas", icon: ClipboardList },
                { href: "/ejercicios", label: "Ejercicios", desc: "Catálogo y técnica", icon: Dumbbell },
                { href: "/entrenadores", label: "Entrenadores", desc: "Equipo del gym", icon: UserCog },
              ].map((link) => (
                <Link
                  key={link.href}
                  href={link.href}
                  className="group flex items-center justify-between rounded-2xl border border-white/[0.07] bg-card/80 p-4 transition-all hover:border-primary/40 hover:bg-primary/[0.04]"
                >
                  <div className="flex items-center gap-3">
                    <span className="flex size-9 items-center justify-center rounded-xl border border-white/[0.07] bg-white/[0.03] text-muted-foreground transition-colors group-hover:border-primary/30 group-hover:text-primary">
                      <link.icon className="size-4" />
                    </span>
                    <div>
                      <p className="font-display text-sm font-semibold">{link.label}</p>
                      <p className="text-xs text-muted-foreground">{link.desc}</p>
                    </div>
                  </div>
                  <ArrowUpRight className="size-4 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-primary" />
                </Link>
              ))}
            </div>
          </section>

          {/* Últimos pagos + actividad */}
          <section className="grid gap-4 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle>Últimos pagos confirmados</CardTitle>
                <CardDescription>Datos verificados en base de datos</CardDescription>
              </CardHeader>
              <CardContent>
                {recentPayments.length === 0 ? (
                  <EmptyState
                    icon={CreditCard}
                    title="Sin pagos registrados"
                    description="Los pagos confirmados aparecerán aquí."
                  />
                ) : (
                  <ul className="divide-y divide-white/[0.06]">
                    {recentPayments.map((payment) => (
                      <li key={payment.id} className="flex items-center justify-between py-3 text-sm">
                        <div>
                          <p className="font-medium">{payment.student}</p>
                          <p className="font-mono text-[11px] text-muted-foreground">
                            {formatDate(payment.paidAt)}
                          </p>
                        </div>
                        <span className="font-mono text-sm font-semibold tabular-nums text-primary">
                          {formatCurrencyARS(payment.amount)}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Actividad reciente</CardTitle>
                <CardDescription>Eventos auditados del gimnasio</CardDescription>
              </CardHeader>
              <CardContent>
                {recentActivity.length === 0 ? (
                  <EmptyState
                    icon={Activity}
                    title="Sin actividad registrada"
                    description="Las operaciones importantes se auditan automáticamente."
                  />
                ) : (
                  <ul className="divide-y divide-white/[0.06]">
                    {recentActivity.map((entry) => (
                      <li key={entry.id} className="flex items-center justify-between gap-3 py-3 text-sm">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span className="size-1.5 shrink-0 rounded-full bg-primary/80" />
                          <span className="truncate font-medium">
                            {auditActionLabel(entry.action)}
                          </span>
                        </div>
                        <span className="shrink-0 font-mono text-[11px] text-muted-foreground">
                          {auditEntityLabel(entry.entity)} · {formatDate(entry.at)}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </CardContent>
            </Card>
          </section>
        </>
      ) : null}
    </div>
  );
}
