import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import { getGymBranding, type GymBranding } from "@/lib/tenancy/branding";

export type DashboardIdentity = {
  gymName: string | null;
  gymLogoUrl: string | null;
  branding: GymBranding;
  displayName: string;
};

/** Nombre del gimnasio y del usuario para el chrome del panel.
 * `cache()` permite que layout y página compartan las mismas 3 consultas dentro
 * del mismo request (antes se ejecutaban dos veces en `/panel`).
 */
export const getDashboardIdentity = cache(
  async (userId: string, gymId: string, email: string | null): Promise<DashboardIdentity> => {
    const supabase = await createClient();
    const [{ data: gym }, { data: profile }, { data: trainer }] = await Promise.all([
      supabase.from("gyms").select("name, logo_path, settings").eq("id", gymId).maybeSingle(),
      supabase.from("profiles").select("full_name").eq("id", userId).maybeSingle(),
      supabase
        .from("trainers")
        .select("first_name")
        .eq("user_id", userId)
        .eq("gym_id", gymId)
        .maybeSingle(),
    ]);

    return {
      gymName: gym?.name ?? null,
      gymLogoUrl: gym?.logo_path
        ? supabase.storage.from("gym-logos").getPublicUrl(gym.logo_path).data.publicUrl
        : null,
      branding: getGymBranding(gym?.settings),
      displayName:
        trainer?.first_name?.trim() ||
        (profile?.full_name ?? "").trim().split(/\s+/).filter(Boolean)[0] ||
        email?.split("@")[0] ||
        "equipo",
    };
  },
);
