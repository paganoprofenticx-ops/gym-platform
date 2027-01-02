import { z } from "zod";
import { createAdminClient } from "@/lib/supabase/admin";
import { AppError } from "@/lib/errors";
import { getCurrentHostname } from "@/lib/tenancy/server";
import { getHostContext, isValidTenantSlug } from "@/lib/tenancy/host";

const sessionIdSchema = z.string().uuid();

export function getAuthSessionId(accessToken: string): string | null {
  const payload = accessToken.split(".")[1];
  if (!payload) return null;
  try {
    const decoded = Buffer.from(payload, "base64url").toString("utf8");
    const claims = JSON.parse(decoded) as { session_id?: unknown };
    const parsed = sessionIdSchema.safeParse(claims.session_id);
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

export async function bindAuthSessionToCurrentTenant({
  userId,
  accessToken,
}: {
  userId: string;
  accessToken: string;
}): Promise<{ gymId: string; role: string } | null> {
  const hostname = await getCurrentHostname();
  const host = getHostContext(hostname);
  if (host.kind !== "tenant") return null;
  if (!isValidTenantSlug(host.slug)) {
    throw new AppError("FORBIDDEN", "El subdominio del gimnasio no es válido");
  }

  const sessionId = getAuthSessionId(accessToken);
  if (!sessionId) {
    throw new AppError("UNAUTHORIZED", "No se pudo validar la sesión de acceso");
  }

  const admin = createAdminClient();
  const { data: gym, error: gymError } = await admin
    .from("gyms")
    .select("id, is_active")
    .eq("slug", host.slug)
    .maybeSingle();
  if (gymError) throw gymError;
  if (!gym || !gym.is_active) {
    throw new AppError("NOT_FOUND", "El gimnasio no está disponible");
  }

  const { data: membership, error: membershipError } = await admin
    .from("gym_members")
    .select("role")
    .eq("gym_id", gym.id)
    .eq("user_id", userId)
    .eq("status", "active")
    .maybeSingle();
  if (membershipError) throw membershipError;
  if (!membership) {
    throw new AppError("FORBIDDEN", "Tu cuenta no tiene acceso a este gimnasio");
  }

  const { error: bindError } = await admin
    .from("user_active_gym_sessions")
    .upsert(
      { user_id: userId, session_id: sessionId, gym_id: gym.id },
      { onConflict: "user_id,session_id" },
    );
  if (bindError) throw bindError;
  return { gymId: gym.id, role: membership.role };
}

export async function removeAuthSessionTenantBinding(userId: string, accessToken: string): Promise<void> {
  const hostname = await getCurrentHostname();
  if (getHostContext(hostname).kind !== "tenant") return;
  const sessionId = getAuthSessionId(accessToken);
  if (!sessionId) return;
  const admin = createAdminClient();
  const { error } = await admin
    .from("user_active_gym_sessions")
    .delete()
    .eq("user_id", userId)
    .eq("session_id", sessionId);
  if (error) throw error;
}
