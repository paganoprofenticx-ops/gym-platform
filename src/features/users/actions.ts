"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { createAuthMailerClient } from "@/lib/supabase/mailer";
import { logSystemAudit } from "@/lib/audit";
import { requireActionPermission } from "@/lib/auth/guards";
import { getAppUrl } from "@/lib/env";
import { AppError, failure, success, type ActionResult } from "@/lib/errors";
import { MAIL_TIMEOUT_MS, withTimeout } from "@/lib/timeout";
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

/**
 * Reenvía el correo de invitación (o enlace de recuperación si la cuenta ya existía
 * en Auth pero el usuario no pudo ingresar) desde el panel de administración.
 */
export async function resendUserInviteAction(memberId: string): Promise<ActionResult<{ mode: "invite" | "recovery" }>> {
  try {
    const context = await requireActionPermission("users:invite");
    const id = uuidSchema.parse(memberId);
    const supabase = await createClient();

    const { data: member } = await supabase
      .from("gym_members")
      .select("id, user_id, role")
      .eq("id", id)
      .eq("gym_id", context.gymId)
      .maybeSingle();
    if (!member) throw new AppError("NOT_FOUND", "No se encontró el usuario en esta sede");
    if (member.role === "super_admin" && context.role !== "super_admin") {
      throw new AppError("FORBIDDEN", "No tenés permiso para gestionar este usuario");
    }

    const admin = createAdminClient();
    const { data: authData, error: userError } = await admin.auth.admin.getUserById(member.user_id);
    if (userError || !authData?.user) {
      throw new AppError("NOT_FOUND", "No se encontró la cuenta de autenticación");
    }
    const email = authData.user.email;
    if (!email) {
      throw new AppError("VALIDATION_ERROR", "El usuario no tiene un correo electrónico asociado");
    }

    const appUrl = (getAppUrl() || "http://localhost:3000").replace(/\/$/, "");
    let mode: "invite" | "recovery" = "invite";

    const { error: inviteError } = await withTimeout(
      admin.auth.admin.inviteUserByEmail(email, {
        data: {
          full_name: authData.user.user_metadata?.full_name ?? "",
          role: member.role,
          gym_id: context.gymId,
        },
        redirectTo: `${appUrl}/api/auth/callback?next=/reset-password&type=invite`,
      }),
      MAIL_TIMEOUT_MS,
      "El reenvío de la invitación tardó demasiado. Verificá que el servicio de correo (SMTP) esté conectado.",
    );

    if (inviteError) {
      // Si el usuario ya figura registrado/confirmado en Auth pero su link venció o necesita clave,
      // enviamos un enlace de recuperación para que pueda definir su contraseña e ingresar.
      // Usamos el cliente sin PKCE: si el enlace se generase con `code_challenge`, el
      // `code_verifier` quedaría en el navegador del admin y el invitado no podría abrirlo.
      if (/already been registered|already exists|email_exists/i.test(inviteError.message ?? "")) {
        mode = "recovery";
        const { error: resetError } = await withTimeout(
          createAuthMailerClient().auth.resetPasswordForEmail(email, {
            redirectTo: `${appUrl}/api/auth/callback?next=/reset-password&type=recovery`,
          }),
          MAIL_TIMEOUT_MS,
          "El envío del enlace tardó demasiado. Verificá que el servicio de correo (SMTP) esté conectado.",
        );
        if (resetError) throw resetError;
      } else {
        throw inviteError;
      }
    }

    await logSystemAudit({
      gymId: context.gymId,
      actorUserId: context.userId,
      action: "invite",
      entityType: "auth.user",
      entityId: member.user_id,
      details: { email, role: member.role, resend: true, mode },
    });

    revalidatePath("/usuarios");
    return success({ mode });
  } catch (error) {
    return failure(error);
  }
}

/**
 * Elimina un usuario de la sede (y de `auth.users` si no pertenece a ninguna otra sede).
 * - `super_admin`: puede eliminar cualquier usuario (salvo a sí mismo o al último admin).
 * - `admin` de sede: puede eliminar usuarios pendientes que nunca iniciaron sesión.
 */
export async function deleteUserAction(memberId: string): Promise<ActionResult<{ deletedAuthUser: boolean }>> {
  try {
    const context = await requireActionPermission("users:invite");
    const id = uuidSchema.parse(memberId);
    const admin = createAdminClient();

    const { data: member } = await admin
      .from("gym_members")
      .select("id, user_id, role, status, gym_id")
      .eq("id", id)
      .eq("gym_id", context.gymId)
      .maybeSingle();
    if (!member) throw new AppError("NOT_FOUND", "No se encontró el usuario en esta sede");
    if (member.user_id === context.userId) {
      throw new AppError("CONFLICT", "No podés eliminar tu propio usuario mientras estás conectado");
    }
    if (member.role === "super_admin" && context.role !== "super_admin") {
      throw new AppError("FORBIDDEN", "No podés eliminar a un super administrador");
    }

    if (context.role !== "super_admin") {
      const { data: authData } = await admin.auth.admin.getUserById(member.user_id);
      if (authData?.user?.last_sign_in_at) {
        throw new AppError(
          "FORBIDDEN",
          "Solo el super administrador puede eliminar usuarios que ya iniciaron sesión. Podés desactivarlo cambiando su estado a Inactivo.",
        );
      }
    }

    if (ADMIN_ROLES.includes(member.role) && member.status === "active") {
      const { count } = await admin
        .from("gym_members")
        .select("id", { count: "exact", head: true })
        .eq("gym_id", context.gymId)
        .in("role", ADMIN_ROLES)
        .eq("status", "active");
      if ((count ?? 0) <= 1) {
        throw new AppError("CONFLICT", "No se puede eliminar al último administrador de la sede");
      }
    }

    // Desvinculamos fichas de alumno/entrenador y sede activa antes de borrar la membresía.
    await admin
      .from("user_active_gym")
      .delete()
      .eq("user_id", member.user_id)
      .eq("gym_id", context.gymId);
    await admin
      .from("students")
      .update({ user_id: null })
      .eq("gym_id", context.gymId)
      .eq("user_id", member.user_id);
    await admin
      .from("trainers")
      .update({ user_id: null })
      .eq("gym_id", context.gymId)
      .eq("user_id", member.user_id);

    const { error: deleteMemberError } = await admin
      .from("gym_members")
      .delete()
      .eq("id", id)
      .eq("gym_id", context.gymId);
    if (deleteMemberError) throw deleteMemberError;

    // Verificamos si pertenece a otras sedes; si no, eliminamos también el auth.user.
    const { count: otherMemberships } = await admin
      .from("gym_members")
      .select("id", { count: "exact", head: true })
      .eq("user_id", member.user_id);

    let deletedAuthUser = false;
    if ((otherMemberships ?? 0) === 0) {
      const { error: authDeleteError } = await admin.auth.admin.deleteUser(member.user_id);
      if (!authDeleteError) {
        deletedAuthUser = true;
      } else {
        console.error("[users] No se pudo borrar auth.user tras quitar membresía:", authDeleteError.message);
      }
    }

    await logSystemAudit({
      gymId: context.gymId,
      actorUserId: context.userId,
      action: "delete",
      entityType: "auth.user",
      entityId: member.user_id,
      details: { role: member.role, deleted_auth_user: deletedAuthUser },
    });

    revalidatePath("/usuarios");
    revalidatePath("/alumnos");
    revalidatePath("/entrenadores");
    return success({ deletedAuthUser });
  } catch (error) {
    return failure(error);
  }
}
