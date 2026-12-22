import type { ReactNode } from "react";
import { Brand } from "@/components/shared/brand";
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
      <aside className="hidden w-60 shrink-0 flex-col justify-between border-r border-border bg-card p-5 lg:flex">
        <div className="space-y-8">
          <Brand />
          <div className="rounded-lg border border-border bg-background/60 p-3">
            <p className="truncate text-sm font-semibold">{gym?.name ?? "Gimnasio"}</p>
            <Badge className="mt-2">{roleLabel(context.role)}</Badge>
          </div>
          <DashboardNav role={context.role} />
        </div>
        <div className="space-y-3 border-t border-border pt-4">
          <p className="truncate text-xs text-muted-foreground" title={context.email ?? undefined}>
            {context.email}
          </p>
          <SignOutButton />
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 border-b border-border bg-card lg:hidden">
          <div className="flex h-14 items-center justify-between px-4">
            <Brand compact />
            <div className="flex items-center gap-2">
              <Badge>{roleLabel(context.role)}</Badge>
              <SignOutButton compact />
            </div>
          </div>
          <div className="px-3 pb-2">
            <DashboardNav role={context.role} orientation="horizontal" />
          </div>
        </header>
        <main className="mx-auto w-full max-w-7xl flex-1 p-4 sm:p-6 lg:p-8">
          {children}
        </main>
      </div>
    </div>
  );
}
