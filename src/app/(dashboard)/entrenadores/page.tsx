import { TrainersManager } from "@/features/trainers/components/trainers-manager";
import { requireRole } from "@/lib/auth/guards";
import { can } from "@/lib/auth/permissions";
import { createClient } from "@/lib/supabase/server";

export const metadata = { title: "Entrenadores" };

export default async function TrainersPage() {
  const context = await requireRole("admin", "trainer");
  const supabase = await createClient();
  const [{ data: trainers }, { data: members }] = await Promise.all([
    supabase
      .from("trainers")
      .select("*")
      .eq("gym_id", context.gymId)
      .order("last_name")
      .order("first_name"),
    supabase
      .from("gym_members")
      .select("user_id, profiles(full_name, email)")
      .eq("gym_id", context.gymId)
      .eq("role", "trainer")
      .eq("status", "active"),
  ]);

  const users = (members ?? []).map((member) => {
    const profile = Array.isArray(member.profiles) ? member.profiles[0] : member.profiles;
    return {
      user_id: member.user_id,
      label: profile?.full_name?.trim() || profile?.email || member.user_id.slice(0, 8),
    };
  });

  return (
    <TrainersManager
      trainers={trainers ?? []}
      users={users}
      canWrite={can(context.role, "trainers:write")}
    />
  );
}
