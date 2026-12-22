"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { logSystemAudit } from "@/lib/audit";
import { failure, success, type ActionResult, AppError } from "@/lib/errors";
import { requireActionPermission } from "@/lib/auth/guards";
import {
  forgotPasswordSchema,
  inviteUserSchema,
  loginSchema,
  resetPasswordSchema,
  type ForgotPasswordInput,
  type InviteUserInput,
  type LoginInput,
  type ResetPasswordInput,
} from "@/lib/validation/auth";

export async function signInAction(input: LoginInput): Promise<ActionResult> {
  try {
    const parsed = loginSchema.parse(input);
    const supabase = await createClient();
    const { data, error } = await supabase.auth.signInWithPassword(parsed);
    if (error) {
      if (error.status === 400 || error.status === 401) {
        throw new AppError("UNAUTHORIZED", "Correo o contraseña incorrectos");
      }
      if (error.status === 429) {
        throw new AppError("RATE_LIMITED", "Demasiados intentos. Esperá unos minutos");
      }
      throw error;
    }

    const { data: gymId } = await supabase.rpc("current_gym_id");
    if (gymId) {
      await logSystemAudit({
        gymId,
        actorUserId: data.user.id,
        action: "login",
        entityType: "auth.session",
        entityId: data.user.id,
      });
    }

    return success(undefined);
  } catch (error) {
    return failure(error);
  }
}

export async function signOutAction(): Promise<void> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (user) {
    const { data: gymId } = await supabase.rpc("current_gym_id");
    if (gymId) {
      await logSystemAudit({
        gymId,
        actorUserId: user.id,
        action: "logout",
        entityType: "auth.session",
        entityId: user.id,
      });
    }
  }

  await supabase.auth.signOut();
  redirect("/login");
}

export async function requestPasswordResetAction(
  input: ForgotPasswordInput,
): Promise<ActionResult> {
  try {
    const parsed = forgotPasswordSchema.parse(input);
    const supabase = await createClient();
    const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";
    const { error } = await supabase.auth.resetPasswordForEmail(parsed.email, {
      redirectTo: `${appUrl}/auth/callback?next=/reset-password`,
    });
    if (error) throw error;

    // Respuesta genérica para no revelar si el correo existe.
    return success(undefined);
  } catch (error) {
    return failure(error);
  }
}

export async function updatePasswordAction(input: ResetPasswordInput): Promise<ActionResult> {
  try {
    const parsed = resetPasswordSchema.parse(input);
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) throw new AppError("UNAUTHORIZED", "Sesión inválida o expirada");

    const { error } = await supabase.auth.updateUser({ password: parsed.password });
    if (error) throw error;

    return success(undefined);
  } catch (error) {
    return failure(error);
  }
}

/** Alta de usuarios por invitación: solo administradores (signup público desactivado). */
export async function inviteUserAction(input: InviteUserInput): Promise<ActionResult> {
  try {
    const context = await requireActionPermission("users:invite");
    const parsed = inviteUserSchema.parse(input);
    if (parsed.role === "super_admin" && context.role !== "super_admin") {
      throw new AppError("FORBIDDEN", "Solo un super administrador puede invitar a otro super administrador");
    }
    const admin = createAdminClient();

    const { error } = await admin.auth.admin.inviteUserByEmail(parsed.email, {
      data: {
        full_name: parsed.fullName,
        role: parsed.role,
        gym_id: context.gymId,
      },
      redirectTo: `${process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000"}/auth/callback?next=/reset-password`,
    });
    if (error) throw error;

    await logSystemAudit({
      gymId: context.gymId,
      actorUserId: context.userId,
      action: "invite",
      entityType: "auth.user",
      details: { email: parsed.email, role: parsed.role },
    });

    return success(undefined);
  } catch (error) {
    return failure(error);
  }
}
