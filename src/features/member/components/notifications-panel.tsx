"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Bell, Check } from "lucide-react";
import { toast } from "sonner";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/shared/empty-state";
import { markNotificationReadAction } from "@/features/member/actions";
import { PushToggle } from "@/features/member/components/push-toggle";
import type { MemberHomeData } from "@/features/member/queries";
import { DEFAULT_TIMEOUT_MS, withTimeout } from "@/lib/timeout";
import { toAppError } from "@/lib/errors";
import { formatDateTime } from "@/lib/utils";

export function NotificationsPanel({
  notifications,
  pushPublicKey,
  pushEnabled,
}: {
  notifications: MemberHomeData["notifications"];
  pushPublicKey: string | null;
  pushEnabled: boolean;
}) {
  const router = useRouter();
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const unread = notifications.filter((item) => !item.read_at).length;

  function markRead(id: string) {
    setErrorMsg(null);
    startTransition(async () => {
      try {
        const result = await withTimeout(
          markNotificationReadAction(id),
          DEFAULT_TIMEOUT_MS,
          "No pudimos marcar el aviso como leído a tiempo. Intentá nuevamente.",
        );
        if (!result.ok) {
          setErrorMsg(result.error.message);
          toast.error(result.error.message);
          return;
        }
        router.refresh();
      } catch (error) {
        const message = toAppError(error).message;
        setErrorMsg(message);
        toast.error(message);
      }
    });
  }

  return (
    <section className="space-y-3">
      <div className="flex items-center justify-between">
        <h2 className="flex items-center gap-2 font-display text-lg font-bold tracking-tight">
          <Bell className="size-5 text-primary" />
          Notificaciones
        </h2>
        {unread > 0 ? <Badge>{unread} sin leer</Badge> : null}
      </div>

      <PushToggle vapidPublicKey={pushPublicKey} initialEnabled={pushEnabled} />

      {errorMsg ? <Alert variant="destructive" className="text-xs">{errorMsg}</Alert> : null}

      {notifications.length === 0 ? (
        <EmptyState
          icon={Bell}
          title="Sin notificaciones"
          description="Acá van a llegar las novedades de tu rutina y membresía."
          className="py-8"
        />
      ) : (
        <div className="space-y-2">
          {notifications.map((item) => (
            <div
              key={item.id}
              className={`rounded-2xl border p-3.5 transition-colors ${
                item.read_at
                  ? "border-white/[0.07] bg-card/85"
                  : "border-primary/30 bg-primary/[0.06]"
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-sm font-semibold">{item.title}</p>
                  {item.body ? (
                    <p className="mt-0.5 text-sm text-muted-foreground">{item.body}</p>
                  ) : null}
                  <p className="mt-1.5 font-mono text-[10px] text-muted-foreground">
                    {formatDateTime(item.created_at)}
                  </p>
                </div>
                {!item.read_at ? (
                  <Button
                    size="icon"
                    variant="ghost"
                    className="size-8 shrink-0"
                    aria-label="Marcar como leída"
                    disabled={pending}
                    onClick={() => markRead(item.id)}
                  >
                    <Check className="size-4" />
                  </Button>
                ) : null}
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
