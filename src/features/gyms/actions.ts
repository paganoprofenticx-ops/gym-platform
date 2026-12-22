"use server";

import { revalidatePath } from "next/cache";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { logSystemAudit } from "@/lib/audit";
import { requireActionPermission } from "@/lib/auth/guards";
import { AppError, failure, success, type ActionResult } from "@/lib/errors";
import { uuidSchema } from "@/lib/validation/common";
import { gymSchema, type GymInput } from "@/lib/validation/gym";

/** Crea un gimnasio y registra al super_admin actual como dueño de plataforma. */
export async function createGymAction(input: GymInput): Promise<ActionResult<string>> {
  try {
    const context = await requireActionPermission("gyms:manage");
    const parsed = gymSchema.parse(input);
    const admin = createAdminClient();

    const { data: gym, error } = await admin
      .from("gyms")
      .insert({ name: parsed.name, slug: parsed.slug })
      .select("id, name, slug")
      .single();
    if (error) {
      if (error.code === "23505") {
        throw new AppError("CONFLICT", "Ese identificador (slug) ya está en uso");
      }
      throw error;
    }

    const { error: memberError } = await admin.from("gym_members").insert({
      gym_id: gym.id,
      user_id: context.userId,
      role: "super_admin",
      status: "active",
    });
    if (memberError) throw memberError;

    await logSystemAudit({
      gymId: gym.id,
      actorUserId: context.userId,
      action: "insert",
      entityType: "gyms",
      entityId: gym.id,
      details: { name: gym.name, slug: gym.slug },
    });

    revalidatePath("/", "layout");
    return success(gym.id);
  } catch (error) {
    return failure(error);
  }
}

export async function updateGymAction(gymId: string, input: GymInput): Promise<ActionResult> {
  try {
    const context = await requireActionPermission("gyms:manage");
    const id = uuidSchema.parse(gymId);
    const parsed = gymSchema.parse(input);
    const admin = createAdminClient();

    const { error } = await admin
      .from("gyms")
      .update({ name: parsed.name, slug: parsed.slug })
      .eq("id", id);
    if (error) {
      if (error.code === "23505") {
        throw new AppError("CONFLICT", "Ese identificador (slug) ya está en uso");
      }
      throw error;
    }

    await logSystemAudit({
      gymId: id,
      actorUserId: context.userId,
      action: "update",
      entityType: "gyms",
      entityId: id,
      details: { name: parsed.name, slug: parsed.slug },
    });

    revalidatePath("/", "layout");
    return success(undefined);
  } catch (error) {
    return failure(error);
  }
}

/** Solo permite borrar gimnasios vacíos (sin personas ni datos de negocio). */
export async function deleteGymAction(gymId: string): Promise<ActionResult> {
  try {
    const context = await requireActionPermission("gyms:manage");
    const id = uuidSchema.parse(gymId);
    if (id === context.gymId) {
      throw new AppError("CONFLICT", "No podés borrar el gimnasio que tenés activo");
    }
    const admin = createAdminClient();

    const { data: gym } = await admin.from("gyms").select("name, slug").eq("id", id).maybeSingle();
    if (!gym) throw new AppError("NOT_FOUND", "No se encontró el gimnasio");

    const { count: students } = await admin
      .from("students")
      .select("id", { count: "exact", head: true })
      .eq("gym_id", id);
    const { count: trainers } = await admin
      .from("trainers")
      .select("id", { count: "exact", head: true })
      .eq("gym_id", id);
    if ((students ?? 0) > 0 || (trainers ?? 0) > 0) {
      throw new AppError("CONFLICT", "El gimnasio tiene alumnos o entrenadores; no se puede borrar");
    }

    const { error } = await admin.from("gyms").delete().eq("id", id);
    if (error) throw error;

    await logSystemAudit({
      gymId: context.gymId,
      actorUserId: context.userId,
      action: "delete",
      entityType: "gyms",
      entityId: id,
      details: { name: gym.name, slug: gym.slug },
    });

    revalidatePath("/", "layout");
    return success(undefined);
  } catch (error) {
    return failure(error);
  }
}

/** Cambia el gimnasio activo mediante el RPC SECURITY DEFINER (valida permisos en BD). */
export async function switchGymAction(gymId: string): Promise<ActionResult> {
  try {
    await requireActionPermission("gyms:manage");
    const id = uuidSchema.parse(gymId);
    const supabase = await createClient();
    const { error } = await supabase.rpc("select_active_gym", { p_gym_id: id });
    if (error) throw error;

    revalidatePath("/", "layout");
    return success(undefined);
  } catch (error) {
    return failure(error);
  }
}
