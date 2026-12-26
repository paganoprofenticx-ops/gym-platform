import { createClient } from "@/lib/supabase/server";
import { getAuthContext } from "@/lib/auth/guards";

export type MyProfile = {
  userId: string;
  role: "super_admin" | "admin" | "trainer" | "student";
  email: string | null;
  full_name: string;
  first_name: string;
  last_name: string;
  phone: string;
  address: string;
};

function splitName(fullName: string): { first_name: string; last_name: string } {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return { first_name: "", last_name: "" };
  if (parts.length === 1) return { first_name: parts[0] ?? "", last_name: "" };
  return { first_name: parts[0] ?? "", last_name: parts.slice(1).join(" ") };
}

export async function getMyProfile(): Promise<MyProfile | null> {
  const context = await getAuthContext();
  if (!context) return null;
  const supabase = await createClient();

  const [{ data: profile }, { data: student }, { data: trainer }] = await Promise.all([
    supabase
      .from("profiles")
      .select("full_name, email, phone")
      .eq("id", context.userId)
      .maybeSingle(),
    supabase
      .from("students")
      .select("first_name, last_name, phone, address")
      .eq("user_id", context.userId)
      .eq("gym_id", context.gymId)
      .maybeSingle(),
    supabase
      .from("trainers")
      .select("first_name, last_name, phone")
      .eq("user_id", context.userId)
      .eq("gym_id", context.gymId)
      .maybeSingle(),
  ]);

  const baseName = student
    ? `${student.first_name} ${student.last_name}`.trim()
    : trainer
      ? `${trainer.first_name} ${trainer.last_name}`.trim()
      : profile?.full_name?.trim() || "";
  const split = splitName(baseName);

  return {
    userId: context.userId,
    role: context.role,
    email: profile?.email ?? context.email ?? null,
    full_name: baseName,
    first_name: student?.first_name ?? trainer?.first_name ?? split.first_name,
    last_name: student?.last_name ?? trainer?.last_name ?? split.last_name,
    phone: student?.phone ?? trainer?.phone ?? profile?.phone ?? "",
    address: student?.address ?? "",
  };
}
