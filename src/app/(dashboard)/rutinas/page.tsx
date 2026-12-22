import Link from "next/link";
import { ClipboardList, Plus } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/shared/empty-state";
import { getRoutinesList } from "@/features/routines/queries";
import { requireRole } from "@/lib/auth/guards";
import { can } from "@/lib/auth/permissions";
import { formatDate } from "@/lib/utils";
import type { RoutineStatus } from "@/types/database";

export const metadata = { title: "Rutinas" };

const STATUS_LABEL: Record<RoutineStatus, string> = {
  draft: "Borrador",
  published: "Publicada",
  archived: "Archivada",
};

function statusVariant(status: RoutineStatus): "default" | "outline" | "secondary" {
  if (status === "published") return "default";
  if (status === "archived") return "secondary";
  return "outline";
}

export default async function RoutinesPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string }>;
}) {
  const params = await searchParams;
  const context = await requireRole("admin", "trainer");
  const canWrite = can(context.role, "routines:write:all") || can(context.role, "routines:write:assigned");
  const statusFilter = (["draft", "published", "archived"] as const).includes(
    params.status as RoutineStatus,
  )
    ? (params.status as RoutineStatus)
    : "";

  const all = await getRoutinesList();
  const routines = statusFilter ? all.filter((r) => r.status === statusFilter) : all;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Rutinas</h1>
          <p className="text-sm text-muted-foreground">Diseñá, publicá y versioná los planes de entrenamiento.</p>
        </div>
        {canWrite ? (
          <Button asChild>
            <Link href="/rutinas/nueva">
              <Plus />
              Nueva rutina
            </Link>
          </Button>
        ) : null}
      </div>

      <div className="flex flex-wrap gap-1 border-b border-border">
        {[
          { value: "", label: `Todas (${all.length})` },
          { value: "draft", label: `Borradores (${all.filter((r) => r.status === "draft").length})` },
          { value: "published", label: `Publicadas (${all.filter((r) => r.status === "published").length})` },
          { value: "archived", label: `Archivadas (${all.filter((r) => r.status === "archived").length})` },
        ].map((tab) => (
          <Link
            key={tab.value || "all"}
            href={tab.value ? `/rutinas?status=${tab.value}` : "/rutinas"}
            className={`border-b-2 px-4 py-2.5 text-sm font-medium ${
              statusFilter === tab.value
                ? "border-primary text-primary"
                : "border-transparent text-muted-foreground hover:text-foreground"
            }`}
          >
            {tab.label}
          </Link>
        ))}
      </div>

      {routines.length === 0 ? (
        <EmptyState
          icon={ClipboardList}
          title="No hay rutinas para mostrar"
          description="Creá la primera rutina para asignarla a un alumno o guardarla como plantilla."
        />
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {routines.map((routine) => (
            <Link
              key={routine.id}
              href={`/rutinas/${routine.id}`}
              className="rounded-xl border border-border bg-card p-5 transition-colors hover:border-primary/50"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="font-semibold">{routine.name}</p>
                  <p className="text-xs text-muted-foreground">
                    {routine.student_name ?? (routine.is_template ? "Plantilla" : "Sin alumno")} · v{routine.version}
                  </p>
                </div>
                <Badge variant={statusVariant(routine.status)}>{STATUS_LABEL[routine.status]}</Badge>
              </div>
              <p className="mt-3 text-sm text-muted-foreground">
                {routine.days} días · {routine.exercises} ejercicios · {routine.split_type.replaceAll("_", " ")}
              </p>
              <p className="mt-2 text-xs text-muted-foreground">
                {routine.trainer_name ? `${routine.trainer_name} · ` : ""}
                {routine.published_at
                  ? `Publicada ${formatDate(routine.published_at)}`
                  : `Actualizada ${formatDate(routine.updated_at)}`}
              </p>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
