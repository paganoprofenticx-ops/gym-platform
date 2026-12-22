import { UsersManager, type MemberRow } from "@/features/users/components/users-manager";
import { requirePermission } from "@/lib/auth/guards";
import { createClient } from "@/lib/supabase/server";

export const metadata = { title: "Usuarios" };

export default async function UsersPage() {
  const context = await requirePermission("users:invite");
  const supabase = await createClient();
  const { data: members } = await supabase
    .from("gym_members")
    .select("id, user_id, role, status, joined_at, profiles(full_name, email)")
    .order("joined_at", { ascending: false });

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
