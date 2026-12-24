import type { ReactNode } from "react";
import { Brand } from "@/components/shared/brand";
import { SignOutButton } from "@/components/shared/sign-out-button";
import { InstallAppButton } from "@/components/shared/install-app-button";
import { requireRole } from "@/lib/auth/guards";

export default async function MemberLayout({ children }: { children: ReactNode }) {
  await requireRole("student");

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-md flex-col">
      <header className="sticky top-0 z-10 flex h-14 items-center justify-between border-b border-border bg-background/95 px-4 backdrop-blur">
        <Brand />
        <div className="flex items-center gap-1">
          <InstallAppButton compact />
          <SignOutButton compact />
        </div>
      </header>
      <main className="flex-1 px-4 py-5 pb-8">{children}</main>
    </div>
  );
}
