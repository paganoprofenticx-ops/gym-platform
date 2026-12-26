import { UsersManager, type MemberRow } from "@/features/users/components/users-manager";
import { requirePermission } from "@/lib/auth/guards";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

export const metadata = { title: "Usuarios" };
export const dynamic = "force-dynamic";

export default async function UsersPage() {
  const context = await requirePermission("users:invite");
  const supabase = await createClient();

  let query = supabase
    .from("gym_members")
    .select("id, user_id, role, status, joined_at, profiles(full_name, email)")
    .eq("gym_id", context.gymId);

  // Un administrador de sede solo ve y gestiona usuarios de su propia sede
  // (no se exponen cuentas super_admin globales).
  if (context.role !== "super_admin") {
    query = query.neq("role", "super_admin");
  }

  const { data: members } = await query.order("joined_at", { ascending: false });

  // Consultamos estado de confirmación solo para los user_id de esta sede.
  const confirmedByUserId = new Map<string, boolean>();
  if ((members?.length ?? 0) > 0) {
    try {
      const admin = createAdminClient();
      const { data: authList } = await admin.auth.admin.listUsers({ perPage: 1000 });
      const gymUserIds = new Set((members ?? []).map((m) => m.user_id));
      for (const authUser of authList?.users ?? []) {
        if (!gymUserIds.has(authUser.id)) continue;
        // Si nunca inició sesión, el enlace de invitación puede estar pendiente o vencido.
        confirmedByUserId.set(authUser.id, Boolean(authUser.last_sign_in_at));
      }
    } catch {
      // Si el cliente admin falla, marcamos false para no ocultar acciones de recuperación.
    }
  }

  const rows: MemberRow[] = (members ?? []).map((member) => {
    const profile = Array.isArray(member.profiles) ? member.profiles[0] : member.profiles;
    return {
      id: member.id,
      user_id: member.user_id,
      role: member.role,
      status: member.status,
      joined_at: member.joined_at,
      full_name: profile?.full_name ?? "",
      email: profile?.email ?? null,
      confirmed: confirmedByUserId.get(member.user_id) ?? false,
    };
  });

  return (
    <UsersManager
      members={rows}
      currentUserId={context.userId}
      canManageSuperAdmins={context.role === "super_admin"}
    />
  );
}
