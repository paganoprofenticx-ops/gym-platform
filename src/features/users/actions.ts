"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireActionPermission } from "@/lib/auth/guards";
import { AppError, failure, success, type ActionResult } from "@/lib/errors";
import { uuidSchema } from "@/lib/validation/common";
import type { EntityStatus, MemberRole } from "@/types/database";

const ROLES: MemberRole[] = ["super_admin", "admin", "trainer", "student"];
const STATUSES: EntityStatus[] = ["active", "inactive", "suspended"];
const ADMIN_ROLES: MemberRole[] = ["super_admin", "admin"];

async function assertNotLastAdmin(
  supabase: Awaited<ReturnType<typeof createClient>>,
  gymId: string,
  member: { id: string; user_id: string; role: MemberRole; status: EntityStatus },
  nextRole: MemberRole,
  nextStatus: EntityStatus,
) {
  const demotesAdmin =
    ADMIN_ROLES.includes(member.role) &&
    member.status === "active" &&
    (!ADMIN_ROLES.includes(nextRole) || nextStatus !== "active");
  if (!demotesAdmin) return;

  const { count, error } = await supabase
    .from("gym_members")
    .select("id", { count: "exact", head: true })
    .eq("gym_id", gymId)
    .in("role", ADMIN_ROLES)
    .eq("status", "active");
  if (error) throw error;
  if ((count ?? 0) <= 1) {
    throw new AppError("CONFLICT", "No se puede desactivar ni cambiar el rol del último administrador");
  }
}

export async function updateMemberRoleAction(
  memberId: string,
  role: MemberRole,
): Promise<ActionResult> {
  try {
    const context = await requireActionPermission("users:invite");
    if (!ROLES.includes(role)) throw new AppError("VALIDATION_ERROR", "Rol inválido");
    if (role === "super_admin" && context.role !== "super_admin") {
      throw new AppError("FORBIDDEN", "Solo un super administrador puede asignar el rol de super administrador");
    }
    const id = uuidSchema.parse(memberId);
    const supabase = await createClient();

    const { data: member } = await supabase
      .from("gym_members")
      .select("id, user_id, role, status")
      .eq("id", id)
      .eq("gym_id", context.gymId)
      .maybeSingle();
    if (!member) throw new AppError("NOT_FOUND", "No se encontró el miembro");
    if (member.role === "super_admin" && context.role !== "super_admin") {
      throw new AppError("FORBIDDEN", "No podés modificar el rol de un super administrador");
    }
    if (member.role === role) return success(undefined);

    await assertNotLastAdmin(supabase, context.gymId, member, role, member.status);

    const { error } = await supabase
      .from("gym_members")
      .update({ role })
      .eq("id", id)
      .eq("gym_id", context.gymId);
    if (error) {
      if (error.code === "42501") {
        throw new AppError("FORBIDDEN", "No se puede modificar el último administrador");
      }
      throw error;
    }

    revalidatePath("/usuarios");
    return success(undefined);
  } catch (error) {
    return failure(error);
  }
}

export async function setMemberStatusAction(
  memberId: string,
  status: EntityStatus,
): Promise<ActionResult> {
  try {
    const context = await requireActionPermission("users:invite");
    if (!STATUSES.includes(status)) throw new AppError("VALIDATION_ERROR", "Estado inválido");
    const id = uuidSchema.parse(memberId);
    const supabase = await createClient();

    const { data: member } = await supabase
      .from("gym_members")
      .select("id, user_id, role, status")
      .eq("id", id)
      .eq("gym_id", context.gymId)
      .maybeSingle();
    if (!member) throw new AppError("NOT_FOUND", "No se encontró el miembro");
    if (member.role === "super_admin" && context.role !== "super_admin") {
      throw new AppError("FORBIDDEN", "No podés modificar el estado de un super administrador");
    }
    if (member.status === status) return success(undefined);

    await assertNotLastAdmin(supabase, context.gymId, member, member.role, status);

    const { error } = await supabase
      .from("gym_members")
      .update({ status })
      .eq("id", id)
      .eq("gym_id", context.gymId);
    if (error) {
      if (error.code === "42501") {
        throw new AppError("FORBIDDEN", "No se puede desactivar el último administrador");
      }
      throw error;
    }

    revalidatePath("/usuarios");
    return success(undefined);
  } catch (error) {
    return failure(error);
  }
}
