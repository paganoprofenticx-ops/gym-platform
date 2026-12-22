"use client";

import { useTransition } from "react";
import { LogOut, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { signOutAction } from "@/features/auth/actions";

export function SignOutButton({ compact = false }: { compact?: boolean }) {
  const [pending, startTransition] = useTransition();

  return (
    <Button
      variant="ghost"
      size={compact ? "icon" : "sm"}
      aria-label="Cerrar sesión"
      title="Cerrar sesión"
      disabled={pending}
      onClick={() => startTransition(() => void signOutAction())}
    >
      {pending ? <Loader2 className="animate-spin" /> : <LogOut />}
      {!compact ? "Salir" : null}
    </Button>
  );
}
