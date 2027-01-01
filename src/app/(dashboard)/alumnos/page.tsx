import Link from "next/link";
import { ChevronLeft, ChevronRight, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { StudentsManager } from "@/features/students/components/students-manager";
import { requireRole } from "@/lib/auth/guards";
import { can } from "@/lib/auth/permissions";
import { createClient } from "@/lib/supabase/server";
import { parsePositiveInt, sanitizeOrValue } from "@/lib/supabase/query";
import type { EntityStatus } from "@/types/database";

export const metadata = { title: "Alumnos" };

const PAGE_SIZE = 20;
const STATUSES: EntityStatus[] = ["active", "inactive", "suspended"];

export default async function StudentsPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; status?: string; page?: string }>;
}) {
  const params = await searchParams;
  const context = await requireRole("admin", "trainer");
  const canWrite = can(context.role, "students:write");
  const canSeePayments = can(context.role, "memberships:manage");
  const q = (params.q ?? "").trim();
  const status = STATUSES.includes(params.status as EntityStatus)
    ? (params.status as EntityStatus)
    : "";
  const page = parsePositiveInt(params.page, 1);
  const supabase = await createClient();

  let query = supabase.from("students").select("*", { count: "exact" }).eq("gym_id", context.gymId);
  const clean = sanitizeOrValue(q);
  if (clean) {
    query = query.or(`first_name.ilike.%${clean}%,last_name.ilike.%${clean}%,dni.ilike.%${clean}%`);
  }
  if (status) query = query.eq("status", status);

  const [{ data: students, count, error }, { data: trainers }, { data: members }] =
    await Promise.all([
      query
        .order("last_name", { ascending: true })
        .order("first_name", { ascending: true })
        .range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1),
      supabase
        .from("trainers")
        .select("id, first_name, last_name")
        .eq("gym_id", context.gymId)
        .order("last_name"),
      supabase
        .from("gym_members")
        .select("user_id, profiles(full_name, email)")
        .eq("gym_id", context.gymId)
        .eq("role", "student")
        .eq("status", "active"),
    ]);
  if (error) throw error;

  // Solo los administradores ven fechas de cobro; los entrenadores no acceden a datos financieros.
  const studentIds = (students ?? []).map((student) => student.id);
  const { data: paymentRows } =
    canSeePayments && studentIds.length
      ? await supabase
          .from("payments")
          .select("student_id, paid_at")
          .in("student_id", studentIds)
          .eq("status", "confirmed")
          .order("paid_at", { ascending: false })
          .limit(studentIds.length * 10)
      : { data: [] };
  const lastPaymentDates: Record<string, string> = {};
  for (const payment of paymentRows ?? []) {
    if (!lastPaymentDates[payment.student_id]) lastPaymentDates[payment.student_id] = payment.paid_at;
  }

  const users = (members ?? []).map((member) => {
    const profile = Array.isArray(member.profiles) ? member.profiles[0] : member.profiles;
    return {
      user_id: member.user_id,
      label: profile?.full_name?.trim() || profile?.email || member.user_id.slice(0, 8),
    };
  });

  const total = count ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const href = (target: number) => {
    const sp = new URLSearchParams();
    if (q) sp.set("q", q);
    if (status) sp.set("status", status);
    if (target > 1) sp.set("page", String(target));
    return `/alumnos${sp.toString() ? `?${sp.toString()}` : ""}`;
  };

  return (
    <div className="space-y-4">
      <form method="GET" className="flex flex-wrap items-center gap-2 rounded-xl border border-border bg-card p-3">
        <div className="relative w-full min-w-0 flex-1 sm:min-w-[200px]">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            name="q"
            defaultValue={q}
            placeholder="Buscar por nombre, apellido o DNI"
            className="pl-9"
            aria-label="Buscar alumnos"
          />
        </div>
        <select
          name="status"
          defaultValue={status}
          aria-label="Filtrar por estado"
          className="h-11 w-full rounded-lg border border-input bg-card px-3 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:w-auto"
        >
          <option value="">Todos los estados</option>
          <option value="active">Activos</option>
          <option value="inactive">Inactivos</option>
          <option value="suspended">Suspendidos</option>
        </select>
        <Button type="submit" variant="secondary" className="flex-1 sm:flex-none">
          Filtrar
        </Button>
        {q || status ? (
          <Button asChild variant="ghost">
            <Link href="/alumnos">Limpiar</Link>
          </Button>
        ) : null}
      </form>

      <StudentsManager
        students={students ?? []}
        trainers={trainers ?? []}
        users={users}
        canWrite={canWrite}
        lastPaymentDates={canSeePayments ? lastPaymentDates : undefined}
      />

      {totalPages > 1 ? (
        <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-muted-foreground">
          <span>
            Página {page} de {totalPages} · {total} alumnos
          </span>
          <div className="flex gap-2">
            <Button asChild variant="outline" size="icon" aria-label="Página anterior">
              {page > 1 ? (
                <Link href={href(page - 1)}>
                  <ChevronLeft />
                </Link>
              ) : (
                <span className="opacity-40">
                  <ChevronLeft />
                </span>
              )}
            </Button>
            <Button asChild variant="outline" size="icon" aria-label="Página siguiente">
              {page < totalPages ? (
                <Link href={href(page + 1)}>
                  <ChevronRight />
                </Link>
              ) : (
                <span className="opacity-40">
                  <ChevronRight />
                </span>
              )}
            </Button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
