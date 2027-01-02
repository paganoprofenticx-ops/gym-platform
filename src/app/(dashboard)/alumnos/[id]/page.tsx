import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, CalendarDays, CreditCard, Dumbbell, Ruler } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/shared/empty-state";
import { requireRole } from "@/lib/auth/guards";
import { can } from "@/lib/auth/permissions";
import { createClient } from "@/lib/supabase/server";
import { formatCurrencyARS, formatDate, formatDateTime } from "@/lib/utils";
import { uuidSchema } from "@/lib/validation/common";

export default async function StudentDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  if (!uuidSchema.safeParse(id).success) notFound();
  const context = await requireRole("admin", "trainer");
  const canSeeFinances = can(context.role, "memberships:manage");
  const supabase = await createClient();

  const { data: student } = await supabase.from("students").select("*").eq("id", id).maybeSingle();
  if (!student) notFound();

  const [memberships, payments, routines, sessions, attendances, measurements] = await Promise.all([
    supabase
      .from("memberships")
      .select("id, start_date, end_date, status, plan_id")
      .eq("student_id", id)
      .order("end_date", { ascending: false })
      .limit(5),
    supabase
      .from("payments")
      .select("id, amount, paid_at, method, status")
      .eq("student_id", id)
      .order("paid_at", { ascending: false })
      .limit(8),
    supabase
      .from("routines")
      .select("id, name, status, version, split_type, published_at")
      .eq("student_id", id)
      .order("created_at", { ascending: false }),
    supabase
      .from("workout_sessions")
      .select("id, status, started_at, finished_at, routine_id")
      .eq("student_id", id)
      .order("started_at", { ascending: false })
      .limit(8),
    supabase
      .from("attendance_logs")
      .select("id, checked_in_at, method, status")
      .eq("student_id", id)
      .order("checked_in_at", { ascending: false })
      .limit(8),
    supabase
      .from("body_measurements")
      .select("id, measured_at, weight, height_cm, body_fat_pct, waist_cm")
      .eq("student_id", id)
      .order("measured_at", { ascending: false })
      .limit(5),
  ]);

  const planIds = Array.from(new Set((memberships.data ?? []).map((m) => m.plan_id)));
  const { data: plans } = planIds.length
    ? await supabase.from("membership_plans").select("id, name").in("id", planIds)
    : { data: [] };
  const planNames = new Map((plans ?? []).map((p) => [p.id, p.name]));
  const routineStatusLabel = {
    draft: "Borrador",
    published: "Publicada",
    archived: "Archivada",
  } as const;

  return (
    <div className="space-y-6">
      <div>
        <Button asChild variant="ghost" size="sm" className="mb-2 -ml-2">
          <Link href="/alumnos">
            <ArrowLeft />
            Volver a alumnos
          </Link>
        </Button>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold tracking-tight">
              {student.first_name} {student.last_name}
            </h1>
            <p className="text-sm text-muted-foreground">
              DNI {student.dni} · {student.phone ?? "Sin teléfono"} ·{" "}
              {student.email ?? "Sin correo"}
            </p>
          </div>
          <div className="flex items-center gap-2">
            {can(context.role, "routines:write:all") ||
            can(context.role, "routines:write:assigned") ? (
              <Button asChild size="sm" variant="outline">
                <Link href={`/rutinas/nueva?alumno=${student.id}`}>
                  <Dumbbell /> Asignar rutina
                </Link>
              </Button>
            ) : null}
            {canSeeFinances ? (
              <Button asChild size="sm" variant="outline">
                <Link href={`/membresias?alumno=${student.id}`}>
                  <CreditCard /> Gestionar membresía
                </Link>
              </Button>
            ) : null}
            <Badge variant={student.status === "active" ? "default" : "outline"}>
              {student.status === "active" ? "Activo" : student.status === "inactive" ? "Inactivo" : "Suspendido"}
            </Badge>
          </div>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        {canSeeFinances ? (
          <>
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <CalendarDays className="size-4 text-primary" /> Membresías
            </CardTitle>
            <CardDescription>Historial reciente del socio</CardDescription>
          </CardHeader>
          <CardContent>
            {memberships.data?.length ? (
              <ul className="divide-y divide-border text-sm">
                {memberships.data.map((m) => (
                  <li key={m.id} className="flex items-center justify-between py-2.5">
                    <div>
                      <p className="font-medium">{planNames.get(m.plan_id) ?? "Plan"}</p>
                      <p className="text-xs text-muted-foreground">
                        Inicio {formatDate(m.start_date)} · Vence {formatDate(m.end_date)}
                      </p>
                    </div>
                    <Badge variant={m.status === "active" ? "default" : "outline"}>{m.status}</Badge>
                  </li>
                ))}
              </ul>
            ) : (
              <EmptyState icon={CalendarDays} title="Sin membresías" description="Todavía no se registraron planes para este alumno." />
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <CreditCard className="size-4 text-primary" /> Pagos recientes
            </CardTitle>
            <CardDescription>Últimos movimientos registrados</CardDescription>
          </CardHeader>
          <CardContent>
            {payments.data?.length ? (
              <ul className="divide-y divide-border text-sm">
                {payments.data.map((p) => (
                  <li key={p.id} className="flex items-center justify-between py-2.5">
                    <div>
                      <p className="font-semibold tabular-nums">{formatCurrencyARS(p.amount)}</p>
                      <p className="text-xs text-muted-foreground">
                        Fecha de pago: {formatDateTime(p.paid_at)} · {p.method}
                      </p>
                    </div>
                    <Badge variant={p.status === "confirmed" ? "default" : "outline"}>{p.status}</Badge>
                  </li>
                ))}
              </ul>
            ) : (
              <EmptyState icon={CreditCard} title="Sin pagos" description="No hay pagos registrados para este alumno." />
            )}
          </CardContent>
        </Card>
          </>
        ) : null}

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Dumbbell className="size-4 text-primary" /> Rutinas y sesiones
            </CardTitle>
            <CardDescription>Rutinas asignadas y archivadas, junto con los entrenamientos</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {routines.data?.length ? (
              <ul className="divide-y divide-border text-sm">
                {routines.data.map((r) => (
                  <li key={r.id} className="flex items-center justify-between py-2.5">
                    <Link href={`/rutinas/${r.id}`} className="font-medium hover:underline">
                      {r.name} <span className="text-xs text-muted-foreground">v{r.version}</span>
                    </Link>
                    <Badge variant={r.status === "published" ? "default" : "outline"}>
                      {routineStatusLabel[r.status]}
                    </Badge>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-muted-foreground">Sin rutinas asignadas.</p>
            )}
            <div className="border-t border-border pt-3">
              <p className="text-xs uppercase tracking-wider text-muted-foreground">
                Últimas sesiones ({sessions.data?.length ?? 0})
              </p>
              {sessions.data?.length ? (
                <ul className="mt-2 space-y-1 text-sm">
                  {sessions.data.map((s) => (
                    <li key={s.id} className="flex justify-between">
                      <span>{formatDate(s.started_at)}</span>
                      <Badge variant="outline">{s.status}</Badge>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-2 text-sm text-muted-foreground">Aún no registró entrenamientos.</p>
              )}
            </div>
            <div className="border-t border-border pt-3">
              <p className="text-xs uppercase tracking-wider text-muted-foreground">
                Últimos ingresos ({attendances.data?.length ?? 0})
              </p>
              {attendances.data?.length ? (
                <ul className="mt-2 space-y-1 text-sm">
                  {attendances.data.map((a) => (
                    <li key={a.id} className="flex items-center justify-between gap-2">
                      <span>{formatDateTime(a.checked_in_at)}</span>
                      <Badge variant={a.status === "granted" ? "outline" : "destructive"}>
                        {a.method === "qr" ? "Pase QR" : "Manual"}
                      </Badge>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-2 text-sm text-muted-foreground">Aún no registró ingresos.</p>
              )}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Ruler className="size-4 text-primary" /> Mediciones corporales
            </CardTitle>
            <CardDescription>Evolución registrada</CardDescription>
          </CardHeader>
          <CardContent>
            {measurements.data?.length ? (
              <ul className="divide-y divide-border text-sm">
                {measurements.data.map((m) => (
                  <li key={m.id} className="flex items-center justify-between py-2.5">
                    <span>{formatDate(m.measured_at)}</span>
                    <span className="tabular-nums text-muted-foreground">
                      {m.weight ? `${m.weight} kg` : "—"} · {m.body_fat_pct ? `${m.body_fat_pct}% GC` : "—"}
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <EmptyState icon={Ruler} title="Sin mediciones" description="No se registraron medidas corporales." />
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
