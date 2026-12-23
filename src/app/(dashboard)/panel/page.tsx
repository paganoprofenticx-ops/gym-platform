import Link from "next/link";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/shared/empty-state";
import { IncomeChart, type IncomePoint } from "@/features/dashboard/components/income-chart";
import { Activity, CalendarClock, CreditCard, Dumbbell, Users, ArrowUpRight } from "lucide-react";
import { requireRole } from "@/lib/auth/guards";
import { isAdminRole } from "@/lib/auth/permissions";
import { createClient } from "@/lib/supabase/server";
import { formatCurrencyARS, formatDate } from "@/lib/utils";

export const metadata = { title: "Panel" };

const TZ = "America/Argentina/Buenos_Aires";
const today = () => new Date().toISOString().slice(0, 10);
const inDays = (days: number) =>
  new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10);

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
    points.push({ key, label: monthLabel.format(date), income: Math.round((totals.get(key) ?? 0) * 100) / 100 });
  }
  return points;
}

export default async function PanelPage() {
  const context = await requireRole("admin", "trainer");
  const supabase = await createClient();

  const [{ data: gym }, studentsCount, routinesCount] = await Promise.all([
    supabase.from("gyms").select("name").eq("id", context.gymId).maybeSingle(),
    supabase
      .from("students")
      .select("id", { count: "exact", head: true })
      .eq("status", "active"),
    supabase
      .from("routines")
      .select("id", { count: "exact", head: true })
      .eq("status", "published"),
  ]);

  let extraCards: { label: string; value: string; hint: string }[] = [];
  let incomeSeries: IncomePoint[] = [];
  let recentPayments: { id: string; student: string; amount: number; paidAt: string }[] = [];
  let recentActivity: { id: string; action: string; entity: string; at: string }[] = [];

  if (isAdminRole(context.role)) {
    const sixMonthsAgo = new Date();
    sixMonthsAgo.setMonth(sixMonthsAgo.getMonth() - 5, 1);
    const [expired, expiring, trainers, payments, incomeRows, paymentRows, auditRows] = await Promise.all([
      supabase
        .from("memberships")
        .select("id", { count: "exact", head: true })
        .eq("status", "active")
        .lt("end_date", today()),
      supabase
        .from("memberships")
        .select("id", { count: "exact", head: true })
        .eq("status", "active")
        .gte("end_date", today())
        .lte("end_date", inDays(7)),
      supabase
        .from("trainers")
        .select("id", { count: "exact", head: true })
        .eq("status", "active"),
      supabase
        .from("payments")
        .select("amount, paid_at")
        .eq("status", "confirmed")
        .gte("paid_at", `${today().slice(0, 8)}01T00:00:00.000Z`),
      supabase
        .from("payments")
        .select("amount, paid_at")
        .eq("status", "confirmed")
        .gte("paid_at", sixMonthsAgo.toISOString()),
      supabase
        .from("payments")
        .select("id, student_id, amount, paid_at")
        .eq("status", "confirmed")
        .order("paid_at", { ascending: false })
        .limit(5),
      supabase
        .from("audit_logs")
        .select("id, action, entity_type, created_at")
        .order("created_at", { ascending: false })
        .limit(5),
    ]);

    const studentIds = Array.from(
      new Set((paymentRows.data ?? []).map((payment) => payment.student_id)),
    );
    const studentRows = studentIds.length
      ? await supabase.from("students").select("id, first_name, last_name").in("id", studentIds)
      : { data: [] };
    const studentNames = new Map(
      (studentRows.data ?? []).map((s) => [s.id, `${s.first_name} ${s.last_name}`]),
    );

    recentPayments = (paymentRows.data ?? []).map((payment) => ({
      id: payment.id,
      student: studentNames.get(payment.student_id) ?? "Socio",
      amount: payment.amount,
      paidAt: payment.paid_at,
    }));
    recentActivity = (auditRows.data ?? []).map((row) => ({
      id: String(row.id),
      action: row.action,
      entity: row.entity_type,
      at: row.created_at,
    }));

    const monthIncome = (payments.data ?? []).reduce((total, row) => total + row.amount, 0);
    incomeSeries = buildIncomeSeries(incomeRows.data ?? []);
    extraCards = [
      { label: "Membresías vencidas", value: String(expired.count ?? 0), hint: "Requieren renovación" },
      { label: "Próximas a vencer (7 días)", value: String(expiring.count ?? 0), hint: "Alertas activas" },
      { label: "Entrenadores activos", value: String(trainers.count ?? 0), hint: "Equipo del gimnasio" },
      { label: "Ingresos del mes", value: formatCurrencyARS(monthIncome), hint: "Pagos confirmados" },
    ];
  }

  const cards = [
    {
      label: isAdminRole(context.role) ? "Alumnos activos" : "Alumnos asignados",
      value: String(studentsCount.count ?? 0),
      hint: "Visibles según tus permisos",
      icon: Users,
    },
    {
      label: "Rutinas publicadas",
      value: String(routinesCount.count ?? 0),
      hint: "Disponibles para entrenar",
      icon: Dumbbell,
    },
    ...extraCards.map((card) => ({
      ...card,
      icon: card.label.includes("venc") ? CalendarClock : CreditCard,
    })),
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xs uppercase tracking-widest text-primary">Espacio de gestión</p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight">{gym?.name ?? "Gimnasio"}</h1>
        </div>
        <Badge variant="outline">Infraestructura lista</Badge>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {cards.map((card) => (
          <Card key={card.label}>
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardDescription>{card.label}</CardDescription>
              <card.icon className="size-4 text-primary" />
            </CardHeader>
            <CardContent>
              <p className="text-2xl font-bold tabular-nums">{card.value}</p>
              <p className="mt-1 text-xs text-muted-foreground">{card.hint}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      {isAdminRole(context.role) ? (
        <>
          <Card>
            <CardHeader>
              <CardTitle>Ingresos confirmados (últimos 6 meses)</CardTitle>
              <CardDescription>Evolución mensual en pesos argentinos</CardDescription>
            </CardHeader>
            <CardContent>
              {incomeSeries.some((point) => point.income > 0) ? (
                <IncomeChart data={incomeSeries} />
              ) : (
                <EmptyState
                  icon={CreditCard}
                  title="Todavía no hay ingresos confirmados"
                  description="El gráfico se completará con los pagos registrados."
                />
              )}
            </CardContent>
          </Card>

          <div>
            <p className="mb-2 text-xs uppercase tracking-wider text-muted-foreground">Accesos rápidos</p>
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
              {[
                { href: "/alumnos", label: "Alumnos" },
                { href: "/rutinas", label: "Rutinas" },
                { href: "/ejercicios", label: "Ejercicios" },
                { href: "/usuarios", label: "Usuarios" },
              ].map((link) => (
                <Link
                  key={link.href}
                  href={link.href}
                  className="flex items-center justify-between rounded-lg border border-border bg-card px-4 py-3 text-sm font-medium transition-colors hover:border-primary/50 hover:text-primary"
                >
                  {link.label}
                  <ArrowUpRight className="size-4 text-muted-foreground" />
                </Link>
              ))}
            </div>
          </div>

        <div className="grid gap-4 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle>Últimos pagos confirmados</CardTitle>
              <CardDescription>Datos reales de la base de datos</CardDescription>
            </CardHeader>
            <CardContent>
              {recentPayments.length === 0 ? (
                <EmptyState
                  icon={CreditCard}
                  title="Sin pagos registrados"
                  description="Los pagos confirmados aparecerán aquí."
                />
              ) : (
                <ul className="divide-y divide-border">
                  {recentPayments.map((payment) => (
                    <li key={payment.id} className="flex items-center justify-between py-3 text-sm">
                      <div>
                        <p className="font-medium">{payment.student}</p>
                        <p className="text-xs text-muted-foreground">{formatDate(payment.paidAt)}</p>
                      </div>
                      <span className="font-semibold tabular-nums text-primary">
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
              <CardDescription>Registro de auditoría del gimnasio</CardDescription>
            </CardHeader>
            <CardContent>
              {recentActivity.length === 0 ? (
                <EmptyState
                  icon={Activity}
                  title="Sin actividad registrada"
                  description="Las operaciones importantes se auditan automáticamente."
                />
              ) : (
                <ul className="divide-y divide-border">
                  {recentActivity.map((entry) => (
                    <li key={entry.id} className="flex items-center justify-between py-3 text-sm">
                      <span className="font-medium">{entry.action}</span>
                      <span className="text-xs text-muted-foreground">
                        {entry.entity} · {formatDate(entry.at)}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        </div>
        </>
      ) : null}
    </div>
  );
}
