import { cache } from "react";
import { redirect } from "next/navigation";
import { headers } from "next/headers";
import type { MemberRole } from "@/types/database";
import { createClient } from "@/lib/supabase/server";
import { assertPermission, type Permission } from "@/lib/auth/permissions";
import { AppError } from "@/lib/errors";
import { getHostContext, isHostAccessAllowed } from "@/lib/tenancy/host";

export type AuthContext = {
  userId: string;
  email: string | null;
  gymId: string;
  role: MemberRole;
};

/**
 * Resuelve sesión, gimnasio activo y rol desde la base de datos (nunca desde el JWT).
 * `cache()` dedupe la resolución dentro de un mismo request (layout + página +
 * componentes): sin él, cada navegación repetía 4 llamadas a Supabase 2–3 veces.
 */
export const getAuthContext = cache(async (): Promise<AuthContext | null> => {
  const supabase = await createClient();

  // auth_context() resuelve gimnasio activo y rol (incluyendo super_admin) en
  // una sola RPC; getUser()+RPC en paralelo cuestan un único RTT de auth.
  const [
    { data: { user }, error: userError },
    { data: contextRows, error: contextError },
  ] = await Promise.all([supabase.auth.getUser(), supabase.rpc("auth_context")]);

  if (userError || !user) return null;

  const row = contextRows?.[0];
  if (!contextError && row) {
    const requestHeaders = await headers();
    const host = requestHeaders.get("host") ?? "";
    const hostContext = getHostContext(host);
    if (!isHostAccessAllowed(host, row.role, null) && hostContext.kind !== "tenant") return null;
    if (hostContext.kind === "tenant") {
      const { data: gym, error: gymError } = await supabase
        .from("gyms")
        .select("id, slug, is_active")
        .eq("slug", hostContext.slug)
        .maybeSingle();
      if (gymError) throw gymError;
      if (
        !gym ||
        gym.id !== row.gym_id ||
        !isHostAccessAllowed(host, row.role, gym)
      ) return null;
    }
    return { userId: user.id, email: user.email ?? null, gymId: row.gym_id, role: row.role };
  }

  // Solo si la migración 0021 aún no se aplicó en esta instancia (BD local o
  // deploy previo a la migración), se mantiene la resolución equivalente anterior.
  const rpcMissing =
    contextError &&
    ["42P01", "42883", "PGRST202"].includes(contextError.code ?? "");
  if (!rpcMissing) return null;

  const [{ data: gymId, error: gymError }, { data: isSuperAdmin }, { data: memberships, error: roleError }] =
    await Promise.all([
      supabase.rpc("current_gym_id"),
      supabase.rpc("is_super_admin"),
      supabase
        .from("gym_members")
        .select("gym_id, role")
        .eq("user_id", user.id)
        .eq("status", "active"),
    ]);

  if (gymError || !gymId) return null;
  if (isSuperAdmin === true) {
    return { userId: user.id, email: user.email ?? null, gymId, role: "super_admin" };
  }
  const role = memberships?.find((member) => member.gym_id === gymId)?.role;
  if (roleError || !role) return null;
  const requestHost = (await headers()).get("host") ?? "";
  const hostContext = getHostContext(requestHost);
  if (!isHostAccessAllowed(requestHost, role, null) && hostContext.kind !== "tenant") return null;
  if (hostContext.kind === "tenant") {
    const { data: gym, error } = await supabase
      .from("gyms")
      .select("id, slug, is_active")
      .eq("slug", hostContext.slug)
      .maybeSingle();
    if (error) throw error;
    if (
      !gym ||
      gym.id !== gymId ||
      !isHostAccessAllowed(requestHost, role, gym)
    ) return null;
  }
  return { userId: user.id, email: user.email ?? null, gymId, role };
});

export async function requireAuth(): Promise<AuthContext> {
  const context = await getAuthContext();
  if (!context) redirect("/login");
  return context;
}

export async function requirePermission(permission: Permission): Promise<AuthContext> {
  const context = await requireAuth();
  assertPermission(context.role, permission);
  return context;
}

export async function requireRole(...roles: MemberRole[]): Promise<AuthContext> {
  const context = await requireAuth();
  // Cualquier acceso de staff admite implícitamente al super_admin; los roles
  // de alumno (`requireRole("student")`) se evalúan estrictamente.
  const allowed = roles.some((role) => role === "admin" || role === "trainer")
    ? [...roles, "super_admin"]
    : roles;
  if (!allowed.includes(context.role)) {
    throw new AppError("FORBIDDEN", "No tenés acceso a esta sección");
  }
  return context;
}

/** Para Server Actions: falla con AppError en lugar de redirigir. */
export async function requireActionPermission(permission: Permission): Promise<AuthContext> {
  const context = await getAuthContext();
  if (!context) throw new AppError("UNAUTHORIZED", "Iniciá sesión para continuar");
  assertPermission(context.role, permission);
  return context;
}
