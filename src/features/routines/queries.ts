import { createClient } from "@/lib/supabase/server";
import { todayInTimeZone } from "@/lib/training/schedule";
import type { EditorDay, EditorExercise, EditorState } from "@/features/routines/components/routine-editor";

export type RoutineListItem = {
  id: string;
  name: string;
  status: "draft" | "published" | "archived";
  version: number;
  is_template: boolean;
  split_type: string;
  student_name: string | null;
  trainer_name: string | null;
  days: number;
  exercises: number;
  published_at: string | null;
  updated_at: string;
};

type RoutineWithCounts = {
  id: string;
  name: string;
  status: "draft" | "published" | "archived";
  version: number;
  is_template: boolean;
  split_type: string;
  student_id: string | null;
  trainer_id: string | null;
  published_at: string | null;
  updated_at: string;
  routine_days: { id: string; routine_exercises: { id: string }[] | null }[] | null;
};

export async function getRoutinesList(): Promise<RoutineListItem[]> {
  const supabase = await createClient();
  // Los días y ejercicios se embeben en la propia consulta de rutinas: evita
  // escanear globalmente `routine_days`/`routine_exercises` de todas las sedes.
  const [{ data: routines }, { data: students }, { data: trainers }] = await Promise.all([
    supabase
      .from("routines")
      .select(
        "id, name, status, version, is_template, split_type, student_id, trainer_id, " +
          "published_at, updated_at, routine_days(id, routine_exercises(id))",
      )
      .neq("status", "archived")
      .order("updated_at", { ascending: false })
      .limit(200),
    supabase.from("students").select("id, first_name, last_name"),
    supabase.from("trainers").select("id, first_name, last_name"),
  ]);

  const routineRows = (routines ?? []) as unknown as RoutineWithCounts[];
  const studentNames = new Map(
    (students ?? []).map((s) => [s.id, `${s.first_name} ${s.last_name}`]),
  );
  const trainerNames = new Map(
    (trainers ?? []).map((t) => [t.id, `${t.first_name} ${t.last_name}`]),
  );

  return routineRows.map((routine) => {
    const days = routine.routine_days ?? [];
    return {
      id: routine.id,
      name: routine.name,
      status: routine.status,
      version: routine.version,
      is_template: routine.is_template,
      split_type: routine.split_type,
      student_name: routine.student_id ? (studentNames.get(routine.student_id) ?? "Alumno") : null,
      trainer_name: routine.trainer_id ? (trainerNames.get(routine.trainer_id) ?? "Entrenador") : null,
      days: days.length,
      exercises: days.reduce((total, day) => total + (day.routine_exercises?.length ?? 0), 0),
      published_at: routine.published_at,
      updated_at: routine.updated_at,
    };
  });
}

export async function getEditorData(routineId?: string) {
  const supabase = await createClient();
  const [
    { data: routine },
    { data: days },
    { data: students },
    { data: trainers },
    { data: exercises },
  ] = await Promise.all([
    routineId
      ? supabase.from("routines").select("*").eq("id", routineId).maybeSingle()
      : Promise.resolve({ data: null }),
    routineId
      ? supabase.from("routine_days").select("*").eq("routine_id", routineId).order("day_order")
      : Promise.resolve({ data: [] }),
    supabase.from("students").select("id, first_name, last_name").order("last_name").limit(500),
    supabase.from("trainers").select("id, first_name, last_name").order("last_name"),
    supabase
      .from("exercises")
      .select("id, name, is_active")
      .order("name")
      .limit(500),
  ]);

  const dayIds = (days ?? []).map((d) => d.id);
  const { data: routineExercises } = dayIds.length
    ? await supabase
        .from("routine_exercises")
        .select("*")
        .in("routine_day_id", dayIds)
        .order("position")
    : { data: [] };

  const editorDays: EditorDay[] = (days ?? []).map((day) => ({
    key: `db-${day.id}`,
    name: day.name,
    day_order: day.day_order,
    weekday: day.weekday ?? "",
    muscle_focus: day.muscle_focus ?? "",
    exercises: (routineExercises ?? [])
      .filter((exercise) => exercise.routine_day_id === day.id)
      .map<EditorExercise>((exercise) => ({
        key: `db-${exercise.id}`,
        exercise_id: exercise.exercise_id,
        sets: exercise.sets,
        reps_target: exercise.reps_target ?? "",
        weight_target: exercise.weight_target ?? "",
        rest_seconds: exercise.rest_seconds,
        execution_type: exercise.execution_type,
        notes: exercise.notes ?? "",
      })),
  }));

  const initial: EditorState = routine
    ? {
        student_id: routine.student_id ?? "",
        trainer_id: routine.trainer_id ?? "",
        name: routine.name,
        goal: routine.goal ?? "",
        split_type: routine.split_type,
        start_date: routine.start_date ?? "",
        end_date: routine.end_date ?? "",
        is_template: routine.is_template,
        notes: routine.notes ?? "",
        days: editorDays,
      }
    : {
        student_id: "",
        trainer_id: "",
        name: "",
        goal: "",
        split_type: "by_days",
        start_date: todayInTimeZone(),
        end_date: "",
        is_template: false,
        notes: "",
        days: [
          {
            key: "new-day-1",
            name: "Día 1",
            day_order: 1,
            weekday: "",
            muscle_focus: "",
            exercises: [],
          },
        ],
      };

  return {
    routine,
    initial,
    students: (students ?? []).map((s) => ({
      id: s.id,
      label: `${s.first_name} ${s.last_name}`,
    })),
    trainers: (trainers ?? []).map((t) => ({
      id: t.id,
      label: `${t.first_name} ${t.last_name}`,
    })),
    exercises: (exercises ?? [])
      .filter((e) => e.is_active)
      .map((e) => ({ id: e.id, label: e.name })),
  };
}
