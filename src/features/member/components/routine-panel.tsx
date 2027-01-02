"use client";

import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { CheckCircle2, Circle, ClipboardList, Dumbbell, Play, Video } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/shared/empty-state";
import { ExerciseMediaDialog } from "@/features/member/components/exercise-media-dialog";
import { getExerciseMediaUrlAction } from "@/features/exercises/actions";
import type { MemberHomeData } from "@/features/member/queries";
import type { MediaType } from "@/types/database";
import { formatDate } from "@/lib/utils";

const WEEKDAYS = ["Domingo", "Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado"];
const EXECUTION_LABEL: Record<string, string> = {
  normal: "",
  superset: "Superserie",
  drop_set: "Dropset",
  timed: "Tiempo",
  circuit: "Circuito",
};

type MediaState = { title: string; path: string; type: MediaType } | null;

function ExerciseMediaThumb({
  title,
  path,
  type,
  onOpen,
}: {
  title: string;
  path: string;
  type: MediaType;
  onOpen: () => void;
}) {
  const [resolved, setResolved] = useState<{ path: string; url: string } | null>(null);
  const isPublicImage = path.startsWith("/imagenes/");
  const url = isPublicImage ? path : resolved?.path === path ? resolved.url : null;

  useEffect(() => {
    if (isPublicImage) return;
    let active = true;
    getExerciseMediaUrlAction(path)
      .then((result) => {
        if (active && result.ok) setResolved({ path, url: result.data.url });
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [path, isPublicImage]);

  return (
    <button
      type="button"
      onClick={onOpen}
      aria-label={`Ver demostración de ${title}`}
      className="relative flex size-14 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-border bg-accent/40 text-primary transition-opacity hover:opacity-80"
    >
      {type === "image" && url ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={url} alt="" className="size-full object-cover" />
      ) : (
        <Video className="size-5" />
      )}
      <span className="absolute inset-x-0 bottom-0 bg-black/70 py-0.5 text-center font-mono text-[8px] uppercase tracking-wider text-white">
        Demo
      </span>
    </button>
  );
}

function storageKey(routineId: string) {
  return `kinetic:routine-done:${routineId}`;
}

const EMPTY_DONE = "{}";

function subscribeDone(callback: () => void) {
  window.addEventListener("storage", callback);
  return () => window.removeEventListener("storage", callback);
}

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
  const routineId = routine?.id ?? "";
  const [media, setMedia] = useState<MediaState>(null);
  const rawDone = useSyncExternalStore(
    subscribeDone,
    () => (routineId ? localStorage.getItem(storageKey(routineId)) ?? EMPTY_DONE : EMPTY_DONE),
    () => EMPTY_DONE,
  );
  const done = useMemo(() => {
    try {
      return JSON.parse(rawDone) as Record<string, boolean>;
    } catch {
      return {};
    }
  }, [rawDone]);

  function toggleDone(id: string) {
    if (!routineId) return;
    const next = { ...done, [id]: !done[id] };
    try {
      localStorage.setItem(storageKey(routineId), JSON.stringify(next));
      window.dispatchEvent(new Event("storage"));
    } catch {
      /* sin almacenamiento */
    }
  }

  const totalCount = useMemo(
    () => routine?.days.reduce((acc, day) => acc + day.exercises.length, 0) ?? 0,
    [routine],
  );
  const doneCount = useMemo(
    () =>
      routine?.days.reduce(
        (acc, day) => acc + day.exercises.filter((exercise) => done[exercise.id]).length,
        0,
      ) ?? 0,
    [routine, done],
  );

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
          {totalCount > 0 ? (
            <p className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
              {doneCount}/{totalCount} ejercicios completados (opcional)
            </p>
          ) : null}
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
                {day.exercises.map((exercise, index) => {
                  const isDone = Boolean(done[exercise.id]);
                  const hasMedia = Boolean(exercise.media_path && exercise.media_type);
                  return (
                    <li key={exercise.id} className="flex items-start gap-2 py-2.5">
                      <button
                        type="button"
                        role="checkbox"
                        aria-checked={isDone}
                        aria-label={`Marcar ${exercise.exercise_name} como hecho`}
                        onClick={() => toggleDone(exercise.id)}
                        className={`mt-0.5 shrink-0 rounded-full transition-colors ${
                          isDone ? "text-primary" : "text-muted-foreground hover:text-foreground"
                        }`}
                      >
                        {isDone ? <CheckCircle2 className="size-5" /> : <Circle className="size-5" />}
                      </button>
                      <div className="min-w-0 flex-1 space-y-0.5">
                        <p className="flex items-center gap-2 text-sm font-medium">
                          <span className="font-mono text-[10px] text-muted-foreground">
                            {String(index + 1).padStart(2, "0")}
                          </span>
                          <span className={`truncate ${isDone ? "text-muted-foreground line-through" : ""}`}>
                            {exercise.exercise_name}
                          </span>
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
                        {hasMedia ? (
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            className="-ml-2 mt-0.5 h-7 px-2 text-[11px] text-primary"
                            onClick={() =>
                              setMedia({
                                title: exercise.exercise_name,
                                path: exercise.media_path!,
                                type: exercise.media_type!,
                              })
                            }
                          >
                            <Video className="size-3.5" />
                            Ver demostración
                          </Button>
                        ) : null}
                      </div>
                      <div className="flex shrink-0 flex-col items-end gap-1.5">
                        {exercise.primary_muscle ? (
                          <Badge variant="outline" className="text-[10px]">
                            {exercise.primary_muscle}
                          </Badge>
                        ) : null}
                        {hasMedia ? (
                          <ExerciseMediaThumb
                            title={exercise.exercise_name}
                            path={exercise.media_path!}
                            type={exercise.media_type!}
                            onOpen={() =>
                              setMedia({
                                title: exercise.exercise_name,
                                path: exercise.media_path!,
                                type: exercise.media_type!,
                              })
                            }
                          />
                        ) : null}
                      </div>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="flex items-center gap-2 text-xs text-muted-foreground">
                <Dumbbell className="size-3.5" /> Sin ejercicios cargados en este día.
              </p>
            )}
          </CardContent>
        </Card>
      ))}

      <ExerciseMediaDialog
        title={media?.title ?? "Demostración"}
        mediaPath={media?.path ?? null}
        mediaType={media?.type ?? null}
        onOpenChange={(open) => {
          if (!open) setMedia(null);
        }}
      />
    </div>
  );
}
