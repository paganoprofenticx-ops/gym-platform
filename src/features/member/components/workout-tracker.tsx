"use client";

import { useCallback, useEffect, useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  Check,
  Clock,
  Copy,
  Dumbbell,
  Flame,
  Loader2,
  Minus,
  Play,
  Plus,
  Square,
  Trash2,
  Trophy,
  Video,
  WifiOff,
  Zap,
} from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { FormField } from "@/components/shared/form-field";
import { ExerciseMediaDialog } from "@/features/member/components/exercise-media-dialog";
import { RestTimer } from "@/features/member/components/rest-timer";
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

/** Fórmula Epley para 1RM estimado en tiempo real. */
function estimateOneRepMax(weight: number | null, reps: number | null): number {
  if (!weight || !reps || weight <= 0 || reps <= 0) return 0;
  if (reps === 1) return Math.round(weight * 10) / 10;
  return Math.round(weight * (1 + reps / 30) * 10) / 10;
}

function formatDuration(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${mins}:${secs.toString().padStart(2, "0")}`;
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

type SessionSummary = {
  title: string;
  durationSec: number;
  completedSets: number;
  totalSets: number;
  volumeKg: number;
  exercisesCount: number;
  bestEstimated1RM: number;
  offline: boolean;
};

export function WorkoutTracker({
  routine,
  exercises,
  pending,
  hasActiveMembership,
  onQueueChange,
  onSyncNow,
}: {
  routine: MemberHomeData["routine"];
  exercises: MemberHomeData["exercises"];
  pending: number;
  hasActiveMembership: boolean;
  onQueueChange: () => void;
  onSyncNow: () => void;
}) {
  const router = useRouter();
  const online = useOnline();
  const [mode, setMode] = useState<"routine" | "free">(
    routine && routine.days.some((d) => d.exercises.length > 0)
      ? "routine"
      : hasActiveMembership
        ? "free"
        : "routine",
  );
  const [dayIndex, setDayIndex] = useState(0);
  const [session, setSession] = useState<OfflineWorkout | null>(null);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [restState, setRestState] = useState<{ seconds: number; key: number } | null>(null);
  const [summary, setSummary] = useState<SessionSummary | null>(null);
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

  // Cronómetro de sesión en vivo
  useEffect(() => {
    if (!session) return;
    const startedMs = new Date(session.started_at).getTime();
    const tick = () => setElapsedSec(Math.max(0, Math.floor((Date.now() - startedMs) / 1000)));
    const first = window.setTimeout(tick, 0);
    const id = window.setInterval(tick, 1000);
    return () => {
      window.clearTimeout(first);
      window.clearInterval(id);
    };
  }, [session]);

  const selectedDay = routine?.days[dayIndex];
  const exerciseNames = useMemo(
    () => new Map(exercises.map((item) => [item.id, item.name])),
    [exercises],
  );
  const exerciseMedia = useMemo(
    () => new Map(exercises.map((item) => [item.id, item])),
    [exercises],
  );
  const restByRoutineExercise = useMemo(() => {
    const map = new Map<string, number>();
    for (const day of routine?.days ?? []) {
      for (const ex of day.exercises) {
        map.set(ex.id, ex.rest_seconds || 90);
      }
    }
    return map;
  }, [routine]);

  const selectedMedia = mediaExerciseId ? exerciseMedia.get(mediaExerciseId) : null;

  const startSession = useCallback(() => {
    if (!hasActiveMembership) {
      toast.error("Necesitás una membresía activa para entrenar");
      return;
    }
    setSummary(null);
    setRestState(null);
    setElapsedSec(0);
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
  }, [hasActiveMembership, mode, routine, selectedDay]);

  function updateSet(
    position: number,
    setNumber: number,
    patch: Partial<OfflineSet>,
    autoRestSeconds?: number,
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

    if (patch.completed === true) {
      if ("vibrate" in navigator) navigator.vibrate(25);
      setRestState((prev) => ({ seconds: autoRestSeconds ?? 90, key: (prev?.key ?? 0) + 1 }));
    }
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
        exercises: current.exercises.map((exercise) => {
          if (exercise.position !== position) return exercise;
          const prev = exercise.sets.at(-1);
          return {
            ...exercise,
            sets: [
              ...exercise.sets,
              {
                ...setFromPosition(exercise.sets.length + 1, prev?.reps_done?.toString() ?? null),
                weight: prev?.weight ?? null,
              },
            ],
          };
        }),
      };
    });
  }

  const completedSets =
    session?.exercises.reduce(
      (total, ex) => total + ex.sets.filter((set) => set.completed).length,
      0,
    ) ?? 0;
  const totalSets =
    session?.exercises.reduce((total, ex) => total + ex.sets.length, 0) ?? 0;
  const liveVolume = useMemo(() => {
    if (!session) return 0;
    const total = session.exercises.reduce(
      (acc, ex) =>
        acc +
        ex.sets.reduce(
          (setAcc, s) => setAcc + (s.completed ? (s.reps_done ?? 0) * (s.weight ?? 0) : 0),
          0,
        ),
      0,
    );
    return Math.round(total);
  }, [session]);

  const bestSession1RM = useMemo(() => {
    if (!session) return 0;
    let best = 0;
    for (const ex of session.exercises) {
      for (const s of ex.sets) {
        if (!s.completed) continue;
        const est = estimateOneRepMax(s.weight, s.reps_done);
        if (est > best) best = est;
      }
    }
    return best;
  }, [session]);

  const progressPct = totalSets > 0 ? Math.round((completedSets / totalSets) * 100) : 0;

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
    const nextSummary: SessionSummary = {
      title: mode === "routine" ? (selectedDay?.name ?? routine?.name ?? "Entrenamiento") : "Entrenamiento libre",
      durationSec: elapsedSec,
      completedSets,
      totalSets,
      volumeKg: liveVolume,
      exercisesCount: session.exercises.length,
      bestEstimated1RM: bestSession1RM,
      offline: !online,
    };

    startTransition(async () => {
      try {
        await queueWorkout(finished);
        onQueueChange();
        setSession(null);
        setRestState(null);
        setSummary(nextSummary);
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
      setRestState(null);
      onQueueChange();
      return { ok: true };
    } catch {
      return { ok: false, error: { message: "No se pudo descartar el entrenamiento" } };
    }
  }

  async function copySummary() {
    if (!summary) return;
    const text = [
      `KINETIC · ${summary.title}`,
      `Duración: ${formatDuration(summary.durationSec)}`,
      `Series: ${summary.completedSets}/${summary.totalSets}`,
      `Volumen: ${summary.volumeKg.toLocaleString("es-AR")} kg`,
      summary.bestEstimated1RM > 0 ? `1RM estimado máx: ${summary.bestEstimated1RM} kg` : null,
    ]
      .filter(Boolean)
      .join("\n");
    try {
      await navigator.clipboard.writeText(text);
      toast.success("Resumen copiado para compartir");
    } catch {
      toast.error("No se pudo copiar el resumen");
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h2 className="font-display text-lg font-bold tracking-tight">Entrenar</h2>
          <p className="text-xs text-muted-foreground">
            Modo HUD en vivo con descanso automático y guardado offline.
          </p>
        </div>
        {!online ? (
          <Badge variant="outline" className="gap-1 border-amber-500/40 text-amber-400">
            <WifiOff className="size-3" />
            Offline
          </Badge>
        ) : null}
      </div>

      {/* Pantalla resumen post-entreno */}
      {summary && !session ? (
        <Card className="kinetic-glow-ring overflow-hidden border-primary/35 bg-gradient-to-b from-primary/[0.1] to-card animate-kinetic-rise">
          <CardHeader className="pb-3 text-center">
            <div className="mx-auto flex size-12 items-center justify-center rounded-2xl bg-primary text-primary-foreground shadow-[0_0_24px_rgba(196,255,62,0.5)]">
              <Trophy className="size-6" />
            </div>
            <CardTitle className="mt-2 font-display text-xl">¡Sesión completada!</CardTitle>
            <CardDescription>
              {summary.title} · {summary.offline ? "Guardada en este dispositivo" : "Sincronizando"}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-2 gap-2.5">
              <div className="rounded-xl border border-white/[0.08] bg-black/25 p-3 text-center">
                <p className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
                  Volumen total
                </p>
                <p className="mt-1 font-mono text-xl font-bold text-primary tabular-nums">
                  {summary.volumeKg.toLocaleString("es-AR")} kg
                </p>
              </div>
              <div className="rounded-xl border border-white/[0.08] bg-black/25 p-3 text-center">
                <p className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
                  Duración
                </p>
                <p className="mt-1 font-mono text-xl font-bold tabular-nums">
                  {formatDuration(summary.durationSec)}
                </p>
              </div>
              <div className="rounded-xl border border-white/[0.08] bg-black/25 p-3 text-center">
                <p className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
                  Series hechas
                </p>
                <p className="mt-1 font-mono text-lg font-bold tabular-nums">
                  {summary.completedSets}/{summary.totalSets}
                </p>
              </div>
              <div className="rounded-xl border border-white/[0.08] bg-black/25 p-3 text-center">
                <p className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
                  1RM est. pico
                </p>
                <p className="mt-1 font-mono text-lg font-bold tabular-nums">
                  {summary.bestEstimated1RM > 0 ? `${summary.bestEstimated1RM} kg` : "—"}
                </p>
              </div>
            </div>
            <div className="flex gap-2">
              <Button variant="outline" className="flex-1" onClick={copySummary}>
                <Copy className="size-4" />
                Copiar resumen
              </Button>
              <Button className="flex-1" onClick={() => setSummary(null)}>
                Listo
              </Button>
            </div>
          </CardContent>
        </Card>
      ) : null}

      {!session ? (
        <>
          {routine ? (
            <Card className="kinetic-surface overflow-hidden">
              <div className="h-px w-full bg-gradient-to-r from-transparent via-primary/50 to-transparent" />
              <CardHeader className="pb-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <Badge variant="default" className="mb-2">
                      Rutina v{routine.version}
                    </Badge>
                    <CardTitle className="text-lg">{routine.name}</CardTitle>
                    <CardDescription>{routine.goal ?? "Plan activo asignado"}</CardDescription>
                  </div>
                  <span className="flex size-10 items-center justify-center rounded-xl border border-primary/25 bg-primary/12 text-primary">
                    <Dumbbell className="size-5" />
                  </span>
                </div>
              </CardHeader>
              <CardContent className="space-y-4">
                {hasActiveMembership ? (
                  <div className="grid grid-cols-2 gap-1.5 rounded-xl border border-white/[0.07] bg-black/30 p-1">
                    <button
                      type="button"
                      disabled={!routine.days.some((d) => d.exercises.length > 0)}
                      onClick={() => setMode("routine")}
                      className={`rounded-lg py-2 text-xs font-semibold transition-all ${
                        mode === "routine"
                          ? "bg-primary text-primary-foreground shadow-sm"
                          : "text-muted-foreground hover:text-foreground disabled:opacity-40"
                      }`}
                    >
                      Mi rutina
                    </button>
                    <button
                      type="button"
                      onClick={() => setMode("free")}
                      className={`rounded-lg py-2 text-xs font-semibold transition-all ${
                        mode === "free"
                          ? "bg-primary text-primary-foreground shadow-sm"
                          : "text-muted-foreground hover:text-foreground"
                      }`}
                    >
                      Sesión libre
                    </button>
                  </div>
                ) : null}

                {mode === "routine" ? (
                  <>
                    {routine.days.length > 0 ? (
                      <div className="flex gap-1.5 overflow-x-auto pb-1">
                        {routine.days.map((day, index) => (
                          <button
                            key={day.id}
                            type="button"
                            onClick={() => setDayIndex(index)}
                            className={`shrink-0 rounded-full border px-3 py-1.5 text-xs font-semibold transition-all ${
                              index === dayIndex
                                ? "border-primary/40 bg-primary/15 text-primary"
                                : "border-white/[0.08] bg-white/[0.02] text-muted-foreground hover:text-foreground"
                            }`}
                          >
                            {day.name}
                          </button>
                        ))}
                      </div>
                    ) : null}
                    {selectedDay ? (
                      <ul className="space-y-2 text-sm">
                        {selectedDay.exercises.length ? (
                          selectedDay.exercises.map((ex, idx) => (
                            <li
                              key={ex.id}
                              className="flex items-center justify-between gap-2 rounded-xl border border-white/[0.06] bg-white/[0.025] px-3 py-2.5"
                            >
                              <div className="flex items-center gap-2.5 min-w-0">
                                <span className="font-mono text-[11px] text-primary/80">
                                  {String(idx + 1).padStart(2, "0")}
                                </span>
                                <div className="min-w-0">
                                  <p className="truncate text-sm font-medium">{ex.exercise_name}</p>
                                  {ex.primary_muscle ? (
                                    <p className="text-[10px] uppercase tracking-wider text-muted-foreground">
                                      {ex.primary_muscle}
                                    </p>
                                  ) : null}
                                </div>
                              </div>
                              <div className="flex shrink-0 items-center gap-1.5">
                                {ex.media_path && ex.media_type ? (
                                  <Button
                                    size="sm"
                                    variant="ghost"
                                    className="h-7 px-2 text-[11px] text-primary"
                                    onClick={() => setMediaExerciseId(ex.exercise_id)}
                                  >
                                    <Video className="size-3.5" />
                                    Demo
                                  </Button>
                                ) : null}
                                <span className="font-mono text-xs text-muted-foreground tabular-nums">
                                  {ex.sets}×{ex.reps_target ?? "libre"}
                                </span>
                              </div>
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
                    Armá tu sesión eligiendo ejercicios libres del catálogo del gimnasio.
                  </p>
                )}

                <Button className="w-full" size="lg" onClick={startSession}>
                  <Play className="size-4" />
                  Empezar entrenamiento
                </Button>
              </CardContent>
            </Card>
          ) : (
            <Card className="kinetic-surface">
              <CardHeader>
                <CardTitle className="text-base">Entrenamiento libre</CardTitle>
                <CardDescription>
                  {hasActiveMembership
                    ? "Todavía no tenés una rutina publicada."
                    : "Disponible con una membresía activa."}
                </CardDescription>
              </CardHeader>
              {hasActiveMembership ? (
                <CardContent>
                  <Button className="w-full" size="lg" onClick={startSession}>
                    <Play />
                    Empezar entrenamiento
                  </Button>
                </CardContent>
              ) : null}
            </Card>
          )}
        </>
      ) : (
        <div className="space-y-4">
          {/* HUD sticky de sesión en vivo */}
          <div className="sticky top-[57px] z-10 space-y-2.5 pt-1">
            <Card className="kinetic-glass border-primary/30 shadow-[0_14px_30px_-14px_rgba(0,0,0,0.85)]">
              <CardContent className="space-y-2.5 p-3.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.18em] text-primary">
                      <span className="size-1.5 rounded-full bg-primary animate-kinetic-pulse" />
                      En vivo · {formatDuration(elapsedSec)}
                    </p>
                    <p className="truncate font-display text-sm font-bold">
                      {mode === "routine" ? (selectedDay?.name ?? routine?.name) : "Entrenamiento libre"}
                    </p>
                  </div>
                  <div className="flex gap-1.5">
                    <Button
                      size="icon"
                      variant="ghost"
                      className="size-9 text-muted-foreground hover:text-destructive"
                      onClick={() => setConfirmDiscard(true)}
                      disabled={saving}
                      aria-label="Descartar entrenamiento"
                    >
                      <Trash2 className="size-4" />
                    </Button>
                    <Button size="sm" onClick={finishSession} disabled={saving}>
                      {saving ? <Loader2 className="animate-spin" /> : <Square className="size-3.5" />}
                      Finalizar
                    </Button>
                  </div>
                </div>

                {/* Barra de progreso + métricas HUD */}
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/[0.08]">
                  <div
                    className="h-full rounded-full bg-primary shadow-[0_0_12px_rgba(196,255,62,0.8)] transition-all duration-300"
                    style={{ width: `${progressPct}%` }}
                  />
                </div>
                <div className="flex items-center justify-between font-mono text-[11px] text-muted-foreground tabular-nums">
                  <span className="flex items-center gap-1">
                    <Zap className="size-3 text-primary" />
                    {completedSets}/{totalSets} series ({progressPct}%)
                  </span>
                  <span className="flex items-center gap-1">
                    <Flame className="size-3 text-amber-400" />
                    {liveVolume.toLocaleString("es-AR")} kg
                  </span>
                  <span className="flex items-center gap-1">
                    <Clock className="size-3" />
                    {formatDuration(elapsedSec)}
                  </span>
                </div>
              </CardContent>
            </Card>

            {restState ? (
              <RestTimer
                key={restState.key}
                initialSeconds={restState.seconds}
                onClose={() => setRestState(null)}
              />
            ) : null}
          </div>

          {session.exercises.map((exercise) => {
            const bestForExercise = Math.max(
              0,
              ...exercise.sets.map((s) =>
                s.completed ? estimateOneRepMax(s.weight, s.reps_done) : 0,
              ),
            );
            const restSeconds = exercise.routine_exercise_id
              ? (restByRoutineExercise.get(exercise.routine_exercise_id) ?? 90)
              : 90;

            return (
              <Card key={exercise.position} className="overflow-hidden">
                <CardHeader className="flex-row items-center justify-between gap-2 pb-2.5">
                  <div className="min-w-0">
                    <CardTitle className="truncate text-sm">
                      {exerciseNames.get(exercise.exercise_id) ?? "Ejercicio"}
                    </CardTitle>
                    <p className="font-mono text-[10px] text-muted-foreground">
                      Descanso {restSeconds}s
                      {bestForExercise > 0 ? ` · 1RM est. ${bestForExercise} kg` : ""}
                    </p>
                  </div>
                  {exerciseMedia.get(exercise.exercise_id)?.media_path ? (
                    <Button
                      size="sm"
                      variant="ghost"
                      className="h-8 px-2.5 text-xs"
                      onClick={() => setMediaExerciseId(exercise.exercise_id)}
                    >
                      <Video className="size-3.5" />
                      Demo
                    </Button>
                  ) : null}
                </CardHeader>
                <CardContent className="space-y-2">
                  <div className="grid grid-cols-[26px_1fr_1fr_52px_38px] items-center gap-1.5 font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
                    <span>#</span>
                    <span>Reps</span>
                    <span>Kg</span>
                    <span>RPE</span>
                    <span className="text-center">OK</span>
                  </div>
                  {exercise.sets.map((set) => {
                    const est1RM = estimateOneRepMax(set.weight, set.reps_done);
                    const isBestSet =
                      set.completed && est1RM > 0 && est1RM === bestForExercise;

                    return (
                      <div key={set.set_number} className="space-y-1">
                        <div
                          className={`grid grid-cols-[26px_1fr_1fr_52px_38px] items-center gap-1.5 rounded-xl p-1 transition-colors ${
                            set.completed ? "bg-primary/[0.08]" : ""
                          }`}
                        >
                          <span className="text-center font-mono text-xs font-semibold tabular-nums text-muted-foreground">
                            {set.set_number}
                          </span>
                          <div className="flex items-center gap-0.5">
                            <Input
                              inputMode="numeric"
                              aria-label={`Repeticiones serie ${set.set_number}`}
                              value={set.reps_done ?? ""}
                              onChange={(e) =>
                                updateSet(exercise.position, set.set_number, {
                                  reps_done: parseOptionalNumber(e.target.value, true),
                                })
                              }
                              className="h-9 px-2 text-center font-mono text-sm tabular-nums"
                              placeholder="10"
                            />
                            <button
                              type="button"
                              aria-label="Sumar 1 repetición"
                              onClick={() =>
                                updateSet(exercise.position, set.set_number, {
                                  reps_done: (set.reps_done ?? 0) + 1,
                                })
                              }
                              className="hidden h-9 w-7 shrink-0 items-center justify-center rounded-lg border border-white/[0.08] bg-white/[0.03] text-xs text-muted-foreground hover:text-foreground sm:flex"
                            >
                              +
                            </button>
                          </div>
                          <div className="flex items-center gap-0.5">
                            <button
                              type="button"
                              aria-label="Restar 2.5 kg"
                              onClick={() =>
                                updateSet(exercise.position, set.set_number, {
                                  weight: Math.max(0, (set.weight ?? 0) - 2.5),
                                })
                              }
                              className="flex h-9 w-6 shrink-0 items-center justify-center rounded-lg border border-white/[0.08] bg-white/[0.03] text-muted-foreground hover:text-foreground"
                            >
                              <Minus className="size-3" />
                            </button>
                            <Input
                              inputMode="decimal"
                              aria-label={`Peso serie ${set.set_number}`}
                              value={set.weight ?? ""}
                              onChange={(e) =>
                                updateSet(exercise.position, set.set_number, {
                                  weight: parseOptionalNumber(e.target.value, false),
                                })
                              }
                              className="h-9 px-1.5 text-center font-mono text-sm tabular-nums"
                              placeholder="kg"
                            />
                            <button
                              type="button"
                              aria-label="Sumar 2.5 kg"
                              onClick={() =>
                                updateSet(exercise.position, set.set_number, {
                                  weight: Math.round(((set.weight ?? 0) + 2.5) * 100) / 100,
                                })
                              }
                              className="flex h-9 w-6 shrink-0 items-center justify-center rounded-lg border border-white/[0.08] bg-white/[0.03] text-muted-foreground hover:text-foreground"
                            >
                              <Plus className="size-3" />
                            </button>
                          </div>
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
                            className="h-9 px-1.5 text-center font-mono text-sm tabular-nums"
                            placeholder="1-10"
                          />
                          <Button
                            size="icon"
                            variant={set.completed ? "default" : "outline"}
                            className="size-9 rounded-xl"
                            aria-label={`Marcar serie ${set.set_number} como hecha`}
                            onClick={() =>
                              updateSet(
                                exercise.position,
                                set.set_number,
                                {
                                  completed: !set.completed,
                                  completed_at: !set.completed ? new Date().toISOString() : null,
                                },
                                restSeconds,
                              )
                            }
                          >
                            <Check className="size-4" />
                          </Button>
                        </div>
                        {isBestSet ? (
                          <div className="flex items-center justify-end gap-1 px-2 font-mono text-[10px] text-primary">
                            <Trophy className="size-3" />
                            Mejor serie · 1RM est. {est1RM} kg
                          </div>
                        ) : null}
                      </div>
                    );
                  })}
                  <Button
                    size="sm"
                    variant="ghost"
                    className="w-full text-xs"
                    onClick={() => addSet(exercise.position)}
                  >
                    <Plus className="size-3.5" />
                    Agregar serie
                  </Button>
                </CardContent>
              </Card>
            );
          })}

          <Card>
            <CardContent className="space-y-3 pt-4">
              <FormField label="Agregar ejercicio" htmlFor="free_exercise">
                <div className="flex gap-2">
                  <select
                    id="free_exercise"
                    value={freeExerciseId}
                    onChange={(e) => setFreeExerciseId(e.target.value)}
                    className="h-10 flex-1 rounded-xl border border-white/[0.1] bg-[#0b0f14] px-3 text-sm text-foreground focus-visible:border-primary/60 focus-visible:outline-none"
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
                  onChange={(e) =>
                    setSession((current) =>
                      current ? { ...current, notes: e.target.value || null } : current,
                    )
                  }
                  placeholder="Cómo te sentiste, sensaciones, técnica…"
                />
              </FormField>
              {pending > 0 ? (
                <p className="font-mono text-[11px] text-muted-foreground">
                  {pending} entrenamiento{pending === 1 ? "" : "s"} en cola de sincronización.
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
