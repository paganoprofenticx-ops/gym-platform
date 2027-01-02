import type { ReactNode } from "react";
import Link from "next/link";
import { UserRound } from "lucide-react";
import { Brand } from "@/components/shared/brand";
import { SignOutButton } from "@/components/shared/sign-out-button";
import { DashboardNav } from "@/features/dashboard/components/nav";
import { DashboardMobileNav } from "@/features/dashboard/components/mobile-nav";
import { getDashboardIdentity } from "@/features/dashboard/queries";
import { Badge } from "@/components/ui/badge";
import { LegalFooter } from "@/components/legal/legal-footer";
import { LegalConsentBanner } from "@/features/legal/components/legal-consent-banner";
import { requireRole } from "@/lib/auth/guards";
import { roleLabel } from "@/lib/auth/permissions";
import { gymBrandingStyles } from "@/lib/tenancy/branding";

export default async function DashboardLayout({ children }: { children: ReactNode }) {
  const context = await requireRole("super_admin", "admin", "trainer");
  const { gymName, gymLogoUrl, displayName, branding } = await getDashboardIdentity(
    context.userId,
    context.gymId,
    context.email,
  );

  return (
    <div style={gymBrandingStyles(branding)} className="flex min-h-dvh bg-background">
      <aside className="sticky top-0 hidden h-dvh w-64 shrink-0 flex-col justify-between border-r border-white/[0.06] bg-background/90 p-5 backdrop-blur-xl lg:flex">
        <div className="space-y-6 overflow-y-auto pr-1">
          <Brand gymName={gymName} gymLogoUrl={gymLogoUrl} />

          <div className="rounded-xl border border-white/[0.07] bg-white/[0.025] p-3">
            <div className="flex min-w-0 items-center gap-2">
              <Badge className="shrink-0">{roleLabel(context.role)}</Badge>
              <span className="truncate text-xs text-muted-foreground" title={displayName}>
                {displayName}
              </span>
            </div>
          </div>

          <DashboardNav role={context.role} />
        </div>

        <div className="space-y-3 border-t border-white/[0.06] pt-4">
          <Link
            href="/perfil"
            prefetch={false}
            className="flex items-center gap-2 rounded-xl px-3 py-2 text-xs font-medium text-muted-foreground transition-colors hover:bg-white/[0.05] hover:text-foreground"
          >
            <UserRound className="size-4 shrink-0" />
            <span className="truncate">Mi perfil</span>
          </Link>
          <p className="truncate font-mono text-[11px] text-muted-foreground" title={context.email ?? undefined}>
            {context.email}
          </p>
          <SignOutButton />
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        {/* Sin backdrop-filter: evita que el header sea bloque contenedor de los
            elementos `fixed` del menú móvil (drawer y barra inferior). */}
        <header className="sticky top-0 z-20 border-b border-white/[0.08] bg-background/95 lg:hidden">
          <div className="flex h-14 items-center justify-between gap-2 px-3">
            <div className="flex min-w-0 items-center gap-1.5">
              <DashboardMobileNav
                role={context.role}
                gymName={gymName}
                gymLogoUrl={gymLogoUrl}
                displayName={displayName}
                email={context.email}
              />
              <Brand compact gymLogoUrl={gymLogoUrl} />
              <div className="min-w-0">
                <p className="truncate text-xs font-semibold leading-tight">{gymName ?? "Gimnasio"}</p>
                <p className="truncate font-mono text-[9px] uppercase tracking-wider text-primary">
                  {roleLabel(context.role)}
                </p>
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-1">
              <Link
                href="/perfil"
                prefetch={false}
                aria-label="Mi perfil"
                className="rounded-lg p-2 text-muted-foreground transition-colors hover:bg-white/[0.06] hover:text-foreground"
              >
                <UserRound className="size-4" />
              </Link>
              <SignOutButton compact />
            </div>
          </div>
        </header>
        <div className="mx-auto w-full max-w-7xl">
          <LegalConsentBanner />
        </div>
        <main className="mx-auto w-full max-w-7xl flex-1 p-4 pb-24 sm:p-6 sm:pb-24 lg:p-8 animate-kinetic-rise">
          {children}
        </main>
        <LegalFooter compact />
      </div>
    </div>
  );
}
