import { Dumbbell } from "lucide-react";
import { cn } from "@/lib/utils";

export function Brand({ compact = false, className }: { compact?: boolean; className?: string }) {
  return (
    <div className={cn("flex items-center gap-2.5", className)}>
      <div className="flex size-9 items-center justify-center rounded-xl bg-primary text-primary-foreground">
        <Dumbbell className="size-5" strokeWidth={2.5} />
      </div>
      {!compact ? (
        <span className="text-lg font-bold tracking-tight">
          KINETIC<span className="text-primary">.</span>
        </span>
      ) : null}
    </div>
  );
}
