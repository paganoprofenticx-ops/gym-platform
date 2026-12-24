"use client";

import { useCallback, useEffect, useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Check, Dumbbell, Loader2, Play, Plus, Square, Trash2, Video, WifiOff } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { FormField } from "@/components/shared/form-field";
import { ExerciseMediaDialog } from "@/features/member/components/exercise-media-dialog";
import { useOnline } from "@/lib/offline/online";
import { queueWorkout, removePendingWorkout } from "@/lib/offline/db";
import type { OfflineExercise, OfflineSet, OfflineWorkout } from "@/lib/validation/member";
import type { MemberHomeData } from "@/features/member/queries";

const DEVICE_KEY = "kinetic-device-id";

function getDeviceId(): string {
  if (typeof window === "undefined") return "server";
  let id = window.localStorage.getItem(DEVICE_KEY);
  if (!id) {
    id = crypto.randomUUID();
    window.localStorage.setItem(DEVICE_KEY, id);
  }
  return id;
}

function parseOptionalNumber(raw: string, integer: boolean): number | null {
  if (raw.trim() === "") return null;
  const value = Number(raw.replace(",", "."));
  if (!Number.isFinite(value) || value < 0) return null;
  return integer ? Math.round(value) : Math.round(value * 100) / 100;
}

function setFromPosition(position: number, reps: string | null): OfflineSet {
  return {
    set_number: position,
    reps_done: parseOptionalNumber(reps ?? "", true),
    weight: null,
    rpe: null,
    rest_seconds: null,
    completed: false,
    completed_at: null,
    updated_at_client: new Date().toISOString(),
  };
}

export function WorkoutTracker({
  routine,
  exercises,
  pending,
  onQueueChange,
  onSyncNow,
}: {
  routine: MemberHomeData["routine"];
  exercises: MemberHomeData["exercises"];
  pending: number;
  onQueueChange: () => void;
  onSyncNow: () => void;
}) {
  const router = useRouter();
  const online = useOnline();
  const [mode, setMode] = useState<"routine" | "free">(
    routine && routine.days.some((d) => d.exercises.length > 0) ? "routine" : "free",
  );
  const [dayIndex, setDayIndex] = useState(0);
  const [session, setSession] = useState<OfflineWorkout | null>(null);
  const [freeExerciseId, setFreeExerciseId] = useState("");
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const [mediaExerciseId, setMediaExerciseId] = useState<string | null>(null);
  const [saving, startTransition] = useTransition();

  // Cada cambio del entrenamiento activo se persiste en IndexedDB antes de tocar la red.
  useEffect(() => {
    if (!session) return;
    let cancelled = false;
    queueWorkout(session)
      .then(() => {
        if (!cancelled) onQueueChange();
      })
      .catch(() => toast.error("No se pudo guardar el entrenamiento en este dispositivo"));
    return () => {
      cancelled = true;
    };
  }, [session, onQueueChange]);

  const selectedDay = routine?.days[dayIndex];
  const exerciseNames = useMemo(
    () => new Map(exercises.map((item) => [item.id, item.name])),
    [exercises],
  );
  const exerciseMedia = useMemo(
    () => new Map(exercises.map((item) => [item.id, item])),
    [exercises],
  );
  const selectedMedia = mediaExerciseId ? exerciseMedia.get(mediaExerciseId) : null;

  const startSession = useCallback(() => {
    const now = new Date().toISOString();
    let sessionExercises: OfflineExercise[] = [];

    if (mode === "routine" && selectedDay) {
      sessionExercises = selectedDay.exercises.map((ex, index) => ({
        position: index + 1,
        exercise_id: ex.exercise_id,
        routine_exercise_id: ex.id,
        notes: ex.notes,
        sets: Array.from({ length: ex.sets }, (_, i) => setFromPosition(i + 1, ex.reps_target)),
      }));
    }

    setSession({
      client_uuid: crypto.randomUUID(),
      routine_id: mode === "routine" ? (routine?.id ?? null) : null,
      routine_version: mode === "routine" ? (routine?.version ?? null) : null,
      status: "in_progress",
      started_at: now,
      finished_at: null,
      notes: null,
      device_id: getDeviceId(),
      exercises: sessionExercises,
    });
  }, [mode, routine, selectedDay]);

  function updateSet(
    position: number,
    setNumber: number,
    patch: Partial<OfflineSet>,
  ) {
    setSession((current) => {
      if (!current) return current;
      return {
        ...current,
        exercises: current.exercises.map((exercise) =>
          exercise.position !== position
            ? exercise
            : {
                ...exercise,
                sets: exercise.sets.map((set) =>
                  set.set_number !== setNumber
                    ? set
                    : { ...set, ...patch, updated_at_client: new Date().toISOString() },
                ),
              },
        ),
      };
    });
  }

  function addFreeExercise() {
    if (!freeExerciseId) return;
    setSession((current) => {
      if (!current) return current;
      if (current.exercises.some((ex) => ex.exercise_id === freeExerciseId)) {
        toast.error("Ese ejercicio ya está en la sesión");
        return current;
      }
      return {
        ...current,
        exercises: [
          ...current.exercises,
          {
            position: current.exercises.length + 1,
            exercise_id: freeExerciseId,
            routine_exercise_id: null,
            notes: null,
            sets: [setFromPosition(1, null)],
          },
        ],
      };
    });
    setFreeExerciseId("");
  }

  function addSet(position: number) {
    setSession((current) => {
      if (!current) return current;
      return {
        ...current,
        exercises: current.exercises.map((exercise) =>
          exercise.position !== position
            ? exercise
            : {
                ...exercise,
                sets: [
                  ...exercise.sets,
                  setFromPosition(exercise.sets.length + 1, exercise.sets.at(-1)?.reps_done?.toString() ?? null),
                ],
              },
        ),
      };
    });
  }

  function finishSession() {
    if (!session) return;
    if (session.exercises.length === 0) {
      toast.error("Agregá al menos un ejercicio antes de finalizar");
      return;
    }
    const finished: OfflineWorkout = {
      ...session,
      status: "completed",
      finished_at: new Date().toISOString(),
    };
    startTransition(async () => {
      try {
        await queueWorkout(finished);
        onQueueChange();
        setSession(null);
        if (online) {
          onSyncNow();
        } else {
          toast.success("Entrenamiento guardado offline", {
            description: "Se sincronizará automáticamente al recuperar la conexión.",
          });
        }
        router.refresh();
      } catch {
        toast.error("No se pudo guardar el entrenamiento");
      }
    });
  }

  async function discardSession(): Promise<{ ok: boolean; error?: { message: string } }> {
    if (!session) return { ok: true };
    try {
      await removePendingWorkout(session.client_uuid);
      setSession(null);
      onQueueChange();
      return { ok: true };
    } catch {
      return { ok: false, error: { message: "No se pudo descartar el entrenamiento" } };
    }
  }

  const completedSets =
    session?.exercises.reduce(
      (total, ex) => total + ex.sets.filter((set) => set.completed).length,
      0,
    ) ?? 0;
  const totalSets =
    session?.exercises.reduce((total, ex) => total + ex.sets.length, 0) ?? 0;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h2 className="text-lg font-bold tracking-tight">Entrenar</h2>
          <p className="text-xs text-muted-foreground">
            Registrá series aunque no tengas señal; se sincronizan solos.
          </p>
        </div>
        {!online ? (
          <Badge variant="outline" className="gap-1 border-amber-500/40 text-amber-400">
            <WifiOff className="size-3" />
            Offline
          </Badge>
        ) : null}
      </div>

      {!session ? (
        <>
          {routine ? (
            <Card>
              <CardHeader className="pb-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <CardTitle className="text-base">{routine.name}</CardTitle>
                    <CardDescription>
                      {routine.goal ?? "Rutina asignada"} · v{routine.version}
                    </CardDescription>
                  </div>
                  <Dumbbell className="size-5 text-primary" />
                </div>
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="flex gap-2">
                  <Button
                    size="sm"
                    variant={mode === "routine" ? "default" : "outline"}
                    onClick={() => setMode("routine")}
                    disabled={!routine.days.some((d) => d.exercises.length > 0)}
                  >
                    Mi rutina
                  </Button>
                  <Button
                    size="sm"
                    variant={mode === "free" ? "default" : "outline"}
                    onClick={() => setMode("free")}
                  >
                    Libre
                  </Button>
                </div>

                {mode === "routine" ? (
                  <>
                    {routine.days.length > 0 ? (
                      <div className="flex gap-2 overflow-x-auto pb-1">
                        {routine.days.map((day, index) => (
                          <Button
                            key={day.id}
                            size="sm"
                            variant={index === dayIndex ? "secondary" : "outline"}
                            onClick={() => setDayIndex(index)}
                            className="shrink-0"
                          >
                            {day.name}
                          </Button>
                        ))}
                      </div>
                    ) : null}
                    {selectedDay ? (
                      <ul className="space-y-1.5 text-sm">
                        {selectedDay.exercises.length ? (
                          selectedDay.exercises.map((ex) => (
                            <li key={ex.id} className="flex justify-between gap-2 rounded-lg bg-accent/40 px-3 py-2">
                              <span className="font-medium">{ex.exercise_name}</span>
                              <span className="shrink-0 text-xs text-muted-foreground">
                                {ex.sets} × {ex.reps_target ?? "libre"}
                              </span>
                            </li>
                          ))
                        ) : (
                          <li className="text-xs text-muted-foreground">
                            Este día no tiene ejercicios asignados.
                          </li>
                        )}
                      </ul>
                    ) : null}
                  </>
                ) : (
                  <p className="text-sm text-muted-foreground">
                    Armá tu sesión eligiendo ejercicios del gimnasio.
                  </p>
                )}

                <Button className="w-full" onClick={startSession}>
                  <Play />
                  Empezar entrenamiento
                </Button>
              </CardContent>
            </Card>
          ) : (
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Entrenamiento libre</CardTitle>
                <CardDescription>Todavía no tenés una rutina publicada.</CardDescription>
              </CardHeader>
              <CardContent>
                <Button className="w-full" onClick={startSession}>
                  <Play />
                  Empezar entrenamiento
                </Button>
              </CardContent>
            </Card>
          )}
        </>
      ) : (
        <div className="space-y-4">
          <Card className="border-primary/30">
            <CardContent className="flex items-center justify-between gap-2 pt-4">
              <div>
                <p className="text-sm font-semibold">
                  {mode === "routine" ? (selectedDay?.name ?? routine?.name) : "Entrenamiento libre"}
                </p>
                <p className="text-xs text-muted-foreground">
                  {completedSets}/{totalSets} series hechas · guardado local
                </p>
              </div>
              <div className="flex gap-2">
                <Button size="sm" variant="ghost" onClick={() => setConfirmDiscard(true)} disabled={saving}>
                  <Trash2 />
                </Button>
                <Button size="sm" onClick={finishSession} disabled={saving}>
                  {saving ? <Loader2 className="animate-spin" /> : <Square />}
                  Finalizar
                </Button>
              </div>
            </CardContent>
          </Card>

          {session.exercises.map((exercise) => (
            <Card key={exercise.position}>
              <CardHeader className="flex-row items-center justify-between gap-2 pb-2">
                <CardTitle className="text-sm">
                  {exerciseNames.get(exercise.exercise_id) ?? "Ejercicio"}
                </CardTitle>
                {exerciseMedia.get(exercise.exercise_id)?.media_path ? (
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => setMediaExerciseId(exercise.exercise_id)}
                  >
                    <Video />
                    Ver demo
                  </Button>
                ) : null}
              </CardHeader>
              <CardContent className="space-y-2">
                <div className="grid grid-cols-[28px_1fr_1fr_58px_36px] items-center gap-1.5 text-[11px] uppercase tracking-wider text-muted-foreground">
                  <span>#</span>
                  <span>Reps</span>
                  <span>Kg</span>
                  <span>RPE</span>
                  <span className="text-center">Hecha</span>
                </div>
                {exercise.sets.map((set) => (
                  <div
                    key={set.set_number}
                    className="grid grid-cols-[28px_1fr_1fr_58px_36px] items-center gap-1.5"
                  >
                    <span className="text-sm font-medium tabular-nums">{set.set_number}</span>
                    <Input
                      inputMode="numeric"
                      aria-label={`Repeticiones serie ${set.set_number}`}
                      value={set.reps_done ?? ""}
                      onChange={(e) =>
                        updateSet(exercise.position, set.set_number, {
                          reps_done: parseOptionalNumber(e.target.value, true),
                        })
                      }
                      className="h-9 px-2 text-sm"
                      placeholder="10"
                    />
                    <Input
                      inputMode="decimal"
                      aria-label={`Peso serie ${set.set_number}`}
                      value={set.weight ?? ""}
                      onChange={(e) =>
                        updateSet(exercise.position, set.set_number, {
                          weight: parseOptionalNumber(e.target.value, false),
                        })
                      }
                      className="h-9 px-2 text-sm"
                      placeholder="kg"
                    />
                    <Input
                      inputMode="numeric"
                      aria-label={`RPE serie ${set.set_number}`}
                      value={set.rpe ?? ""}
                      onChange={(e) => {
                        const value = parseOptionalNumber(e.target.value, true);
                        updateSet(exercise.position, set.set_number, {
                          rpe: value !== null && value >= 1 && value <= 10 ? value : null,
                        });
                      }}
                      className="h-9 px-2 text-sm"
                      placeholder="1-10"
                    />
                    <Button
                      size="icon"
                      variant={set.completed ? "default" : "outline"}
                      className="size-9"
                      aria-label={`Marcar serie ${set.set_number} como hecha`}
                      onClick={() =>
                        updateSet(exercise.position, set.set_number, {
                          completed: !set.completed,
                          completed_at: !set.completed ? new Date().toISOString() : null,
                        })
                      }
                    >
                      <Check className="size-4" />
                    </Button>
                  </div>
                ))}
                <Button
                  size="sm"
                  variant="ghost"
                  className="w-full"
                  onClick={() => addSet(exercise.position)}
                >
                  <Plus />
                  Agregar serie
                </Button>
              </CardContent>
            </Card>
          ))}

          <Card>
            <CardContent className="space-y-3 pt-4">
              <FormField label="Agregar ejercicio" htmlFor="free_exercise">
                <div className="flex gap-2">
                  <select
                    id="free_exercise"
                    value={freeExerciseId}
                    onChange={(e) => setFreeExerciseId(e.target.value)}
                    className="h-10 flex-1 rounded-lg border border-input bg-card px-2 text-sm text-foreground"
                  >
                    <option value="">Elegí un ejercicio…</option>
                    {exercises.map((ex) => (
                      <option key={ex.id} value={ex.id}>
                        {ex.name}
                      </option>
                    ))}
                  </select>
                  <Button type="button" variant="outline" onClick={addFreeExercise} disabled={!freeExerciseId}>
                    <Plus />
                  </Button>
                </div>
              </FormField>
              <FormField label="Notas de la sesión" htmlFor="session_notes">
                <Input
                  id="session_notes"
                  value={session.notes ?? ""}
                  onChange={(e) => setSession((current) => (current ? { ...current, notes: e.target.value || null } : current))}
                  placeholder="Cómo te sentiste, cargas, observaciones…"
                />
              </FormField>
              {pending > 0 ? (
                <p className="text-xs text-muted-foreground">
                  {pending} entrenamiento{pending === 1 ? "" : "s"} en la cola de sincronización.
                </p>
              ) : null}
            </CardContent>
          </Card>
        </div>
      )}

      <ExerciseMediaDialog
        title={selectedMedia?.name ?? "Demostración"}
        mediaPath={selectedMedia?.media_path ?? null}
        mediaType={selectedMedia?.media_type ?? null}
        onOpenChange={(open) => {
          if (!open) setMediaExerciseId(null);
        }}
      />

      <ConfirmDialog
        open={confirmDiscard}
        onOpenChange={setConfirmDiscard}
        title="Descartar entrenamiento"
        description="Se eliminará de este dispositivo y no se sincronizará."
        confirmLabel="Descartar"
        action={discardSession}
      />
    </div>
  );
}
