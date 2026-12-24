import type { ReactNode } from "react";
import { Brand } from "@/components/shared/brand";
import { CommandPalette } from "@/components/shared/command-palette";
import { SignOutButton } from "@/components/shared/sign-out-button";
import { DashboardNav } from "@/features/dashboard/components/nav";
import { Badge } from "@/components/ui/badge";
import { requireRole } from "@/lib/auth/guards";
import { roleLabel } from "@/lib/auth/permissions";
import { createClient } from "@/lib/supabase/server";

export default async function DashboardLayout({ children }: { children: ReactNode }) {
  const context = await requireRole("super_admin", "admin", "trainer");
  const supabase = await createClient();
  const { data: gym } = await supabase
    .from("gyms")
    .select("name")
    .eq("id", context.gymId)
    .maybeSingle();

  return (
    <div className="flex min-h-dvh">
      <aside className="sticky top-0 hidden h-dvh w-64 shrink-0 flex-col justify-between border-r border-white/[0.06] bg-[#0a0d11]/90 p-5 backdrop-blur-xl lg:flex">
        <div className="space-y-6 overflow-y-auto pr-1">
          <Brand />

          <div className="space-y-2.5">
            <div className="rounded-xl border border-white/[0.07] bg-white/[0.025] p-3">
              <div className="flex items-center gap-2">
                <span className="size-1.5 shrink-0 rounded-full bg-primary animate-kinetic-pulse" />
                <p className="truncate font-display text-sm font-semibold">{gym?.name ?? "Gimnasio"}</p>
              </div>
              <Badge className="mt-2">{roleLabel(context.role)}</Badge>
            </div>
            <CommandPalette role={context.role} />
          </div>

          <DashboardNav role={context.role} />
        </div>

        <div className="space-y-3 border-t border-white/[0.06] pt-4">
          <p className="truncate font-mono text-[11px] text-muted-foreground" title={context.email ?? undefined}>
            {context.email}
          </p>
          <SignOutButton />
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="kinetic-glass sticky top-0 z-20 border-b lg:hidden">
          <div className="flex h-14 items-center justify-between px-4">
            <Brand compact />
            <div className="flex items-center gap-2">
              <Badge>{roleLabel(context.role)}</Badge>
              <SignOutButton compact />
            </div>
          </div>
          <div className="px-3 pb-2.5">
            <DashboardNav role={context.role} orientation="horizontal" />
          </div>
        </header>
        <main className="mx-auto w-full max-w-7xl flex-1 p-4 sm:p-6 lg:p-8 animate-kinetic-rise">
          {children}
        </main>
      </div>
    </div>
  );
}
