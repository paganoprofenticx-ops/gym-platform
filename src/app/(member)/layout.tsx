import type { ReactNode } from "react";
import { Brand } from "@/components/shared/brand";
import { LegalFooter } from "@/components/legal/legal-footer";
import { LegalConsentBanner } from "@/features/legal/components/legal-consent-banner";
import { MemberAccountMenu } from "@/features/member/components/member-account-menu";
import { getMemberIdentity } from "@/features/member/identity";
import { requireRole } from "@/lib/auth/guards";
import { gymBrandingStyles } from "@/lib/tenancy/branding";

export default async function MemberLayout({ children }: { children: ReactNode }) {
  const context = await requireRole("student");
  const { displayName, gymName, gymLogoUrl, branding } = await getMemberIdentity(
    context.userId,
    context.gymId,
    context.email,
  );

  return (
    <div style={gymBrandingStyles(branding)} className="mx-auto flex min-h-dvh w-full max-w-md flex-col bg-background">
      <header className="kinetic-glass sticky top-0 z-20 flex h-14 items-center justify-between border-b px-4">
        <Brand gymName={gymName} gymLogoUrl={gymLogoUrl} />
        <MemberAccountMenu displayName={displayName} />
      </header>
      <LegalConsentBanner />
      <main className="flex-1 px-4 py-5 pb-28">{children}</main>
      <LegalFooter compact />
    </div>
  );
}
