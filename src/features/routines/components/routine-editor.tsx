"use client";

import { useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  CheckCircle2,
  CopyPlus,
  Dumbbell,
  Loader2,
  Plus,
  Save,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { FormField } from "@/components/shared/form-field";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import {
  createRoutineVersionAction,
  deleteRoutineAction,
  publishRoutineAction,
  saveRoutineAction,
} from "@/features/routines/actions";
import { isAdminRole } from "@/lib/auth/permissions";
import { routineSchema } from "@/lib/validation/gym";
import { FOCUS_OPTIONS } from "@/lib/catalog/exercise-catalog";
import type { ExecutionType, MemberRole, RoutineSplitType, RoutineStatus } from "@/types/database";

export type EditorExercise = {
  key: string;
  exercise_id: string;
  sets: number;
  reps_target: string;
  weight_target: number | "";
  rest_seconds: number;
  execution_type: ExecutionType;
  notes: string;
};

export type EditorDay = {
  key: string;
  name: string;
  day_order: number;
  weekday: number | "";
  muscle_focus: string;
  exercises: EditorExercise[];
};

export type EditorState = {
  student_id: string;
  trainer_id: string;
  name: string;
  goal: string;
  split_type: RoutineSplitType;
  start_date: string;
  end_date: string;
  is_template: boolean;
  notes: string;
  days: EditorDay[];
};

type Option = { id: string; label: string };
const NONE = "__none__";
const WEEKDAYS = ["Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado", "Domingo"];

let keyCounter = 0;
const makeKey = () => `k${Date.now()}-${++keyCounter}`;

function emptyDay(order: number): EditorDay {
  return {
    key: makeKey(),
    name: `Día ${order}`,
    day_order: order,
    weekday: "",
    muscle_focus: "",
    exercises: [],
  };
}

export function RoutineEditor({
  initial,
  routineId,
  status,
  version,
  students,
  trainers,
  exercises,
  role,
}: {
  initial: EditorState;
  routineId?: string;
  status?: RoutineStatus;
  version?: number;
  students: Option[];
  trainers: Option[];
  exercises: Option[];
  role: MemberRole;
}) {
  const router = useRouter();
  const [state, setState] = useState<EditorState>(initial);
  const [selectedDayKey, setSelectedDayKey] = useState(initial.days[0]?.key ?? "");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [pending, startTransition] = useTransition();
  const [deleteOpen, setDeleteOpen] = useState(false);

  const readOnly = status !== undefined && status !== "draft";
  const activeDay = state.days.find((d) => d.key === selectedDayKey) ?? state.days[0];
  const exerciseNames = useMemo(
    () => new Map(exercises.map((e) => [e.id, e.label])),
    [exercises],
  );

  function updateDay(key: string, patch: Partial<EditorDay>) {
    setState((prev) => ({
      ...prev,
      days: prev.days.map((day) => (day.key === key ? { ...day, ...patch } : day)),
    }));
  }

  function addDay() {
    const day = emptyDay(state.days.length + 1);
    setState((prev) => ({ ...prev, days: [...prev.days, day] }));
    setSelectedDayKey(day.key);
  }

  function removeDay(key: string) {
    setState((prev) => ({
      ...prev,
      days: prev.days
        .filter((d) => d.key !== key)
        .map((d, index) => ({ ...d, day_order: index + 1 })),
    }));
    if (selectedDayKey === key) {
      setSelectedDayKey(state.days.find((d) => d.key !== key)?.key ?? "");
    }
  }

  function moveDay(index: number, direction: -1 | 1) {
    const target = index + direction;
    if (target < 0 || target >= state.days.length) return;
    setState((prev) => {
      const days = [...prev.days];
      const [moved] = days.splice(index, 1);
      if (!moved) return prev;
      days.splice(target, 0, moved);
      return { ...prev, days: days.map((d, i) => ({ ...d, day_order: i + 1 })) };
    });
  }

  function addExercise(exerciseId: string) {
    if (!activeDay || !exerciseId || exerciseId === NONE) return;
    const exercise: EditorExercise = {
      key: makeKey(),
      exercise_id: exerciseId,
      sets: 3,
      reps_target: "10-12",
      weight_target: "",
      rest_seconds: 90,
      execution_type: "normal",
      notes: "",
    };
    updateDay(activeDay.key, {
      exercises: [...activeDay.exercises, exercise],
    });
  }

  function updateExercise(dayKey: string, exerciseKey: string, patch: Partial<EditorExercise>) {
    setState((prev) => ({
      ...prev,
      days: prev.days.map((day) =>
        day.key === dayKey
          ? {
              ...day,
              exercises: day.exercises.map((ex) =>
                ex.key === exerciseKey ? { ...ex, ...patch } : ex,
              ),
            }
          : day,
      ),
    }));
  }

  function removeExercise(dayKey: string, exerciseKey: string) {
    setState((prev) => ({
      ...prev,
      days: prev.days.map((day) =>
        day.key === dayKey
          ? {
              ...day,
              exercises: day.exercises
                .filter((ex) => ex.key !== exerciseKey)
                .map((ex, index) => ({ ...ex, position: index + 1 })),
            }
          : day,
      ),
    }));
  }

  function moveExercise(dayKey: string, index: number, direction: -1 | 1) {
    const target = index + direction;
    setState((prev) => ({
      ...prev,
      days: prev.days.map((day) => {
        if (day.key !== dayKey) return day;
        const list = [...day.exercises];
        if (target < 0 || target >= list.length) return day;
        const [moved] = list.splice(index, 1);
        if (moved) list.splice(target, 0, moved);
        return { ...day, exercises: list.map((ex, i) => ({ ...ex, position: i + 1 })) };
      }),
    }));
  }

  function buildPayload() {
    return {
      ...(routineId ? { id: routineId } : {}),
      student_id: state.is_template ? "" : state.student_id || "",
      trainer_id: isAdminRole(role) ? state.trainer_id || "" : undefined,
      name: state.name,
      goal: state.goal,
      split_type: state.split_type,
      start_date: state.start_date,
      end_date: state.end_date,
      is_template: state.is_template,
      notes: state.notes,
      days: state.days.map((day, index) => ({
        ...(day.key.startsWith("db-") ? { id: day.key.slice(3) } : {}),
        name: day.name,
        day_order: index + 1,
        weekday: day.weekday === "" ? null : day.weekday,
        muscle_focus: day.muscle_focus,
        exercises: day.exercises.map((exercise, exIndex) => ({
          ...(exercise.key.startsWith("db-") ? { id: exercise.key.slice(3) } : {}),
          exercise_id: exercise.exercise_id,
          position: exIndex + 1,
          sets: exercise.sets,
          reps_target: exercise.reps_target,
          weight_target: exercise.weight_target === "" ? null : exercise.weight_target,
          rest_seconds: exercise.rest_seconds,
          execution_type: exercise.execution_type,
          notes: exercise.notes,
        })),
      })),
    };
  }

  function validate(): string | null {
    const parsed = routineSchema.safeParse(buildPayload());
    if (!parsed.success) {
      const fieldErrors: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        const key = issue.path.join(".") || "_form";
        fieldErrors[key] ??= issue.message;
      }
      setErrors(fieldErrors);
      return "Revisá los datos de la rutina";
    }
    setErrors({});
    return null;
  }

  function handleSave(publish: boolean) {
    const validationError = validate();
    if (validationError) {
      toast.error(validationError);
      return;
    }
    startTransition(async () => {
      const saved = await saveRoutineAction(buildPayload());
      if (!saved.ok) {
        toast.error(saved.error.message);
        return;
      }
      if (publish) {
        const published = await publishRoutineAction(saved.data.id);
        if (!published.ok) {
          toast.error(published.error.message);
          router.push(`/rutinas/${saved.data.id}`);
          return;
        }
        toast.success("Rutina publicada");
      } else {
        toast.success("Borrador guardado");
      }
      if (!routineId) {
        router.replace(`/rutinas/${saved.data.id}`);
      }
      router.refresh();
    });
  }

  function handleCreateVersion() {
    if (!routineId) return;
    startTransition(async () => {
      const result = await createRoutineVersionAction(routineId);
      if (!result.ok) {
        toast.error(result.error.message);
        return;
      }
      toast.success("Borrador de nueva versión creado");
      router.push(`/rutinas/${result.data.id}`);
    });
  }

  const totalExercises = state.days.reduce((sum, day) => sum + day.exercises.length, 0);
  const totalSets = state.days.reduce(
    (sum, day) => sum + day.exercises.reduce((s, ex) => s + ex.sets, 0),
    0,
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Button asChild variant="ghost" size="sm" className="mb-2 -ml-2">
            <Link href="/rutinas">
              <ArrowLeft />
              Volver a rutinas
            </Link>
          </Button>
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-2xl font-bold tracking-tight">
              {status === "draft" || !status ? (routineId ? "Editar rutina" : "Nueva rutina") : state.name}
            </h1>
            {status ? (
              <Badge variant={status === "published" ? "default" : "outline"}>
                {status === "published" ? `Publicada · v${version}` : status === "draft" ? "Borrador" : "Archivada"}
              </Badge>
            ) : null}
          </div>
          <p className="text-sm text-muted-foreground">
            {state.days.length} días · {totalExercises} ejercicios · {totalSets} series
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {routineId ? (
            <Button variant="outline" onClick={() => setDeleteOpen(true)} disabled={pending}>
              <Trash2 />
              Eliminar
            </Button>
          ) : null}
          {readOnly ? (
            <Button onClick={handleCreateVersion} disabled={pending}>
              {pending ? <Loader2 className="animate-spin" /> : <CopyPlus />}
              Crear nueva versión
            </Button>
          ) : (
            <>
              <Button variant="secondary" onClick={() => handleSave(false)} disabled={pending}>
                {pending ? <Loader2 className="animate-spin" /> : <Save />}
                Guardar borrador
              </Button>
              <Button onClick={() => handleSave(true)} disabled={pending}>
                {pending ? <Loader2 className="animate-spin" /> : <CheckCircle2 />}
                Publicar
              </Button>
            </>
          )}
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Datos generales</CardTitle>
          <CardDescription>Definí el destinatario, objetivo y vigencia de la rutina.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <FormField label="Nombre" htmlFor="routine_name" error={errors.name}>
              <Input
                id="routine_name"
                value={state.name}
                disabled={readOnly}
                onChange={(e) => setState((p) => ({ ...p, name: e.target.value }))}
              />
            </FormField>
            <FormField label="Alumno" htmlFor="routine_student" error={errors.student_id}>
              <Select
                value={state.is_template ? NONE : state.student_id || NONE}
                disabled={readOnly || state.is_template}
                onValueChange={(value) => setState((p) => ({ ...p, student_id: value === NONE ? "" : value }))}
              >
                <SelectTrigger id="routine_student"><SelectValue placeholder="Seleccioná un alumno" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value={NONE}>Sin alumno</SelectItem>
                  {students.map((student) => (
                    <SelectItem key={student.id} value={student.id}>{student.label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </FormField>
            {isAdminRole(role) ? (
              <FormField label="Entrenador responsable" htmlFor="routine_trainer" error={errors.trainer_id}>
                <Select
                  value={state.trainer_id || NONE}
                  disabled={readOnly}
                  onValueChange={(value) => setState((p) => ({ ...p, trainer_id: value === NONE ? "" : value }))}
                >
                  <SelectTrigger id="routine_trainer"><SelectValue placeholder="Sin entrenador" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value={NONE}>Sin entrenador</SelectItem>
                    {trainers.map((trainer) => (
                      <SelectItem key={trainer.id} value={trainer.id}>{trainer.label}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </FormField>
            ) : null}
            <FormField label="Objetivo" htmlFor="routine_goal" error={errors.goal}>
              <Input
                id="routine_goal"
                value={state.goal}
                disabled={readOnly}
                placeholder="Hipertrofia, fuerza, definición..."
                onChange={(e) => setState((p) => ({ ...p, goal: e.target.value }))}
              />
            </FormField>
            <FormField label="Tipo de división" htmlFor="split_type" error={errors.split_type}>
              <Select
                value={state.split_type}
                disabled={readOnly}
                onValueChange={(value) => setState((p) => ({ ...p, split_type: value as RoutineSplitType }))}
              >
                <SelectTrigger id="split_type"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="by_days">Por días</SelectItem>
                  <SelectItem value="by_muscle_groups">Por grupos musculares</SelectItem>
                  <SelectItem value="full_body">Full body</SelectItem>
                  <SelectItem value="push_pull_legs">Push / Pull / Legs</SelectItem>
                  <SelectItem value="custom">Personalizada</SelectItem>
                </SelectContent>
              </Select>
            </FormField>
            <FormField label="Plantilla reutilizable" htmlFor="is_template">
              <Select
                value={state.is_template ? "yes" : "no"}
                disabled={readOnly}
                onValueChange={(value) =>
                  setState((p) => ({ ...p, is_template: value === "yes", student_id: value === "yes" ? "" : p.student_id }))
                }
              >
                <SelectTrigger id="is_template"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="no">No, asignada a un alumno</SelectItem>
                  <SelectItem value="yes">Sí, plantilla</SelectItem>
                </SelectContent>
              </Select>
            </FormField>
            <FormField label="Fecha de inicio" htmlFor="start_date" error={errors["start_date"]} hint="Se completa con la fecha actual. Podés cambiarla.">
              <Input
                id="start_date"
                type="date"
                value={state.start_date}
                disabled={readOnly}
                onChange={(e) => setState((p) => ({ ...p, start_date: e.target.value }))}
              />
            </FormField>
            <FormField label="Fecha de fin (opcional)" htmlFor="end_date" error={errors["end_date"]}>
              <Input
                id="end_date"
                type="date"
                value={state.end_date}
                disabled={readOnly}
                onChange={(e) => setState((p) => ({ ...p, end_date: e.target.value }))}
              />
            </FormField>
          </div>
          <FormField label="Notas" htmlFor="routine_notes" error={errors.notes}>
            <textarea
              id="routine_notes"
              rows={2}
              disabled={readOnly}
              value={state.notes}
              onChange={(e) => setState((p) => ({ ...p, notes: e.target.value }))}
              className="flex w-full rounded-lg border border-input bg-card px-3 py-2 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60"
            />
          </FormField>
        </CardContent>
      </Card>

      <div className="grid gap-4 lg:grid-cols-[220px_1fr]">
        <Card className="h-fit">
          <CardHeader className="flex flex-row items-center justify-between pb-3">
            <CardTitle className="text-base">Días</CardTitle>
            {!readOnly ? (
              <Button variant="ghost" size="icon" aria-label="Agregar día" onClick={addDay}>
                <Plus />
              </Button>
            ) : null}
          </CardHeader>
          <CardContent className="space-y-1">
            {state.days.map((day, index) => (
              <div key={day.key} className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setSelectedDayKey(day.key)}
                  className={`flex-1 truncate rounded-lg px-3 py-2 text-left text-sm font-medium ${
                    activeDay?.key === day.key
                      ? "bg-primary/15 text-primary"
                      : "text-muted-foreground hover:bg-accent"
                  }`}
                >
                  {day.name}
                  <span className="ml-1 text-xs opacity-70">({day.exercises.length})</span>
                </button>
                {!readOnly ? (
                  <div className="flex">
                    <Button
                      variant="ghost"
                      size="icon"
                      className="size-7"
                      aria-label="Subir día"
                      disabled={index === 0}
                      onClick={() => moveDay(index, -1)}
                    >
                      <ArrowUp />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="size-7"
                      aria-label="Bajar día"
                      disabled={index === state.days.length - 1}
                      onClick={() => moveDay(index, 1)}
                    >
                      <ArrowDown />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="size-7 text-destructive"
                      aria-label="Quitar día"
                      onClick={() => removeDay(day.key)}
                    >
                      <Trash2 />
                    </Button>
                  </div>
                ) : null}
              </div>
            ))}
            {state.days.length === 0 ? (
              <p className="px-3 py-4 text-sm text-muted-foreground">Agregá al menos un día.</p>
            ) : null}
          </CardContent>
        </Card>

        <Card>
          {activeDay ? (
            <>
              <CardHeader>
                <div className="grid gap-3 sm:grid-cols-3">
                  <FormField label="Nombre del día" htmlFor="day_name">
                    <Input
                      id="day_name"
                      value={activeDay.name}
                      disabled={readOnly}
                      onChange={(e) => updateDay(activeDay.key, { name: e.target.value })}
                    />
                  </FormField>
                  <FormField label="Día de la semana" htmlFor="day_weekday">
                    <Select
                      value={activeDay.weekday === "" ? NONE : String(activeDay.weekday)}
                      disabled={readOnly}
                      onValueChange={(value) =>
                        updateDay(activeDay.key, { weekday: value === NONE ? "" : Number(value) })
                      }
                    >
                      <SelectTrigger id="day_weekday"><SelectValue placeholder="Sin día fijo" /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value={NONE}>Sin día fijo</SelectItem>
                        {WEEKDAYS.map((label, i) => (
                          <SelectItem key={label} value={String(i + 1)}>{label}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </FormField>
                  <FormField label="Foco muscular" htmlFor="day_focus">
                    <Input
                      id="day_focus"
                      list="focus-options"
                      value={activeDay.muscle_focus}
                      disabled={readOnly}
                      placeholder="Ej: Pecho y tríceps"
                      onChange={(e) => updateDay(activeDay.key, { muscle_focus: e.target.value })}
                    />
                  </FormField>
                </div>
              </CardHeader>
              <CardContent className="space-y-3">
                {!readOnly ? (
                  <div className="flex flex-wrap items-center gap-2 rounded-lg border border-dashed border-border p-3">
                    <Select value={NONE} onValueChange={addExercise}>
                      <SelectTrigger className="max-w-xs flex-1" aria-label="Agregar ejercicio">
                        <SelectValue placeholder="Seleccioná un ejercicio para agregar" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value={NONE}>Elegir ejercicio...</SelectItem>
                        {exercises.map((exercise) => (
                          <SelectItem key={exercise.id} value={exercise.id}>{exercise.label}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <span className="text-xs text-muted-foreground">
                      {exercises.length} ejercicios disponibles en la biblioteca
                    </span>
                  </div>
                ) : null}

                {activeDay.exercises.length === 0 ? (
                  <div className="flex flex-col items-center gap-2 py-8 text-center text-muted-foreground">
                    <Dumbbell className="size-8 opacity-40" />
                    <p className="text-sm">Este día todavía no tiene ejercicios.</p>
                  </div>
                ) : (
                  <ol className="space-y-3">
                    {activeDay.exercises.map((exercise, index) => (
                      <li key={exercise.key} className="rounded-lg border border-border bg-background/60 p-3">
                        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <span className="flex size-6 items-center justify-center rounded-md bg-primary/15 text-xs font-bold text-primary">
                              {index + 1}
                            </span>
                            <span className="text-sm font-semibold">
                              {exerciseNames.get(exercise.exercise_id) ?? "Ejercicio"}
                            </span>
                          </div>
                          {!readOnly ? (
                            <div className="flex gap-1">
                              <Button
                                variant="ghost"
                                size="icon"
                                className="size-8"
                                aria-label="Subir ejercicio"
                                disabled={index === 0}
                                onClick={() => moveExercise(activeDay.key, index, -1)}
                              >
                                <ArrowUp />
                              </Button>
                              <Button
                                variant="ghost"
                                size="icon"
                                className="size-8"
                                aria-label="Bajar ejercicio"
                                disabled={index === activeDay.exercises.length - 1}
                                onClick={() => moveExercise(activeDay.key, index, 1)}
                              >
                                <ArrowDown />
                              </Button>
                              <Button
                                variant="ghost"
                                size="icon"
                                className="size-8 text-destructive"
                                aria-label="Quitar ejercicio"
                                onClick={() => removeExercise(activeDay.key, exercise.key)}
                              >
                                <Trash2 />
                              </Button>
                            </div>
                          ) : null}
                        </div>
                        <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
                          <FormField label="Series" htmlFor={`sets-${exercise.key}`}>
                            <Input
                              id={`sets-${exercise.key}`}
                              type="number"
                              min={1}
                              max={20}
                              disabled={readOnly}
                              value={exercise.sets}
                              onChange={(e) =>
                                updateExercise(activeDay.key, exercise.key, { sets: Number(e.target.value) })
                              }
                            />
                          </FormField>
                          <FormField label="Reps / tiempo" htmlFor={`reps-${exercise.key}`}>
                            <Input
                              id={`reps-${exercise.key}`}
                              value={exercise.reps_target}
                              disabled={readOnly}
                              placeholder="10-12 / 30s"
                              onChange={(e) =>
                                updateExercise(activeDay.key, exercise.key, { reps_target: e.target.value })
                              }
                            />
                          </FormField>
                          <FormField label="Carga (kg)" htmlFor={`weight-${exercise.key}`}>
                            <Input
                              id={`weight-${exercise.key}`}
                              type="number"
                              min={0}
                              step="0.5"
                              disabled={readOnly}
                              value={exercise.weight_target}
                              onChange={(e) =>
                                updateExercise(activeDay.key, exercise.key, {
                                  weight_target: e.target.value === "" ? "" : Number(e.target.value),
                                })
                              }
                            />
                          </FormField>
                          <FormField label="Descanso (s)" htmlFor={`rest-${exercise.key}`}>
                            <Input
                              id={`rest-${exercise.key}`}
                              type="number"
                              min={0}
                              max={900}
                              disabled={readOnly}
                              value={exercise.rest_seconds}
                              onChange={(e) =>
                                updateExercise(activeDay.key, exercise.key, {
                                  rest_seconds: Number(e.target.value),
                                })
                              }
                            />
                          </FormField>
                          <FormField label="Ejecución" htmlFor={`exec-${exercise.key}`}>
                            <Select
                              value={exercise.execution_type}
                              disabled={readOnly}
                              onValueChange={(value) =>
                                updateExercise(activeDay.key, exercise.key, {
                                  execution_type: value as ExecutionType,
                                })
                              }
                            >
                              <SelectTrigger id={`exec-${exercise.key}`}><SelectValue /></SelectTrigger>
                              <SelectContent>
                                <SelectItem value="normal">Normal</SelectItem>
                                <SelectItem value="superset">Superserie</SelectItem>
                                <SelectItem value="drop_set">Drop set</SelectItem>
                                <SelectItem value="timed">Por tiempo</SelectItem>
                                <SelectItem value="circuit">Circuito</SelectItem>
                              </SelectContent>
                            </Select>
                          </FormField>
                        </div>
                        <FormField label="Indicación técnica" htmlFor={`notes-${exercise.key}`}>
                          <Input
                            id={`notes-${exercise.key}`}
                            value={exercise.notes}
                            disabled={readOnly}
                            placeholder="Opcional"
                            onChange={(e) =>
                              updateExercise(activeDay.key, exercise.key, { notes: e.target.value })
                            }
                          />
                        </FormField>
                      </li>
                    ))}
                  </ol>
                )}
              </CardContent>
            </>
          ) : (
            <CardContent>
              <p className="py-10 text-center text-sm text-muted-foreground">
                Agregá un día para empezar a armar la rutina.
              </p>
            </CardContent>
          )}
        </Card>
      </div>

      {Object.keys(errors).length > 0 ? (
        <p className="text-sm text-destructive" role="alert">
          {Object.values(errors)[0]}
        </p>
      ) : null}

      <ConfirmDialog
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        title="Eliminar rutina"
        description="Se eliminará la rutina junto con sus días y ejercicios. Los entrenamientos registrados se conservarán, pero perderán el vínculo a esta rutina. Esta acción no se puede deshacer."
        confirmLabel="Eliminar"
        action={async () => {
          const result = await deleteRoutineAction(routineId!);
          if (result.ok) router.push("/rutinas");
          return result;
        }}
      />
      <datalist id="focus-options">
        {FOCUS_OPTIONS.map((focus) => (
          <option key={focus} value={focus} />
        ))}
      </datalist>
    </div>
  );
}
