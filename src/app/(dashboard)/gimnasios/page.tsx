import { GymsManager, type GymRow } from "@/features/gyms/components/gyms-manager";
import { requirePermission } from "@/lib/auth/guards";
import { createAdminClient } from "@/lib/supabase/admin";
import { getPlatformBillingReport } from "@/features/platform-billing/queries";
import { PlatformBillingReport } from "@/features/platform-billing/components/platform-billing-report";
import { getPlatformBillingDashboardMetrics } from "@/features/platform-billing/queries";
import { PlatformBillingKpis } from "@/features/platform-billing/components/platform-billing-kpis";
import { getTenantBaseDomain } from "@/lib/tenancy/host";
import { getGymBranding } from "@/lib/tenancy/branding";

export const metadata = { title: "Gimnasios" };

export default async function GymsPage() {
  const context = await requirePermission("gyms:manage");
  const admin = createAdminClient();

  const [
    { data: gyms },
    { data: members },
    { data: students },
    platformBillingReport,
    platformBillingMetrics,
  ] = await Promise.all([
    admin
      .from("gyms")
      .select("id, name, slug, logo_path, created_at, is_active, settings")
      .order("created_at", { ascending: false }),
    admin.from("gym_members").select("gym_id, role"),
    admin.from("students").select("gym_id"),
    getPlatformBillingReport(),
    getPlatformBillingDashboardMetrics(),
  ]);

  const memberCounts = new Map<string, number>();
  const adminCounts = new Map<string, number>();
  for (const row of members ?? []) {
    memberCounts.set(row.gym_id, (memberCounts.get(row.gym_id) ?? 0) + 1);
    if (row.role === "admin") {
      adminCounts.set(row.gym_id, (adminCounts.get(row.gym_id) ?? 0) + 1);
    }
  }
  const studentCounts = new Map<string, number>();
  for (const row of students ?? []) {
    studentCounts.set(row.gym_id, (studentCounts.get(row.gym_id) ?? 0) + 1);
  }

  const rows: GymRow[] = (gyms ?? []).map((gym) => {
    const branding = getGymBranding(gym.settings);
    return {
      id: gym.id,
      name: gym.name,
      slug: gym.slug,
      logo_path: gym.logo_path,
      is_active: gym.is_active,
      primary_color: branding.primaryColor,
      secondary_color: branding.secondaryColor,
      background_color: branding.backgroundColor,
      welcome_message: branding.welcomeMessage,
      logo_url: gym.logo_path
        ? admin.storage.from("gym-logos").getPublicUrl(gym.logo_path).data.publicUrl
        : null,
      created_at: gym.created_at,
      members_count: memberCounts.get(gym.id) ?? 0,
      admins_count: adminCounts.get(gym.id) ?? 0,
      students_count: studentCounts.get(gym.id) ?? 0,
    };
  });

  return (
    <div className="space-y-6">
      <PlatformBillingKpis
        rows={platformBillingReport.rows}
        today={platformBillingReport.today}
        metrics={platformBillingMetrics}
      />
      <GymsManager
        gyms={rows}
        activeGymId={context.gymId}
        tenantBaseDomain={getTenantBaseDomain()}
      />
      <PlatformBillingReport {...platformBillingReport} />
    </div>
  );
}
