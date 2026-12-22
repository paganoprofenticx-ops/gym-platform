import type { ReactNode } from "react";
import { Brand } from "@/components/shared/brand";

export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <div className="relative flex min-h-dvh flex-col items-center justify-center overflow-hidden px-4 py-10">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-40 left-1/2 size-96 -translate-x-1/2 rounded-full bg-primary/10 blur-3xl"
      />
      <div className="relative w-full max-w-md space-y-8">
        <div className="flex justify-center">
          <Brand />
        </div>
        {children}
      </div>
    </div>
  );
}
