"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { Bell, Check } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/shared/empty-state";
import { markNotificationReadAction } from "@/features/member/actions";
import { PushToggle } from "@/features/member/components/push-toggle";
import type { MemberHomeData } from "@/features/member/queries";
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
  const [pending, startTransition] = useTransition();
  const unread = notifications.filter((item) => !item.read_at).length;

  function markRead(id: string) {
    startTransition(async () => {
      const result = await markNotificationReadAction(id);
      if (!result.ok) {
        toast.error(result.error.message);
        return;
      }
      router.refresh();
    });
  }

  return (
    <section className="space-y-3">
      <div className="flex items-center justify-between">
        <h2 className="flex items-center gap-2 text-lg font-bold tracking-tight">
          <Bell className="size-5 text-primary" />
          Notificaciones
        </h2>
        {unread > 0 ? <Badge>{unread} sin leer</Badge> : null}
      </div>

      <PushToggle vapidPublicKey={pushPublicKey} initialEnabled={pushEnabled} />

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
              className={`rounded-xl border p-3 ${
                item.read_at ? "border-border bg-card" : "border-primary/30 bg-accent/40"
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-sm font-semibold">{item.title}</p>
                  {item.body ? (
                    <p className="mt-0.5 text-sm text-muted-foreground">{item.body}</p>
                  ) : null}
                  <p className="mt-1 text-[11px] text-muted-foreground">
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
