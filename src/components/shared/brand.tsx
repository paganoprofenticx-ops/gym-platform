import { cn } from "@/lib/utils";
import Image from "next/image";

export function Brand({
  compact = false,
  className,
  gymName,
  gymLogoUrl,
}: {
  compact?: boolean;
  className?: string;
  gymName?: string | null;
  gymLogoUrl?: string | null;
}) {
  return (
    <div className={cn("flex items-center gap-2.5 select-none", className)}>
      <div className="relative flex size-9 items-center justify-center overflow-hidden rounded-xl bg-primary text-primary-foreground shadow-[0_0_24px_-6px_rgba(196,255,62,0.55)]">
        {gymLogoUrl ? (
          <Image
            src={gymLogoUrl}
            alt=""
            width={36}
            height={36}
            unoptimized
            className="size-full bg-background object-contain p-1"
          />
        ) : (
          <svg viewBox="0 0 24 24" className="size-5" fill="none" aria-hidden="true">
            <path
              d="M4 13.5h3.2l2.1-6.5 3.6 10 2.3-5.2L16.7 13.5H20"
              stroke="currentColor"
              strokeWidth="2.4"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        )}
      </div>
      {!compact ? (
        <div className="flex flex-col leading-none">
          {gymName ? (
            <span className="max-w-44 truncate font-display text-base font-bold tracking-[0.02em] text-foreground">
              {gymName}
            </span>
          ) : (
            <>
              <span className="font-display text-lg font-bold tracking-[0.04em] text-foreground">
                KINETIC<span className="text-primary">.</span>
              </span>
              <span className="font-mono text-[9px] font-medium uppercase tracking-[0.22em] text-muted-foreground">
                Performance OS
              </span>
            </>
          )}
        </div>
      ) : null}
    </div>
  );
}
