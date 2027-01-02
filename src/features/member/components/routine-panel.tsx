"use client";

import { ClipboardList, Dumbbell, Play } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/shared/empty-state";
import type { MemberHomeData } from "@/features/member/queries";
import { formatDate } from "@/lib/utils";

const WEEKDAYS = ["Domingo", "Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado"];
const EXECUTION_LABEL: Record<string, string> = {
  normal: "",
  superset: "Superserie",
  dropset: "Dropset",
  pyramid: "Pirámide",
  tabs: "Tabata",
  amrap: "AMRAP",
  emom: "EMOM",
};

export function RoutinePanel({
  routine,
  hasActiveMembership,
  onStartWorkout,
  onOpenPlan,
}: {
  routine: MemberHomeData["routine"];
  hasActiveMembership: boolean;
  onStartWorkout: () => void;
  onOpenPlan: () => void;
}) {
  if (!routine) {
    return (
      <div className="space-y-4">
        <div className="space-y-1">
          <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-primary">Mi rutina</p>
          <h2 className="font-display text-xl font-bold tracking-tight">Rutinas</h2>
        </div>
        <EmptyState
          icon={ClipboardList}
          title="Todavía no tenés una rutina asignada"
          description="Cuando tu entrenador publique una rutina para vos, vas a verla acá."
        />
        {hasActiveMembership ? (
          <Button className="w-full" onClick={onStartWorkout}>
            <Play className="size-4" />
            Empezar entrenamiento libre
          </Button>
        ) : (
          <Button className="w-full" variant="outline" onClick={onOpenPlan}>
            Ver planes
          </Button>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="space-y-1">
        <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-primary">Mi rutina</p>
        <h2 className="font-display text-xl font-bold tracking-tight">Rutinas</h2>
      </div>

      <Card className="kinetic-surface">
        <CardHeader className="pb-3">
          <div className="flex items-start justify-between gap-2">
            <div>
              <CardTitle className="text-lg">{routine.name}</CardTitle>
              <CardDescription className="text-xs">
                {routine.goal ?? "Plan de entrenamiento"}
                {routine.start_date || routine.end_date
                  ? ` · ${routine.start_date ? formatDate(routine.start_date) : "Sin inicio"} → ${
                      routine.end_date ? formatDate(routine.end_date) : "Sin fin"
                    }`
                  : ""}
              </CardDescription>
            </div>
            <Badge variant="outline">v{routine.version}</Badge>
          </div>
        </CardHeader>
        <CardContent>
          {hasActiveMembership ? (
            <Button className="w-full" onClick={onStartWorkout}>
              <Play className="size-4" />
              Empezar entrenamiento
            </Button>
          ) : (
            <Button className="w-full" variant="outline" onClick={onOpenPlan}>
              Activá tu membresía para entrenar
            </Button>
          )}
        </CardContent>
      </Card>

      {routine.days.map((day) => (
        <Card key={day.id}>
          <CardHeader className="pb-2">
            <div className="flex items-center justify-between gap-2">
              <CardTitle className="text-sm">{day.name}</CardTitle>
              {day.weekday !== null ? (
                <span className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
                  {WEEKDAYS[day.weekday] ?? ""}
                </span>
              ) : null}
            </div>
            {day.muscle_focus ? (
              <CardDescription className="text-xs">{day.muscle_focus}</CardDescription>
            ) : null}
          </CardHeader>
          <CardContent>
            {day.exercises.length ? (
              <ul className="divide-y divide-border/60">
                {day.exercises.map((exercise, index) => (
                  <li key={exercise.id} className="flex items-start justify-between gap-3 py-2.5">
                    <div className="min-w-0 space-y-0.5">
                      <p className="flex items-center gap-2 text-sm font-medium">
                        <span className="font-mono text-[10px] text-muted-foreground">
                          {String(index + 1).padStart(2, "0")}
                        </span>
                        <span className="truncate">{exercise.exercise_name}</span>
                      </p>
                      <p className="font-mono text-[11px] text-muted-foreground">
                        {exercise.sets} × {exercise.reps_target || "—"}
                        {exercise.weight_target ? ` · ${exercise.weight_target} kg` : ""}
                        {exercise.rest_seconds ? ` · ${exercise.rest_seconds}s` : ""}
                        {EXECUTION_LABEL[exercise.execution_type]
                          ? ` · ${EXECUTION_LABEL[exercise.execution_type]}`
                          : ""}
                      </p>
                      {exercise.notes ? (
                        <p className="text-xs text-muted-foreground">{exercise.notes}</p>
                      ) : null}
                    </div>
                    {exercise.primary_muscle ? (
                      <Badge variant="outline" className="shrink-0 text-[10px]">
                        {exercise.primary_muscle}
                      </Badge>
                    ) : null}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="flex items-center gap-2 text-xs text-muted-foreground">
                <Dumbbell className="size-3.5" /> Sin ejercicios cargados en este día.
              </p>
            )}
          </CardContent>
        </Card>
      ))}
    </div>
  );
}
