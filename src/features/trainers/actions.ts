"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireActionPermission } from "@/lib/auth/guards";
import { AppError, failure, success, type ActionResult } from "@/lib/errors";
import { trainerSchema, type TrainerInput } from "@/lib/validation/gym";
import { uuidSchema } from "@/lib/validation/common";
import type { EntityStatus } from "@/types/database";

export type SaveTrainerInput = TrainerInput & { id?: string };

function nullable(value: string | null | undefined): string | null {
  return value && value.trim().length > 0 ? value.trim() : null;
}

export async function saveTrainerAction(input: SaveTrainerInput): Promise<ActionResult<{ id: string }>> {
  try {
    const context = await requireActionPermission("trainers:write");
    const parsed = trainerSchema.parse(input);
    const supabase = await createClient();

    if (parsed.user_id) {
      const { data: member } = await supabase
        .from("gym_members")
        .select("user_id")
        .eq("gym_id", context.gymId)
        .eq("user_id", parsed.user_id)
        .eq("role", "trainer")
        .eq("status", "active")
        .maybeSingle();
      if (!member) throw new AppError("VALIDATION_ERROR", "El usuario no pertenece al gimnasio como entrenador");
    }

    const row = {
      user_id: nullable(parsed.user_id),
      first_name: parsed.first_name,
      last_name: parsed.last_name,
      dni: nullable(parsed.dni),
      phone: nullable(parsed.phone),
      email: nullable(parsed.email),
      specialties: parsed.specialties,
      bio: nullable(parsed.bio),
      status: parsed.status,
      hired_at: parsed.hired_at || new Date().toISOString().slice(0, 10),
    };

    if (input.id) {
      const id = uuidSchema.parse(input.id);
      const { data, error } = await supabase
        .from("trainers")
        .update(row)
        .eq("id", id)
        .eq("gym_id", context.gymId)
        .select("id")
        .maybeSingle();
      if (error) throw error;
      if (!data) throw new AppError("NOT_FOUND", "No se encontró el entrenador");
      revalidatePath("/entrenadores");
      return success({ id: data.id });
    }

    const { data, error } = await supabase
      .from("trainers")
      .insert({ ...row, gym_id: context.gymId })
      .select("id")
      .single();
    if (error) throw error;
    revalidatePath("/entrenadores");
    return success({ id: data.id });
  } catch (error) {
    return failure(error);
  }
}

const VALID_STATUSES: readonly EntityStatus[] = ["active", "inactive", "suspended"];

export async function setTrainerStatusAction(id: string, status: EntityStatus): Promise<ActionResult> {
  try {
    const context = await requireActionPermission("trainers:write");
    if (!VALID_STATUSES.includes(status)) {
      throw new AppError("VALIDATION_ERROR", "Estado inválido");
    }
    const trainerId = uuidSchema.parse(id);
    const supabase = await createClient();
    const { error } = await supabase
      .from("trainers")
      .update({ status })
      .eq("id", trainerId)
      .eq("gym_id", context.gymId);
    if (error) throw error;
    revalidatePath("/entrenadores");
    return success(undefined);
  } catch (error) {
    return failure(error);
  }
}
