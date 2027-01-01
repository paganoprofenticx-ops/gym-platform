import { redirect } from "next/navigation";
import { ProfileForm } from "@/features/profile/components/profile-form";
import { DataRightsPanel } from "@/features/legal/components/data-rights-panel";
import { getLegalEntity } from "@/lib/legal/content";
import { getMyProfile } from "@/features/profile/queries";

export const metadata = { title: "Mi perfil" };

export default async function MemberProfilePage() {
  const profile = await getMyProfile();
  if (!profile) redirect("/login");

  return (
    <div className="space-y-5">
      <div className="space-y-1">
        <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-primary">Mi cuenta</p>
        <h1 className="font-display text-2xl font-bold tracking-tight">
          Hola, {profile.first_name || "atleta"}
        </h1>
        <p className="text-sm text-muted-foreground">Gestioná tus datos personales.</p>
      </div>
      <ProfileForm profile={profile} />
      <DataRightsPanel contactEmail={getLegalEntity().contactEmail} />
    </div>
  );
}
