import * as React from "react";
import { AlertCircle, AlertTriangle, CheckCircle2, Info } from "lucide-react";
import { cn } from "@/lib/utils";

type AlertVariant = "default" | "destructive" | "warning" | "success";

const VARIANT_STYLES: Record<AlertVariant, string> = {
  default: "border-white/[0.1] bg-white/[0.03] text-secondary-foreground",
  destructive: "border-destructive/35 bg-destructive/12 text-[#ff9ea3]",
  warning: "border-amber-500/35 bg-amber-500/12 text-amber-200",
  success: "border-emerald-500/35 bg-emerald-500/12 text-emerald-200",
};

const VARIANT_ICONS: Record<AlertVariant, typeof Info> = {
  default: Info,
  destructive: AlertCircle,
  warning: AlertTriangle,
  success: CheckCircle2,
};

export function Alert({
  className,
  variant = "default",
  children,
  ...props
}: React.ComponentProps<"div"> & { variant?: AlertVariant }) {
  const Icon = VARIANT_ICONS[variant];
  return (
    <div
      role="alert"
      data-slot="alert"
      className={cn(
        "flex items-start gap-2.5 rounded-xl border px-3.5 py-3 text-sm leading-relaxed",
        VARIANT_STYLES[variant],
        className,
      )}
      {...props}
    >
      <Icon className="mt-0.5 size-4 shrink-0" />
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}
