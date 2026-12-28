import type { ReactNode } from "react";
import Link from "next/link";
import { UserRound } from "lucide-react";
import { Brand } from "@/components/shared/brand";
import { SignOutButton } from "@/components/shared/sign-out-button";
import { InstallAppButton } from "@/components/shared/install-app-button";
import { requireRole } from "@/lib/auth/guards";
import { createClient } from "@/lib/supabase/server";

export default async function MemberLayout({ children }: { children: ReactNode }) {
  const context = await requireRole("student");
  const supabase = await createClient();
  const [{ data: student }, { data: profile }] = await Promise.all([
    supabase
      .from("students")
      .select("first_name")
      .eq("user_id", context.userId)
      .eq("gym_id", context.gymId)
      .maybeSingle(),
    supabase
      .from("profiles")
      .select("full_name")
      .eq("id", context.userId)
      .maybeSingle(),
  ]);

  const displayName =
    student?.first_name?.trim() ||
    (profile?.full_name ?? "").trim().split(/\s+/).filter(Boolean)[0] ||
    context.email?.split("@")[0] ||
    "atleta";

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-md flex-col">
      <header className="kinetic-glass sticky top-0 z-20 flex h-14 items-center justify-between border-b px-4">
        <Brand />
        <div className="flex items-center gap-1">
          <Link
            href="/mi/perfil"
            prefetch={false}
            className="flex max-w-28 items-center gap-1.5 rounded-lg px-2 py-1.5 text-xs font-medium text-muted-foreground transition-colors hover:bg-white/[0.06] hover:text-foreground"
            title="Mi perfil"
          >
            <UserRound className="size-4 shrink-0" />
            <span className="truncate">{displayName}</span>
          </Link>
          <InstallAppButton compact />
          <SignOutButton compact />
        </div>
      </header>
      <main className="flex-1 px-4 py-5 pb-28">{children}</main>
    </div>
  );
}
