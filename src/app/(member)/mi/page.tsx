import { CalendarDays, Dumbbell, ShieldCheck } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/shared/empty-state";
import { requireRole } from "@/lib/auth/guards";
import { createClient } from "@/lib/supabase/server";
import { formatDate } from "@/lib/utils";

export const metadata = { title: "Mi espacio" };

export default async function MemberHomePage() {
  const context = await requireRole("student");
  const supabase = await createClient();

  const [{ data: student }, { data: routine }, { data: membership }] = await Promise.all([
    supabase
      .from("students")
      .select("first_name, last_name, status")
      .eq("user_id", context.userId)
      .maybeSingle(),
    supabase
      .from("routines")
      .select("name, goal, start_date, end_date, published_at")
      .eq("status", "published")
      .order("published_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
    supabase
      .from("memberships")
      .select("end_date, status")
      .eq("status", "active")
      .order("end_date", { ascending: false })
      .limit(1)
      .maybeSingle(),
  ]);

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <p className="text-xs uppercase tracking-widest text-primary">Mi espacio</p>
        <h1 className="text-2xl font-bold tracking-tight">
          Hola, {student?.first_name ?? "atleta"}
        </h1>
        <p className="text-sm text-muted-foreground">Todo listo para tu próximo entrenamiento.</p>
      </div>

      <Card>
        <CardHeader className="flex flex-row items-start justify-between">
          <div>
            <CardTitle>Rutina asignada</CardTitle>
            <CardDescription>Tu última rutina publicada</CardDescription>
          </div>
          <Dumbbell className="size-5 text-primary" />
        </CardHeader>
        <CardContent>
          {routine ? (
            <div className="space-y-2">
              <p className="text-lg font-semibold">{routine.name}</p>
              {routine.goal ? <p className="text-sm text-muted-foreground">{routine.goal}</p> : null}
              {routine.start_date || routine.end_date ? (
                <p className="flex items-center gap-2 text-xs text-muted-foreground">
                  <CalendarDays className="size-3.5" />
                  {routine.start_date ? formatDate(routine.start_date) : "Sin inicio"}
                  {" → "}
                  {routine.end_date ? formatDate(routine.end_date) : "Sin fin"}
                </p>
              ) : null}
            </div>
          ) : (
            <EmptyState
              icon={Dumbbell}
              title="Todavía no tenés una rutina publicada"
              description="Cuando tu entrenador publique una rutina, va a aparecer aquí."
            />
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex flex-row items-start justify-between">
          <div>
            <CardTitle>Membresía</CardTitle>
            <CardDescription>Estado de tu plan actual</CardDescription>
          </div>
          <ShieldCheck className="size-5 text-primary" />
        </CardHeader>
        <CardContent>
          {membership ? (
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium">Vencimiento</p>
                <p className="text-lg font-semibold tabular-nums">{formatDate(membership.end_date)}</p>
              </div>
              <Badge>Activa</Badge>
            </div>
          ) : (
            <EmptyState
              icon={ShieldCheck}
              title="Sin membresía activa"
              description="Comunicate con el gimnasio para conocer los planes disponibles."
            />
          )}
        </CardContent>
      </Card>
    </div>
  );
}
