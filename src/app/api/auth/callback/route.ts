import { NextResponse } from "next/server";
import type { EmailOtpType } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { logSystemAudit } from "@/lib/audit";
import { getTrustedAppOrigin, sanitizeRedirectPath } from "@/lib/security";

const OTP_TYPES = new Set<EmailOtpType>([
  "signup",
  "invite",
  "recovery",
  "email_change",
  "email",
]);

export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  const trustedOrigin = getTrustedAppOrigin(origin);
  const code = searchParams.get("code");
  const tokenHash = searchParams.get("token_hash");
  const rawType = searchParams.get("type");
  const type = OTP_TYPES.has(rawType as EmailOtpType) ? (rawType as EmailOtpType) : null;
  const next = searchParams.get("next");

  if (code || (tokenHash && type)) {
    const supabase = await createClient();
    const { data, error } = code
      ? await supabase.auth.exchangeCodeForSession(code)
      : await supabase.auth.verifyOtp({ token_hash: tokenHash ?? "", type: type ?? "email" });

    if (!error && data.user) {
      const admin = createAdminClient();

      // Verificación estricta: todo usuario debe tener una membresía asignada
      // en `gym_members` (invitación previa por un admin/super_admin).
      const { data: memberships } = await admin
        .from("gym_members")
        .select("gym_id, role, status")
        .eq("user_id", data.user.id);

      const activeMemberships = (memberships ?? []).filter((m) => m.status === "active");
      if (activeMemberships.length === 0) {
        await supabase.auth.signOut();
        // Si no tiene ninguna membresía (ej. autoprovisionado por OAuth sin invitación),
        // limpiamos el usuario huérfano para mantener bloqueado el registro público.
        if ((memberships ?? []).length === 0) {
          await admin.auth.admin.deleteUser(data.user.id).catch(() => undefined);
        }
        return NextResponse.redirect(`${trustedOrigin}/login?error=not_invited`);
      }

      // Aseguramos que tenga un gimnasio activo asignado en `user_active_gym`.
      const { data: activeGym } = await admin
        .from("user_active_gym")
        .select("gym_id")
        .eq("user_id", data.user.id)
        .maybeSingle();

      const resolvedGymId = activeGym?.gym_id ?? activeMemberships[0]!.gym_id;
      if (!activeGym) {
        await admin
          .from("user_active_gym")
          .upsert({ user_id: data.user.id, gym_id: resolvedGymId }, { onConflict: "user_id" });
      }

      await logSystemAudit({
        gymId: resolvedGymId,
        actorUserId: data.user.id,
        action: "login",
        entityType: "auth.session",
        entityId: data.user.id,
        details: { via: code ? "oauth_or_pkce" : `otp_${type}` },
      });

      const safeNext = sanitizeRedirectPath(next, "/");
      const target = type === "invite" || type === "recovery" ? "/reset-password" : safeNext;
      return NextResponse.redirect(`${trustedOrigin}${target}`);
    }
  }

  return NextResponse.redirect(`${trustedOrigin}/login?error=auth`);
}
