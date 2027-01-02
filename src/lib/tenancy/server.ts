import { cache } from "react";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { createAdminClient } from "@/lib/supabase/admin";
import { getTenantOrigin, getHostContext, isValidTenantSlug } from "@/lib/tenancy/host";
import { getGymBranding } from "@/lib/tenancy/branding";

export type PublicTenantBranding = {
  id: string;
  slug: string;
  name: string;
  logoUrl: string | null;
  branding: ReturnType<typeof getGymBranding>;
};

export async function getCurrentHostname(): Promise<string> {
  return (await headers()).get("host") ?? "";
}

export const getCurrentTenantBranding = cache(async (): Promise<PublicTenantBranding | null> => {
  const host = await getCurrentHostname();
  const context = getHostContext(host);
  if (context.kind !== "tenant") return null;
  if (!isValidTenantSlug(context.slug)) notFound();

  const admin = createAdminClient();
  const { data: gym, error } = await admin
    .from("gyms")
    .select("id, slug, name, logo_path, settings, is_active")
    .eq("slug", context.slug)
    .maybeSingle();
  if (error) throw error;
  if (!gym || !gym.is_active) notFound();

  return {
    id: gym.id,
    slug: gym.slug,
    name: gym.name,
    logoUrl: gym.logo_path
      ? admin.storage.from("gym-logos").getPublicUrl(gym.logo_path).data.publicUrl
      : null,
    branding: getGymBranding(gym.settings),
  };
});

export async function tenantOriginForCurrentRequest(slug: string): Promise<string | null> {
  return getTenantOrigin(slug, await getCurrentHostname());
}

export async function currentTenantOrigin(): Promise<string | null> {
  const hostname = await getCurrentHostname();
  const context = getHostContext(hostname);
  if (context.kind !== "tenant" || !isValidTenantSlug(context.slug)) return null;
  return getTenantOrigin(context.slug, hostname);
}
