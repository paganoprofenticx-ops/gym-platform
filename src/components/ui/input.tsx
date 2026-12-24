import * as React from "react";
import { cn } from "@/lib/utils";

export function Input({ className, type, ...props }: React.ComponentProps<"input">) {
  return (
    <input
      type={type}
      data-slot="input"
      className={cn(
        "flex h-11 w-full rounded-xl border border-white/[0.1] bg-[#0b0f14] px-3.5 py-2 text-sm text-foreground placeholder:text-muted-foreground/75 transition-all duration-150 focus-visible:border-primary/60 focus-visible:bg-[#0d1218] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/20 disabled:cursor-not-allowed disabled:opacity-50",
        className,
      )}
      {...props}
    />
  );
}
