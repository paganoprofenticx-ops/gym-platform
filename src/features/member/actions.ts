"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireActionPermission } from "@/lib/auth/guards";
import { hasActiveStudentMembership } from "@/lib/auth/membership";
import { logSystemAudit } from "@/lib/audit";
import { AppError, failure, success, type ActionResult } from "@/lib/errors";
import { uuidSchema } from "@/lib/validation/common";
import {
  measurementSchema,
  offlineWorkoutSchema,
  type MeasurementInput,
  type OfflineWorkout,
} from "@/lib/validation/member";
import { workoutExerciseId, workoutSetClientId } from "@/lib/offline/ids";

/**
 * Sincroniza un entrenamiento creado/editado sin conexión. Idempotente por
 * `(gym_id, client_uuid)` y `(workout_exercise_id, client_id)`: reintentar el
 * mismo payload nunca duplica sesiones, ejercicios ni series.
 */
export async function syncWorkoutAction(
  input: OfflineWorkout,
): Promise<ActionResult<{ sessionId: string; skipped: boolean }>> {
  try {
    const context = await requireActionPermission("workouts:write:self");
    const parsed = offlineWorkoutSchema.parse(input);
    const supabase = await createClient();

    const [{ data: studentId, error: studentError }, { data: existing }] = await Promise.all([
      supabase.rpc("my_student_id"),
      supabase
        .from("workout_sessions")
        .select("id, status, version")
        .eq("gym_id", context.gymId)
        .eq("client_uuid", parsed.client_uuid)
        .maybeSingle(),
    ]);
    if (studentError) throw studentError;
    if (!studentId) throw new AppError("FORBIDDEN", "Tu usuario no está vinculado a un alumno");
    // Se permiten actualizaciones de sesiones ya registradas, pero no nuevas sin membresía vigente.
    if (!existing && !(await hasActiveStudentMembership(supabase, context.gymId, studentId))) {
      throw new AppError("FORBIDDEN", "Necesitás una membresía activa para registrar entrenamientos");
    }

    // Si el servidor ya tiene la sesión finalizada, gana la versión del servidor.
    if (existing?.status === "completed") {
      return success({ sessionId: existing.id, skipped: true });
    }

    if (parsed.routine_id) {
      const { data: routine } = await supabase
        .from("routines")
        .select("id, version")
        .eq("id", parsed.routine_id)
        .eq("student_id", studentId)
        .eq("status", "published")
        .maybeSingle();
      if (!routine) throw new AppError("NOT_FOUND", "No se encontró la rutina asignada");
    }

    const exerciseIds = [...new Set(parsed.exercises.map((item) => item.exercise_id))];
    if (exerciseIds.length) {
      const { count } = await supabase
        .from("exercises")
        .select("id", { count: "exact", head: true })
        .in("id", exerciseIds);
      if (count !== exerciseIds.length) {
        throw new AppError("VALIDATION_ERROR", "Alguno de los ejercicios no está disponible");
      }
    }

    const { data: session, error: sessionError } = await supabase
      .from("workout_sessions")
      .upsert(
        {
          gym_id: context.gymId,
          student_id: studentId,
          routine_id: parsed.routine_id,
          routine_version: parsed.routine_version,
          status: parsed.status,
          started_at: parsed.started_at,
          finished_at: parsed.finished_at,
          notes: parsed.notes,
          client_uuid: parsed.client_uuid,
          device_id: parsed.device_id,
          version: (existing?.version ?? 0) + 1,
          base_version: existing?.version ?? 0,
        },
        { onConflict: "gym_id,client_uuid" },
      )
      .select("id")
      .single();
    if (sessionError) throw sessionError;

    for (const exercise of parsed.exercises) {
      const workoutExerciseIdValue = workoutExerciseId(parsed.client_uuid, exercise.position);
      const { error: weError } = await supabase.from("workout_exercises").upsert(
        {
          id: workoutExerciseIdValue,
          gym_id: context.gymId,
          session_id: session.id,
          routine_exercise_id: exercise.routine_exercise_id,
          exercise_id: exercise.exercise_id,
          position: exercise.position,
          notes: exercise.notes,
        },
        { onConflict: "id" },
      );
      if (weError) throw weError;

      const sets = exercise.sets.map((set) => ({
        gym_id: context.gymId,
        workout_exercise_id: workoutExerciseIdValue,
        set_number: set.set_number,
        reps_done: set.reps_done,
        weight: set.weight,
        rpe: set.rpe,
        rest_seconds: set.rest_seconds,
        completed: set.completed,
        completed_at: set.completed_at,
        client_id: workoutSetClientId(parsed.client_uuid, exercise.position, set.set_number),
        updated_at_client: set.updated_at_client,
      }));
      const { error: setsError } = await supabase
        .from("workout_sets")
        .upsert(sets, { onConflict: "workout_exercise_id,client_id" });
      if (setsError) throw setsError;
    }

    if (parsed.status === "completed") {
      await logSystemAudit({
        gymId: context.gymId,
        actorUserId: context.userId,
        action: "sync",
        entityType: "workout_sessions",
        entityId: session.id,
        details: { client_uuid: parsed.client_uuid, exercises: parsed.exercises.length },
      });
    }

    revalidatePath("/mi");
    return success({ sessionId: session.id, skipped: false });
  } catch (error) {
    return failure(error);
  }
}

/** Registra una medición corporal del alumno autenticado. */
export async function saveMeasurementAction(input: MeasurementInput): Promise<ActionResult<string>> {
  try {
    const context = await requireActionPermission("progress:write:self");
    const parsed = measurementSchema.parse(input);
    const supabase = await createClient();
    const { data: studentId, error: studentError } = await supabase.rpc("my_student_id");
    if (studentError) throw studentError;
    if (!studentId) throw new AppError("FORBIDDEN", "Tu usuario no está vinculado a un alumno");
    if (!(await hasActiveStudentMembership(supabase, context.gymId, studentId))) {
      throw new AppError("FORBIDDEN", "Necesitás una membresía activa para registrar mediciones");
    }

    const { data: row, error } = await supabase
      .from("body_measurements")
      .insert({
        gym_id: context.gymId,
        student_id: studentId,
        measured_at: parsed.measured_at,
        weight: parsed.weight,
        height_cm: parsed.height_cm,
        body_fat_pct: parsed.body_fat_pct,
        waist_cm: parsed.waist_cm,
        notes: parsed.notes,
      })
      .select("id")
      .single();
    if (error) throw error;

    revalidatePath("/mi");
    return success(row.id);
  } catch (error) {
    return failure(error);
  }
}

/** Marca como leída una notificación propia (trigger impide otros cambios). */
export async function markNotificationReadAction(id: string): Promise<ActionResult> {
  try {
    await requireActionPermission("notifications:update:self");
    const uuid = uuidSchema.parse(id);
    const supabase = await createClient();
    const { error } = await supabase
      .from("notifications")
      .update({ read_at: new Date().toISOString() })
      .eq("id", uuid)
      .is("read_at", null);
    if (error) throw error;

    revalidatePath("/mi");
    return success(undefined);
  } catch (error) {
    return failure(error);
  }
}
