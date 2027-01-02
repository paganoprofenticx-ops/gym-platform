import type { EmailOtpType } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { logSystemAudit } from "@/lib/audit";
import { AppError } from "@/lib/errors";
import { sanitizeRedirectPath } from "@/lib/security";
import { bindAuthSessionToCurrentTenant } from "@/lib/tenancy/session";

/** Incluye `magiclink` (deprecado por Supabase pero aún usado en plantillas antiguas). */
export const OTP_TYPES = new Set<EmailOtpType>([
  "signup",
  "invite",
  "magiclink",
  "recovery",
  "email_change",
  "email",
]);

export function parseOtpType(raw: string | null | undefined): EmailOtpType | null {
  return OTP_TYPES.has(raw as EmailOtpType) ? (raw as EmailOtpType) : null;
}

/** Indica si GoTrue reportó un error explícito (p. ej. `otp_expired`). */
export function hasExplicitAuthError(params: URLSearchParams): boolean {
  return Boolean(
    params.get("error") || params.get("error_code") || params.get("error_description"),
  );
}

/**
 * Verifica un `token_hash` contra el tipo declarado y, si falla, contra los
 * demás tipos de OTP. El hash es criptográficamente aleatorio y de un solo uso:
 * solo el tipo con el que fue creado puede coincidir en Auth. Esto tolera
 * plantillas de correo donde el `type` no coincide con el correo enviado
 * (por ejemplo, una recuperación enviada con `type=invite`).
 */
export async function verifyOtpByHash(
  supabase: Awaited<ReturnType<typeof createClient>>,
  tokenHash: string,
  preferredType: EmailOtpType | null,
) {
  const orderedTypes: EmailOtpType[] = [
    ...(preferredType ? [preferredType] : []),
    ...Array.from(OTP_TYPES).filter((candidate) => candidate !== preferredType),
  ];

  let lastError: Error | null = null;
  for (const type of orderedTypes) {
    const { data, error } = await supabase.auth.verifyOtp({ token_hash: tokenHash, type });
    if (!error && data.user) return { data, error: null, matchedType: type };
    if (error) lastError = error;
  }
  return { data: null, error: lastError, matchedType: null };
}

/**
 * Valida la sesión iniciada, la membresía activa y la sede, y registra la
 * auditoría. Compartido por el callback `token_hash`/`code` y por el callback
 * de tokens en el fragmento `#access_token` (plantillas de correo por defecto).
 *
 * Las cookies de sesión las escribe `createClient()` vía `cookies().set()`;
 * Next.js las fusiona con la respuesta devuelta por el Route Handler.
 */
export async function completeAuthSignIn({
  type,
  next,
  via,
  userId: verifiedUserId,
}: {
  type: EmailOtpType | null;
  next?: string | null;
  via: string;
  userId?: string;
}): Promise<{ ok: true; target: string } | { ok: false; reason: "auth" | "not_invited" }> {
  const supabase = await createClient();
  const userId = verifiedUserId ?? (await supabase.auth.getUser()).data.user?.id;
  if (!userId) return { ok: false, reason: "auth" };

  const admin = createAdminClient();

  // Verificación estricta: todo usuario debe tener una membresía asignada
  // en `gym_members` (invitación previa por un admin/super_admin).
  const { data: memberships } = await admin
    .from("gym_members")
    .select("gym_id, role, status")
    .eq("user_id", userId);

  const activeMemberships = (memberships ?? []).filter((m) => m.status === "active");
  if (activeMemberships.length === 0) {
    await supabase.auth.signOut();
    // Si no tiene ninguna membresía (ej. autoprovisionado por OAuth sin invitación),
    // limpiamos el usuario huérfano para mantener bloqueado el registro público.
    if ((memberships ?? []).length === 0) {
      await admin.auth.admin.deleteUser(userId).catch(() => undefined);
    }
    return { ok: false, reason: "not_invited" };
  }

  const { data: { session } } = await supabase.auth.getSession();
  let tenantBinding: Awaited<ReturnType<typeof bindAuthSessionToCurrentTenant>> = null;
  if (session) {
    try {
      tenantBinding = await bindAuthSessionToCurrentTenant({
        userId,
        accessToken: session.access_token,
      });
    } catch (error) {
      await supabase.auth.signOut();
      if (
        error instanceof AppError &&
        ["FORBIDDEN", "NOT_FOUND", "UNAUTHORIZED"].includes(error.code)
      ) {
        return { ok: false, reason: "not_invited" };
      }
      throw error;
    }
  }

  // Aseguramos que tenga un gimnasio activo asignado en `user_active_gym`.
  const { data: activeGym } = await admin
    .from("user_active_gym")
    .select("gym_id")
    .eq("user_id", userId)
    .maybeSingle();

  const resolvedGymId = tenantBinding?.gymId ?? activeGym?.gym_id ?? activeMemberships[0]!.gym_id;
  if (!activeGym) {
    await admin
      .from("user_active_gym")
      .upsert({ user_id: userId, gym_id: resolvedGymId }, { onConflict: "user_id" });
  }

  await logSystemAudit({
    gymId: resolvedGymId,
    actorUserId: userId,
    action: "login",
    entityType: "auth.session",
    entityId: userId,
    details: { via },
  });

  const safeNext = sanitizeRedirectPath(next, "/");
  const target = type === "invite" || type === "recovery" ? "/reset-password" : safeNext;
  return { ok: true, target };
}
