"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireActionPermission } from "@/lib/auth/guards";
import { AppError, failure, success, type ActionResult } from "@/lib/errors";
import { studentSchema, type StudentInput } from "@/lib/validation/gym";
import { uuidSchema } from "@/lib/validation/common";
import type { EntityStatus } from "@/types/database";

export type SaveStudentInput = StudentInput & { id?: string };

function nullable(value: string | null | undefined): string | null {
  return value && value.trim().length > 0 ? value.trim() : null;
}

export async function saveStudentAction(input: SaveStudentInput): Promise<ActionResult<{ id: string }>> {
  try {
    const context = await requireActionPermission("students:write");
    const parsed = studentSchema.parse(input);
    const supabase = await createClient();

    if (parsed.trainer_id) {
      const { data: trainer } = await supabase
        .from("trainers")
        .select("id")
        .eq("id", parsed.trainer_id)
        .eq("gym_id", context.gymId)
        .maybeSingle();
      if (!trainer) throw new AppError("VALIDATION_ERROR", "El entrenador seleccionado no existe");
    }

    if (parsed.user_id) {
      const { data: member } = await supabase
        .from("gym_members")
        .select("user_id")
        .eq("gym_id", context.gymId)
        .eq("user_id", parsed.user_id)
        .eq("role", "student")
        .eq("status", "active")
        .maybeSingle();
      if (!member) throw new AppError("VALIDATION_ERROR", "El usuario no pertenece al gimnasio como alumno");
    }

    const row = {
      user_id: nullable(parsed.user_id),
      first_name: parsed.first_name,
      last_name: parsed.last_name,
      dni: parsed.dni,
      birth_date: nullable(parsed.birth_date),
      phone: nullable(parsed.phone),
      email: nullable(parsed.email),
      address: nullable(parsed.address),
      trainer_id: nullable(parsed.trainer_id),
      status: parsed.status,
      notes: nullable(parsed.notes),
    };

    if (input.id) {
      const id = uuidSchema.parse(input.id);
      const { data, error } = await supabase
        .from("students")
        .update(row)
        .eq("id", id)
        .eq("gym_id", context.gymId)
        .select("id")
        .maybeSingle();
      if (error) throw error;
      if (!data) throw new AppError("NOT_FOUND", "No se encontró el alumno");
      revalidatePath("/alumnos");
      revalidatePath(`/alumnos/${id}`);
      revalidatePath("/panel");
      return success({ id: data.id });
    }

    const { data, error } = await supabase
      .from("students")
      .insert({ ...row, gym_id: context.gymId })
      .select("id")
      .single();
    if (error) throw error;
    revalidatePath("/alumnos");
    revalidatePath("/panel");
    return success({ id: data.id });
  } catch (error) {
    return failure(error);
  }
}

const VALID_STATUSES: readonly EntityStatus[] = ["active", "inactive", "suspended"];

export async function setStudentStatusAction(
  id: string,
  status: EntityStatus,
): Promise<ActionResult> {
  try {
    const context = await requireActionPermission("students:write");
    if (!VALID_STATUSES.includes(status)) {
      throw new AppError("VALIDATION_ERROR", "Estado inválido");
    }
    const studentId = uuidSchema.parse(id);
    const supabase = await createClient();
    const { error } = await supabase
      .from("students")
      .update({ status })
      .eq("id", studentId)
      .eq("gym_id", context.gymId);
    if (error) throw error;
    revalidatePath("/alumnos");
    revalidatePath(`/alumnos/${studentId}`);
    revalidatePath("/panel");
    return success(undefined);
  } catch (error) {
    return failure(error);
  }
}

export async function deleteStudentAction(id: string): Promise<ActionResult> {
  try {
    const context = await requireActionPermission("students:write");
    const studentId = uuidSchema.parse(id);
    const supabase = await createClient();
    const { error } = await supabase
      .from("students")
      .delete()
      .eq("id", studentId)
      .eq("gym_id", context.gymId);
    if (error) throw error;
    revalidatePath("/alumnos");
    revalidatePath("/panel");
    return success(undefined);
  } catch (error) {
    return failure(error);
  }
}
