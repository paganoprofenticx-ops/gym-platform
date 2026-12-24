"use client";

import { useState, useTransition } from "react";
import { Download, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { usePwa } from "@/components/shared/pwa-provider";

export function InstallAppButton({ compact = false }: { compact?: boolean }) {
  const { canInstall, install } = usePwa();
  const [pending, startTransition] = useTransition();
  const [dismissed, setDismissed] = useState(false);

  if (!canInstall || dismissed) return null;

  return (
    <Button
      size={compact ? "sm" : "default"}
      variant="outline"
      disabled={pending}
      onClick={() =>
        startTransition(async () => {
          const accepted = await install();
          if (accepted) {
            toast.success("KINETIC se está instalando");
            setDismissed(true);
          }
        })
      }
    >
      {pending ? <Loader2 className="animate-spin" /> : <Download />}
      {compact ? "Instalar" : "Instalar app"}
    </Button>
  );
}
