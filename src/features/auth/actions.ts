"use server";

import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { createAuthMailerClient } from "@/lib/supabase/mailer";
import { logSystemAudit } from "@/lib/audit";
import { failure, success, type ActionResult, AppError } from "@/lib/errors";
import { getAuthContext, requireActionPermission } from "@/lib/auth/guards";
import { isStaff } from "@/lib/auth/permissions";
import { checkRateLimit, getClientIpFromHeaders } from "@/lib/security";
import { DEFAULT_TIMEOUT_MS, MAIL_TIMEOUT_MS, withTimeout } from "@/lib/timeout";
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

export async function signInAction(input: LoginInput): Promise<ActionResult<string>> {
  try {
    const parsed = loginSchema.parse(input);
    const requestHeaders = await headers();
    const ip = getClientIpFromHeaders(requestHeaders);
    const emailKey = parsed.email.toLowerCase();

    const rateByIp = checkRateLimit({ key: `auth:login:ip:${ip}`, limit: 15, windowMs: 5 * 60_000 });
    const rateByEmail = checkRateLimit({ key: `auth:login:email:${emailKey}`, limit: 8, windowMs: 5 * 60_000 });
    if (!rateByIp.allowed || !rateByEmail.allowed) {
      throw new AppError("RATE_LIMITED", "Demasiados intentos. Esperá unos minutos antes de reintentar");
    }

    const supabase = await createClient();
    const { data, error } = await withTimeout(
      supabase.auth.signInWithPassword(parsed),
      DEFAULT_TIMEOUT_MS,
      "El servidor de autenticación no respondió a tiempo. Verificá tu conexión e intentá nuevamente.",
    );
    if (error) {
      if (error.status === 400 || error.status === 401) {
        throw new AppError("UNAUTHORIZED", "Correo o contraseña incorrectos");
      }
      if (error.status === 429) {
        throw new AppError("RATE_LIMITED", "Demasiados intentos. Esperá unos minutos");
      }
      throw error;
    }

    // Resolvemos el destino aquí para evitar la navegación extra a `/` (que
    // volvía a ejecutar getAuthContext y luego redirigía a /panel o /mi).
    const context = await getAuthContext();
    if (context) {
      await logSystemAudit({
        gymId: context.gymId,
        actorUserId: data.user.id,
        action: "login",
        entityType: "auth.session",
        entityId: data.user.id,
      });
      return success(isStaff(context.role) ? "/panel" : "/mi");
    }

    // Sin contexto activo no dejamos una sesión huérfana ni redirigimos a `/`
    // (que volvería a evaluar la sesión y a redirigir a /login).
    await supabase.auth.signOut();
    throw new AppError(
      "UNAUTHORIZED",
      "Tu cuenta no tiene un gimnasio activo asignado. Pedile acceso al administrador de tu sede.",
    );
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
    const requestHeaders = await headers();
    const ip = getClientIpFromHeaders(requestHeaders);
    const rate = checkRateLimit({ key: `auth:reset:ip:${ip}`, limit: 5, windowMs: 10 * 60_000 });
    if (!rate.allowed) {
      throw new AppError("RATE_LIMITED", "Demasiadas solicitudes. Esperá unos minutos");
    }

    // Cliente sin PKCE: el enlace debe poder abrirse desde cualquier dispositivo,
    // no solo desde el navegador que solicitó el correo.
    const mailer = createAuthMailerClient();
    const appUrl = (process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000").replace(/\/$/, "");
    const { error } = await withTimeout(
      mailer.auth.resetPasswordForEmail(parsed.email, {
        redirectTo: `${appUrl}/api/auth/callback?next=/reset-password&type=recovery`,
      }),
      MAIL_TIMEOUT_MS,
      "El servicio de correo no respondió a tiempo. Es posible que la mensajería no esté conectada todavía.",
    );
    if (error) {
      if (error.status === 429) {
        throw new AppError("RATE_LIMITED", "Demasiadas solicitudes. Esperá unos minutos");
      }
      if (/smtp|error sending|email.*send|mail.*service|not authorized/i.test(error.message ?? "")) {
        throw new AppError(
          "SERVICE_UNAVAILABLE",
          "El servicio de mensajería por correo no está configurado o no responde. Intentá más tarde o contactá al administrador.",
        );
      }
    }

    // Respuesta genérica para evitar enumeración de usuarios.
    return success(undefined);
  } catch (error) {
    return failure(error);
  }
}

/** Inicia flujo OAuth con Google; el callback valida que el usuario haya sido invitado a una sede. */
export async function signInWithGoogleAction(): Promise<ActionResult<{ url: string }>> {
  try {
    const requestHeaders = await headers();
    const ip = getClientIpFromHeaders(requestHeaders);
    const rate = checkRateLimit({ key: `auth:google:ip:${ip}`, limit: 20, windowMs: 5 * 60_000 });
    if (!rate.allowed) {
      throw new AppError("RATE_LIMITED", "Demasiados intentos. Esperá unos minutos antes de reintentar");
    }

    const supabase = await createClient();
    const appUrl = (process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000").replace(/\/$/, "");
    const { data, error } = await withTimeout(
      supabase.auth.signInWithOAuth({
        provider: "google",
        options: {
          redirectTo: `${appUrl}/api/auth/callback?next=/`,
          queryParams: { prompt: "select_account" },
        },
      }),
      DEFAULT_TIMEOUT_MS,
      "No se pudo iniciar la conexión con Google a tiempo. Intentá nuevamente.",
    );
    if (error) throw error;
    if (!data?.url) {
      throw new AppError(
        "SERVICE_UNAVAILABLE",
        "El inicio de sesión con Google no está habilitado en este servidor.",
      );
    }

    return success({ url: data.url });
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

    const { error } = await withTimeout(
      supabase.auth.updateUser({ password: parsed.password }),
      DEFAULT_TIMEOUT_MS,
      "No pudimos actualizar tu contraseña a tiempo. Intentá nuevamente.",
    );
    if (error) throw error;

    const { data: gymId } = await supabase.rpc("current_gym_id");
    if (gymId) {
      await logSystemAudit({
        gymId,
        actorUserId: user.id,
        action: "settings_change",
        entityType: "auth.user",
        entityId: user.id,
        details: { event: "password_updated" },
      });
    }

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

    const { error } = await withTimeout(
      admin.auth.admin.inviteUserByEmail(parsed.email, {
        data: {
          full_name: parsed.fullName,
          role: parsed.role,
          gym_id: context.gymId,
        },
        redirectTo: `${(process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000").replace(/\/$/, "")}/api/auth/callback?next=/reset-password&type=invite`,
      }),
      MAIL_TIMEOUT_MS,
      "El envío de la invitación tardó demasiado. Verificá que el servicio de correo (SMTP) esté conectado.",
    );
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
