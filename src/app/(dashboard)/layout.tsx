import type { ReactNode } from "react";
import Link from "next/link";
import { UserRound } from "lucide-react";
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
  const [
    { data: gym },
    { data: profile },
    { data: trainer },
  ] = await Promise.all([
    supabase
      .from("gyms")
      .select("name")
      .eq("id", context.gymId)
      .maybeSingle(),
    supabase
      .from("profiles")
      .select("full_name")
      .eq("id", context.userId)
      .maybeSingle(),
    supabase
      .from("trainers")
      .select("first_name")
      .eq("user_id", context.userId)
      .eq("gym_id", context.gymId)
      .maybeSingle(),
  ]);

  const displayName =
    trainer?.first_name?.trim() ||
    (profile?.full_name ?? "").trim().split(/\s+/).filter(Boolean)[0] ||
    context.email?.split("@")[0] ||
    "equipo";

  return (
    <div className="flex min-h-dvh">
      <aside className="sticky top-0 hidden h-dvh w-64 shrink-0 flex-col justify-between border-r border-white/[0.06] bg-[#0a0d11]/90 p-5 backdrop-blur-xl lg:flex">
        <div className="space-y-6 overflow-y-auto pr-1">
          <Brand />

          <div className="rounded-xl border border-white/[0.07] bg-white/[0.025] p-3">
            <div className="flex items-center gap-2">
              <span className="size-1.5 shrink-0 rounded-full bg-primary animate-kinetic-pulse" />
              <p className="truncate font-display text-sm font-semibold">{gym?.name ?? "Gimnasio"}</p>
            </div>
            <div className="mt-2 flex items-center gap-2">
              <Badge>{roleLabel(context.role)}</Badge>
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
        <header className="kinetic-glass sticky top-0 z-20 border-b lg:hidden">
          <div className="flex h-14 items-center justify-between px-4">
            <Brand compact />
            <div className="flex items-center gap-2">
              <Link
                href="/perfil"
                aria-label="Mi perfil"
                className="rounded-lg p-2 text-muted-foreground transition-colors hover:bg-white/[0.06] hover:text-foreground"
              >
                <UserRound className="size-4" />
              </Link>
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
