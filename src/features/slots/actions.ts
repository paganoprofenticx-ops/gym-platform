"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getAuthContext, requireActionPermission } from "@/lib/auth/guards";
import { can } from "@/lib/auth/permissions";
import { AppError, failure, success, type ActionResult } from "@/lib/errors";
import { DEFAULT_TIMEOUT_MS, withTimeout } from "@/lib/timeout";
import { uuidSchema } from "@/lib/validation/common";
import {
  bookingRequestSchema,
  trainingSlotSchema,
  type BookingRequestInput,
  type TrainingSlotInput,
} from "@/lib/validation/slots";

function nullable(value: string | null | undefined): string | null {
  return value && value.trim().length > 0 ? value.trim() : null;
}

function revalidateSlots(): void {
  revalidatePath("/turnos");
  revalidatePath("/mi");
  revalidatePath("/panel");
}

function mapSlotRpcError(error: unknown): never {
  if (typeof error === "object" && error !== null && "message" in error) {
    const msg = String((error as { message?: string }).message ?? "");
    const code = (error as { code?: string }).code;
    if (code === "42P01" || code === "PGRST205" || code === "PGRST202") {
      throw new AppError(
        "SERVICE_UNAVAILABLE",
        "El módulo de turnos requiere aplicar la migración 0019_training_slots.sql en Supabase.",
      );
    }
    if (msg.includes("cupo máximo")) {
      throw new AppError("CONFLICT", "Este turno ya completó su cupo máximo.");
    }
    if (msg.includes("reserva activa")) {
      throw new AppError("CONFLICT", "Ya tenés un lugar reservado en este turno.");
    }
    if (msg.includes("ya pasó")) {
      throw new AppError("VALIDATION_ERROR", "Este horario ya pasó y no admite nuevas reservas.");
    }
    if (msg.includes("no corresponde al día")) {
      throw new AppError("VALIDATION_ERROR", "La fecha elegida no coincide con el día del turno.");
    }
    if (msg.includes("no está disponible")) {
      throw new AppError("NOT_FOUND", "El turno no está disponible.");
    }
  }
  throw error;
}

export async function saveTrainingSlotAction(
  input: TrainingSlotInput,
): Promise<ActionResult<{ id: string }>> {
  try {
    const context = await requireActionPermission("training_slots:write");
    const parsed = trainingSlotSchema.parse(input);
    const supabase = await createClient();

    const trainerId = nullable(parsed.trainer_id);
    if (trainerId) {
      const { data: trainer } = await supabase
        .from("trainers")
        .select("id")
        .eq("id", trainerId)
        .eq("gym_id", context.gymId)
        .maybeSingle();
      if (!trainer) throw new AppError("VALIDATION_ERROR", "El entrenador seleccionado no pertenece a esta sede");
    }

    const planId = nullable(parsed.plan_id);
    if (planId) {
      const { data: plan } = await supabase
        .from("membership_plans")
        .select("id")
        .eq("id", planId)
        .eq("gym_id", context.gymId)
        .maybeSingle();
      if (!plan) throw new AppError("VALIDATION_ERROR", "El plan seleccionado no pertenece a esta sede");
    }

    const startTime = parsed.start_time.length === 5 ? `${parsed.start_time}:00` : parsed.start_time;
    const row = {
      title: parsed.title,
      modality: parsed.modality,
      weekday: parsed.weekday,
      start_time: startTime,
      duration_minutes: parsed.duration_minutes,
      capacity: parsed.capacity,
      trainer_id: trainerId,
      plan_id: planId,
      location: nullable(parsed.location),
      notes: nullable(parsed.notes),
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
      revalidateSlots();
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
    revalidateSlots();
    return success({ id: data.id });
  } catch (error) {
    return failure(error);
  }
}

export async function toggleTrainingSlotAction(
  slotId: string,
  isActive: boolean,
): Promise<ActionResult> {
  try {
    const context = await requireActionPermission("training_slots:write");
    const id = uuidSchema.parse(slotId);
    const supabase = await createClient();
    const { error } = await withTimeout(
      supabase
        .from("training_slots")
        .update({ is_active: Boolean(isActive) })
        .eq("id", id)
        .eq("gym_id", context.gymId),
      DEFAULT_TIMEOUT_MS,
    );
    if (error) throw error;
    revalidateSlots();
    return success(undefined);
  } catch (error) {
    return failure(error);
  }
}

export async function deleteTrainingSlotAction(slotId: string): Promise<ActionResult> {
  try {
    const context = await requireActionPermission("training_slots:write");
    const id = uuidSchema.parse(slotId);
    const supabase = await createClient();
    const { error } = await withTimeout(
      supabase.from("training_slots").delete().eq("id", id).eq("gym_id", context.gymId),
      DEFAULT_TIMEOUT_MS,
    );
    if (error) throw error;
    revalidateSlots();
    return success(undefined);
  } catch (error) {
    return failure(error);
  }
}

export async function bookTrainingSlotAction(
  input: BookingRequestInput,
): Promise<ActionResult<{ bookingId: string }>> {
  try {
    const context = await getAuthContext();
    if (!context) throw new AppError("UNAUTHORIZED", "Iniciá sesión para reservar");

    const parsed = bookingRequestSchema.parse(input);
    const isStaffBooking = Boolean(parsed.studentId);
    if (isStaffBooking) {
      if (!can(context.role, "training_bookings:manage")) {
        throw new AppError("FORBIDDEN", "No tenés permiso para reservar turnos para otros alumnos");
      }
    } else if (!can(context.role, "training_bookings:book:self")) {
      throw new AppError("FORBIDDEN", "Solo los alumnos pueden auto-agendarse en este flujo");
    }

    const supabase = await createClient();
    const { data, error } = await withTimeout(
      supabase.rpc("book_training_slot", {
        p_slot_id: parsed.slotId,
        p_booking_date: parsed.bookingDate,
        ...(parsed.studentId ? { p_student_id: parsed.studentId } : {}),
      }),
      DEFAULT_TIMEOUT_MS,
      "No se pudo confirmar tu reserva a tiempo. Intentá nuevamente.",
    );
    if (error) mapSlotRpcError(error);

    revalidateSlots();
    return success({ bookingId: String(data) });
  } catch (error) {
    return failure(error);
  }
}

export async function cancelTrainingBookingAction(bookingId: string): Promise<ActionResult> {
  try {
    const context = await getAuthContext();
    if (!context) throw new AppError("UNAUTHORIZED", "Iniciá sesión para cancelar");
    if (
      !can(context.role, "training_bookings:book:self") &&
      !can(context.role, "training_bookings:manage")
    ) {
      throw new AppError("FORBIDDEN", "No tenés permiso para cancelar esta reserva");
    }

    const id = uuidSchema.parse(bookingId);
    const supabase = await createClient();
    const { error } = await withTimeout(
      supabase.rpc("cancel_training_booking", { p_booking_id: id }),
      DEFAULT_TIMEOUT_MS,
      "No se pudo cancelar la reserva a tiempo.",
    );
    if (error) mapSlotRpcError(error);

    revalidateSlots();
    return success(undefined);
  } catch (error) {
    return failure(error);
  }
}

export async function setBookingAttendanceAction(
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
        p_attended: Boolean(attended),
      }),
      DEFAULT_TIMEOUT_MS,
    );
    if (error) mapSlotRpcError(error);

    revalidateSlots();
    return success(undefined);
  } catch (error) {
    return failure(error);
  }
}
