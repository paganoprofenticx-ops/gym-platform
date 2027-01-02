import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import { getGymBranding, type GymBranding } from "@/lib/tenancy/branding";
import type { EntityStatus } from "@/types/database";

export type MemberIdentity = {
  student: { id: string; first_name: string; last_name: string; status: EntityStatus } | null;
  gymName: string | null;
  gymLogoUrl: string | null;
  branding: GymBranding;
  displayName: string;
};

/** Identidad del alumno compartida por el layout y `/mi` dentro del mismo request. */
export const getMemberIdentity = cache(
  async (userId: string, gymId: string, email: string | null): Promise<MemberIdentity> => {
    const supabase = await createClient();
    const [{ data: student }, { data: profile }, { data: gym }] = await Promise.all([
      supabase
        .from("students")
        .select("id, first_name, last_name, status")
        .eq("user_id", userId)
        .eq("gym_id", gymId)
        .maybeSingle(),
      supabase.from("profiles").select("full_name").eq("id", userId).maybeSingle(),
      supabase.from("gyms").select("name, logo_path, settings").eq("id", gymId).maybeSingle(),
    ]);

    const firstName = (profile?.full_name ?? "").trim().split(/\s+/).filter(Boolean)[0];
    return {
      student: student
        ? {
            id: student.id,
            first_name: student.first_name,
            last_name: student.last_name,
            status: student.status,
          }
        : null,
      gymName: gym?.name ?? null,
      gymLogoUrl: gym?.logo_path
        ? supabase.storage.from("gym-logos").getPublicUrl(gym.logo_path).data.publicUrl
        : null,
      branding: getGymBranding(gym?.settings),
      displayName:
        student?.first_name?.trim() || firstName || email?.split("@")[0] || "atleta",
    };
  },
);
