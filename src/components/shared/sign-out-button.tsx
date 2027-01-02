"use client";

import { useTransition } from "react";
import { LogOut, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { signOutAction } from "@/features/auth/actions";
import { clearPrivatePageCache } from "@/lib/pwa/client";

export function SignOutButton({
  compact = false,
  className,
  onClick,
}: {
  compact?: boolean;
  className?: string;
  onClick?: () => void;
}) {
  const [pending, startTransition] = useTransition();

  return (
    <Button
      variant="ghost"
      size={compact ? "icon" : "sm"}
      className={className}
      aria-label="Cerrar sesión"
      title="Cerrar sesión"
      disabled={pending}
      onClick={() => {
        onClick?.();
        startTransition(async () => {
          await clearPrivatePageCache();
          await signOutAction();
        });
      }}
    >
      {pending ? <Loader2 className="animate-spin" /> : <LogOut />}
      {!compact ? "Salir" : null}
    </Button>
  );
}
