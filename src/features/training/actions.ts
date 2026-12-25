"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getAuthContext, requireActionPermission } from "@/lib/auth/guards";
import { AppError, failure, success, toAppError, type ActionResult } from "@/lib/errors";
import { DEFAULT_TIMEOUT_MS, withTimeout } from "@/lib/timeout";
import { uuidSchema } from "@/lib/validation/common";
import {
  bookTrainingSlotSchema,
  cancelTrainingBookingSchema,
  saveTrainingSlotSchema,
  type TrainingSlotInput,
} from "@/lib/validation/training";

export type SaveTrainingSlotInput = TrainingSlotInput & { id?: string };

/**
 * Traduce mensajes de dominio emitidos por las funciones SECURITY DEFINER
 * sin exponer detalles internos de PostgreSQL.
 */
function mapTrainingRpcError(error: unknown): AppError {
  const message =
    typeof error === "object" && error !== null && "message" in error
      ? String((error as { message?: unknown }).message ?? "")
      : "";
  if (
    message.includes("cupo máximo") ||
    message.includes("Ya tenés un turno reservado")
  ) {
    return new AppError("CONFLICT", message);
  }
  if (
    message.includes("membresía activa") ||
    message.includes("otro plan") ||
    message.includes("día de este turno") ||
    message.includes("próximos 60 días") ||
    message.includes("ya comenzó") ||
    message.includes("no está disponible") ||
    message.includes("ya fue cancelada") ||
    message.includes("asistida") ||
    message.includes("no está activo")
  ) {
    return new AppError("VALIDATION_ERROR", message);
  }
  if (
    message.includes("permiso") ||
    message.includes("otro gimnasio") ||
    message.includes("asignado")
  ) {
    return new AppError("FORBIDDEN", message);
  }
  return toAppError(error);
}

function revalidateTraining(): void {
  revalidatePath("/turnos");
  revalidatePath("/mi");
}

export async function saveTrainingSlotAction(
  input: SaveTrainingSlotInput,
): Promise<ActionResult<{ id: string }>> {
  try {
    const context = await requireActionPermission("training_slots:write");
    const parsed = saveTrainingSlotSchema.parse(input);
    const supabase = await createClient();

    if (parsed.trainer_id) {
      const { data: trainer } = await withTimeout(
        supabase
          .from("trainers")
          .select("id")
          .eq("gym_id", context.gymId)
          .eq("id", parsed.trainer_id)
          .maybeSingle(),
        DEFAULT_TIMEOUT_MS,
        "No se pudo verificar el entrenador a tiempo.",
      );
      if (!trainer) {
        throw new AppError("VALIDATION_ERROR", "El entrenador seleccionado no pertenece a esta sede");
      }
    }

    if (parsed.plan_id) {
      const { data: plan } = await withTimeout(
        supabase
          .from("membership_plans")
          .select("id")
          .eq("gym_id", context.gymId)
          .eq("id", parsed.plan_id)
          .maybeSingle(),
        DEFAULT_TIMEOUT_MS,
        "No se pudo verificar el plan a tiempo.",
      );
      if (!plan) {
        throw new AppError("VALIDATION_ERROR", "El plan seleccionado no pertenece a esta sede");
      }
    }

    const row = {
      title: parsed.title,
      modality: parsed.modality,
      weekday: parsed.weekday,
      start_time: `${parsed.start_time}:00`,
      duration_minutes: parsed.duration_minutes,
      capacity: parsed.capacity,
      trainer_id: parsed.trainer_id ?? null,
      plan_id: parsed.plan_id ?? null,
      location: parsed.location ?? null,
      notes: parsed.notes ?? null,
      is_active: parsed.is_active,
    };

    if (parsed.id) {
      const { data, error } = await withTimeout(
        supabase
          .from("training_slots")
          .update(row)
          .eq("id", parsed.id)
          .eq("gym_id", context.gymId)
          .select("id")
          .maybeSingle(),
        DEFAULT_TIMEOUT_MS,
        "No se pudo guardar el turno a tiempo.",
      );
      if (error) throw error;
      if (!data) throw new AppError("NOT_FOUND", "No se encontró el turno");
      revalidateTraining();
      return success({ id: data.id });
    }

    const { data, error } = await withTimeout(
      supabase
        .from("training_slots")
        .insert({ ...row, gym_id: context.gymId })
        .select("id")
        .single(),
      DEFAULT_TIMEOUT_MS,
      "No se pudo crear el turno a tiempo.",
    );
    if (error) throw error;
    revalidateTraining();
    return success({ id: data.id });
  } catch (error) {
    return failure(error);
  }
}

export async function setTrainingSlotActiveAction(
  id: string,
  isActive: boolean,
): Promise<ActionResult> {
  try {
    const context = await requireActionPermission("training_slots:write");
    const slotId = uuidSchema.parse(id);
    const supabase = await createClient();
    const { data, error } = await withTimeout(
      supabase
        .from("training_slots")
        .update({ is_active: isActive })
        .eq("id", slotId)
        .eq("id", id)
        .eq("gym_id", context.gymId)
        .select("id")
        .maybeSingle(),
      DEFAULT_TIMEOUT_MS,
      "No se pudo actualizar el turno a tiempo.",
    );
    if (error) throw error;
    if (!data) throw new AppError("NOT_FOUND", "No se encontró el turno");
    revalidateTraining();
    return success(undefined);
  } catch (error) {
    return failure(error);
  }
}

export async function bookTrainingSlotAction(input: {
  slotId: string;
  bookingDate: string;
  studentId?: string;
}): Promise<ActionResult<{ id: string }>> {
  try {
    const parsed = bookTrainingSlotSchema.parse(input);
    const context = await getAuthContext();
    if (!context) throw new AppError("UNAUTHORIZED", "Iniciá sesión para reservar un turno");

    if (parsed.studentId) {
      if (context.role === "student") {
        throw new AppError("FORBIDDEN", "No tenés permiso para reservar en nombre de otro alumno");
      }
    } else if (context.role !== "student") {
      throw new AppError("FORBIDDEN", "Indicá un alumno para registrar una reserva");
    }

    const supabase = await createClient();
    const { data, error } = await withTimeout(
      supabase.rpc("book_training_slot", {
        p_slot_id: parsed.slotId,
        p_booking_date: parsed.bookingDate,
        ...(parsed.studentId ? { p_student_id: parsed.studentId } : {}),
      }),
      DEFAULT_TIMEOUT_MS,
      "No se pudo reservar el turno a tiempo. Intentá nuevamente.",
    );
    if (error) throw mapTrainingRpcError(error);
    revalidateTraining();
    return success({ id: data as string });
  } catch (error) {
    return failure(error instanceof AppError ? error : mapTrainingRpcError(error));
  }
}

export async function cancelTrainingBookingAction(input: {
  bookingId: string;
}): Promise<ActionResult> {
  try {
    const parsed = cancelTrainingBookingSchema.parse(input);
    const context = await getAuthContext();
    if (!context) throw new AppError("UNAUTHORIZED", "Iniciá sesión para cancelar un turno");

    const supabase = await createClient();
    const { error } = await withTimeout(
      supabase.rpc("cancel_training_booking", { p_booking_id: parsed.bookingId }),
      DEFAULT_TIMEOUT_MS,
      "No se pudo cancelar el turno a tiempo. Intentá nuevamente.",
    );
    if (error) throw mapTrainingRpcError(error);
    revalidateTraining();
    return success(undefined);
  } catch (error) {
    return failure(error instanceof AppError ? error : mapTrainingRpcError(error));
  }
}

export async function setTrainingBookingAttendanceAction(
  bookingId: string,
  attended: boolean,
): Promise<ActionResult> {
  try {
    await requireActionPermission("training_bookings:manage");
    const id = uuidSchema.parse(bookingId);
    const supabase = await createClient();
    const { error } = await withTimeout(
      supabase.rpc("set_training_booking_attendance", {
        p_booking_id: id,
        p_attended: attended,
      }),
      DEFAULT_TIMEOUT_MS,
      "No se pudo registrar la asistencia a tiempo.",
    );
    if (error) throw mapTrainingRpcError(error);
    revalidateTraining();
    return success(undefined);
  } catch (error) {
    return failure(error instanceof AppError ? error : mapTrainingRpcError(error));
  }
}
