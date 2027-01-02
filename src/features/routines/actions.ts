"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getAuthContext, requireActionPermission } from "@/lib/auth/guards";
import { isAdminRole } from "@/lib/auth/permissions";
import { AppError, failure, success, type ActionResult } from "@/lib/errors";
import { routineSchema, type RoutineInput } from "@/lib/validation/gym";
import { uuidSchema } from "@/lib/validation/common";
import { sendPushToUser } from "@/lib/push/deliver";
import type { MemberRole } from "@/types/database";

export type SaveRoutineInput = RoutineInput & { id?: string; trainer_id?: string | "" };

function nullable(value: string | null | undefined): string | null {
  return value && value.trim().length > 0 ? value.trim() : null;
}

async function authorizeRoutineWrite(role: MemberRole) {
  if (isAdminRole(role)) {
    return { context: await requireActionPermission("routines:write:all"), trainerId: null };
  }
  const context = await requireActionPermission("routines:write:assigned");
  const supabase = await createClient();
  const { data: trainer } = await supabase
    .from("trainers")
    .select("id")
    .eq("user_id", context.userId)
    .eq("status", "active")
    .maybeSingle();
  if (!trainer) {
    throw new AppError("FORBIDDEN", "Tu usuario no está vinculado a un entrenador activo");
  }
  return { context, trainerId: trainer.id };
}

function revalidateRoutinePaths(id?: string, studentId?: string | null) {
  revalidatePath("/rutinas");
  revalidatePath("/panel");
  revalidatePath("/mi");
  if (id) revalidatePath(`/rutinas/${id}`);
  if (studentId) revalidatePath(`/alumnos/${studentId}`);
}

export async function saveRoutineAction(input: SaveRoutineInput): Promise<ActionResult<{ id: string }>> {
  try {
    const auth = await getAuthContext();
    const { context, trainerId: ownTrainerId } = await authorizeRoutineWrite(auth?.role ?? "student");
    const parsed = routineSchema.parse(input);
    const supabase = await createClient();

    let trainerId: string | null = ownTrainerId;
    if (isAdminRole(context.role)) {
      trainerId = nullable(input.trainer_id);
      if (trainerId) {
        const { data: trainer } = await supabase
          .from("trainers")
          .select("id")
          .eq("id", trainerId)
          .eq("gym_id", context.gymId)
          .maybeSingle();
        if (!trainer) throw new AppError("VALIDATION_ERROR", "El entrenador seleccionado no existe");
      }
    }

    const studentId = parsed.is_template ? null : nullable(parsed.student_id);
    if (studentId && context.role === "trainer") {
      const { data: assigned, error: rpcError } = await supabase.rpc("is_assigned_student", {
        p_student_id: studentId,
      });
      if (rpcError) throw rpcError;
      if (!assigned) throw new AppError("FORBIDDEN", "Ese alumno no está asignado a vos");
    }
    if (studentId) {
      const { data: student } = await supabase
        .from("students")
        .select("id")
        .eq("id", studentId)
        .eq("gym_id", context.gymId)
        .maybeSingle();
      if (!student) throw new AppError("VALIDATION_ERROR", "El alumno seleccionado no existe");
    }

    let routineId: string;
    if (input.id) {
      routineId = uuidSchema.parse(input.id);
      const { data: existing } = await supabase
        .from("routines")
        .select("id, status")
        .eq("id", routineId)
        .eq("gym_id", context.gymId)
        .maybeSingle();
      if (!existing) throw new AppError("NOT_FOUND", "No se encontró la rutina");
      if (existing.status !== "draft") {
        throw new AppError("CONFLICT", "Esta rutina ya está publicada. Creá una nueva versión para editarla.");
      }
      const { error } = await supabase
        .from("routines")
        .update({
          student_id: studentId,
          trainer_id: trainerId,
          name: parsed.name,
          goal: nullable(parsed.goal),
          split_type: parsed.split_type,
          start_date: nullable(parsed.start_date),
          end_date: nullable(parsed.end_date),
          is_template: parsed.is_template,
          notes: nullable(parsed.notes),
        })
        .eq("id", routineId)
        .eq("gym_id", context.gymId);
      if (error) throw error;
    } else {
      const { data, error } = await supabase
        .from("routines")
        .insert({
          gym_id: context.gymId,
          student_id: studentId,
          trainer_id: trainerId,
          created_by: context.userId,
          name: parsed.name,
          goal: nullable(parsed.goal),
          split_type: parsed.split_type,
          start_date: nullable(parsed.start_date),
          end_date: nullable(parsed.end_date),
          is_template: parsed.is_template,
          notes: nullable(parsed.notes),
          status: "draft",
          version: 1,
        })
        .select("id")
        .single();
      if (error) throw error;
      routineId = data.id;
    }

    // Se reconstruyen los días y ejercicios del borrador; solo se permite en draft.
    const { error: deleteDaysError } = await supabase
      .from("routine_days")
      .delete()
      .eq("routine_id", routineId)
      .eq("gym_id", context.gymId);
    if (deleteDaysError) throw deleteDaysError;

    for (const day of parsed.days) {
      const { data: dayRow, error: dayError } = await supabase
        .from("routine_days")
        .insert({
          gym_id: context.gymId,
          routine_id: routineId,
          name: day.name,
          day_order: day.day_order,
          weekday: day.weekday ?? null,
          muscle_focus: nullable(day.muscle_focus),
        })
        .select("id")
        .single();
      if (dayError) throw dayError;

      for (const exercise of day.exercises) {
        const { error: exerciseError } = await supabase.from("routine_exercises").insert({
          gym_id: context.gymId,
          routine_day_id: dayRow.id,
          exercise_id: exercise.exercise_id,
          position: exercise.position,
          sets: exercise.sets,
          reps_target: nullable(exercise.reps_target),
          weight_target: exercise.weight_target ?? null,
          rest_seconds: exercise.rest_seconds,
          execution_type: exercise.execution_type,
          superset_group: nullable(exercise.superset_group),
          notes: nullable(exercise.notes),
        });
        if (exerciseError) throw exerciseError;
      }
    }

    revalidateRoutinePaths(routineId, studentId);
    return success({ id: routineId });
  } catch (error) {
    return failure(error);
  }
}

export async function publishRoutineAction(id: string): Promise<ActionResult> {
  try {
    const auth = await getAuthContext();
    const { context } = await authorizeRoutineWrite(auth?.role ?? "student");
    const routineId = uuidSchema.parse(id);
    const supabase = await createClient();

    const { data: routine } = await supabase
      .from("routines")
      .select("id, student_id, is_template, status, version, name")
      .eq("id", routineId)
      .eq("gym_id", context.gymId)
      .maybeSingle();
    if (!routine) throw new AppError("NOT_FOUND", "No se encontró la rutina");
    if (routine.status !== "draft") throw new AppError("CONFLICT", "La rutina ya está publicada");
    if (!routine.is_template && !routine.student_id) {
      throw new AppError(
        "VALIDATION_ERROR",
        "Elegí un alumno antes de publicar, o marcá la rutina como plantilla reutilizable",
      );
    }

    const { data: days } = await supabase
      .from("routine_days")
      .select("id")
      .eq("routine_id", routineId);
    if (!days?.length) throw new AppError("VALIDATION_ERROR", "Agregá al menos un día antes de publicar");

    const dayIds = days.map((d) => d.id);
    const { count: exerciseCount } = await supabase
      .from("routine_exercises")
      .select("id", { count: "exact", head: true })
      .in("routine_day_id", dayIds);
    if (!exerciseCount) throw new AppError("VALIDATION_ERROR", "Cada rutina debe tener al menos un ejercicio");

    if (routine.student_id) {
      const { error: archiveError } = await supabase.rpc("archive_student_routines", {
        p_student_id: routine.student_id,
        p_exclude_routine_id: routineId,
      });
      if (archiveError) throw archiveError;
    }

    const { error } = await supabase
      .from("routines")
      .update({
        status: "published",
        published_at: new Date().toISOString(),
      })
      .eq("id", routineId)
      .eq("gym_id", context.gymId);
    if (error) throw error;

    if (routine.student_id) {
      const { data: student } = await supabase
        .from("students")
        .select("user_id")
        .eq("id", routine.student_id)
        .eq("gym_id", context.gymId)
        .maybeSingle();
      if (student?.user_id) {
        const { error: notifyError } = await supabase.rpc("notify_gym_user", {
          p_user_id: student.user_id,
          p_type: routine.version > 1 ? "routine_updated" : "routine_assigned",
          p_title: routine.version > 1 ? "Rutina actualizada" : "Nueva rutina asignada",
          p_body: routine.name,
          p_payload: { routine_id: routineId },
        });
        if (notifyError) throw notifyError;
        await sendPushToUser({
          gymId: context.gymId,
          userId: student.user_id,
          title: routine.version > 1 ? "Rutina actualizada" : "Nueva rutina asignada",
          body: routine.name,
          url: "/mi",
          tag: routine.version > 1 ? "routine_updated" : "routine_assigned",
        }).catch((err) => {
          console.error("[routines] Push no entregado", err instanceof Error ? err.message : err);
        });
      }
    }

    revalidateRoutinePaths(routineId, routine.student_id);
    return success(undefined);
  } catch (error) {
    return failure(error);
  }
}

export async function createRoutineVersionAction(id: string): Promise<ActionResult<{ id: string }>> {
  try {
    const role = (await getAuthContext())?.role ?? "student";
    const { context, trainerId: ownTrainerId } = await authorizeRoutineWrite(role);
    const sourceId = uuidSchema.parse(id);
    const supabase = await createClient();

    const { data: source } = await supabase
      .from("routines")
      .select("*")
      .eq("id", sourceId)
      .eq("gym_id", context.gymId)
      .maybeSingle();
    if (!source) throw new AppError("NOT_FOUND", "No se encontró la rutina");

    const { data: sourceDays } = await supabase
      .from("routine_days")
      .select("*")
      .eq("routine_id", sourceId)
      .order("day_order");
    const dayIds = (sourceDays ?? []).map((d) => d.id);
    const { data: sourceExercises } = dayIds.length
      ? await supabase.from("routine_exercises").select("*").in("routine_day_id", dayIds)
      : { data: [] };

    const trainerId = isAdminRole(context.role) ? source.trainer_id : ownTrainerId;
    const { data: newRoutine, error } = await supabase
      .from("routines")
      .insert({
        gym_id: context.gymId,
        student_id: source.student_id,
        trainer_id: trainerId,
        created_by: context.userId,
        name: source.name,
        goal: source.goal,
        split_type: source.split_type,
        start_date: source.start_date,
        end_date: source.end_date,
        is_template: source.is_template,
        notes: source.notes,
        status: "draft",
        version: source.version + 1,
      })
      .select("id")
      .single();
    if (error) throw error;

    for (const day of sourceDays ?? []) {
      const { data: dayRow, error: dayError } = await supabase
        .from("routine_days")
        .insert({
          gym_id: context.gymId,
          routine_id: newRoutine.id,
          name: day.name,
          day_order: day.day_order,
          weekday: day.weekday,
          muscle_focus: day.muscle_focus,
        })
        .select("id")
        .single();
      if (dayError) throw dayError;

      const exercises = (sourceExercises ?? []).filter((e) => e.routine_day_id === day.id);
      for (const exercise of exercises) {
        const { error: exerciseError } = await supabase.from("routine_exercises").insert({
          gym_id: context.gymId,
          routine_day_id: dayRow.id,
          exercise_id: exercise.exercise_id,
          position: exercise.position,
          sets: exercise.sets,
          reps_target: exercise.reps_target,
          weight_target: exercise.weight_target,
          rest_seconds: exercise.rest_seconds,
          execution_type: exercise.execution_type,
          superset_group: exercise.superset_group,
          notes: exercise.notes,
        });
        if (exerciseError) throw exerciseError;
      }
    }

    revalidateRoutinePaths(newRoutine.id, source.student_id);
    return success({ id: newRoutine.id });
  } catch (error) {
    return failure(error);
  }
}

export async function deleteRoutineAction(id: string): Promise<ActionResult> {
  try {
    const role = (await getAuthContext())?.role ?? "student";
    const { context } = await authorizeRoutineWrite(role);
    const routineId = uuidSchema.parse(id);
    const supabase = await createClient();
    const { data: routine } = await supabase
      .from("routines")
      .select("id, status, student_id")
      .eq("id", routineId)
      .eq("gym_id", context.gymId)
      .maybeSingle();
    if (!routine) throw new AppError("NOT_FOUND", "No se encontró la rutina");
    if (routine.status !== "draft") {
      throw new AppError("CONFLICT", "Solo se pueden eliminar borradores; las rutinas publicadas conservan su historial");
    }
    const { error } = await supabase
      .from("routines")
      .delete()
      .eq("id", routineId)
      .eq("gym_id", context.gymId);
    if (error) throw error;
    revalidateRoutinePaths(undefined, routine.student_id);
    return success(undefined);
  } catch (error) {
    return failure(error);
  }
}
