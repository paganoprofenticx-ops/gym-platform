import { cache } from "react";
import { redirect } from "next/navigation";
import type { MemberRole } from "@/types/database";
import { createClient } from "@/lib/supabase/server";
import { assertPermission, type Permission } from "@/lib/auth/permissions";
import { AppError } from "@/lib/errors";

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

  const row = contextRows?.[0];
  if (userError || !user || contextError || !row) return null;

  return { userId: user.id, email: user.email ?? null, gymId: row.gym_id, role: row.role };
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
