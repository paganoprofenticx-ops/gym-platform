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

/** Resuelve sesión, gimnasio activo y rol desde la base de datos (nunca desde el JWT). */
export async function getAuthContext(): Promise<AuthContext | null> {
  const supabase = await createClient();
  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();
  if (userError || !user) return null;

  const { data: gymId, error: gymError } = await supabase.rpc("current_gym_id");
  if (gymError || !gymId) return null;

  // El rol de plataforma se resuelve desde cualquier gimnasio con membresía
  // super_admin activa; nunca desde user_metadata del JWT.
  const { data: isSuperAdmin } = await supabase.rpc("is_super_admin");
  if (isSuperAdmin === true) {
    return { userId: user.id, email: user.email ?? null, gymId, role: "super_admin" };
  }

  const { data: role, error: roleError } = await supabase
    .from("gym_members")
    .select("role")
    .eq("gym_id", gymId)
    .eq("user_id", user.id)
    .eq("status", "active")
    .maybeSingle();
  if (roleError || !role) return null;

  return { userId: user.id, email: user.email ?? null, gymId, role: role.role };
}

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
