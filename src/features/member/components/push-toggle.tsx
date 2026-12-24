"use client";

import { useState, useTransition } from "react";
import { BellRing, BellOff, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  isPushSupported,
  pushSubscriptionKeys,
  subscribeDeviceToPush,
  unsubscribeDeviceFromPush,
} from "@/lib/pwa/client";

export function PushToggle({
  vapidPublicKey,
  initialEnabled,
}: {
  vapidPublicKey: string | null;
  initialEnabled: boolean;
}) {
  const [enabled, setEnabled] = useState(initialEnabled);
  const [pending, startTransition] = useTransition();

  if (!vapidPublicKey || !isPushSupported()) return null;

  function toggle() {
    if (!vapidPublicKey) return;
    startTransition(async () => {
      try {
        if (enabled) {
          const registration = await navigator.serviceWorker.ready;
          const current = await registration.pushManager.getSubscription();
          if (current) {
            const response = await fetch("/api/push/unsubscribe", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ endpoint: current.endpoint }),
            });
            if (!response.ok) {
              toast.error("No se pudo desactivar el aviso push en el servidor");
              return;
            }
          }
          await unsubscribeDeviceFromPush();
          setEnabled(false);
          toast.success("Avisos push desactivados");
          return;
        }

        const subscription = await subscribeDeviceToPush(vapidPublicKey);
        const keys = pushSubscriptionKeys(subscription);
        if (!keys) {
          await subscription.unsubscribe().catch(() => undefined);
          throw new Error("El navegador no devolvió las claves de la suscripción");
        }
        const response = await fetch("/api/push/subscribe", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            endpoint: subscription.endpoint,
            p256dh: keys.p256dh,
            auth: keys.auth,
            user_agent: navigator.userAgent.slice(0, 512),
          }),
        });
        if (!response.ok) {
          await subscription.unsubscribe().catch(() => undefined);
          toast.error("No se pudo registrar la suscripción push");
          return;
        }
        setEnabled(true);
        toast.success("Avisos push activados");
      } catch (error) {
        toast.error(error instanceof Error ? error.message : "No se pudo configurar push");
      }
    });
  }

  return (
    <Button
      size="sm"
      variant={enabled ? "outline" : "default"}
      disabled={pending}
      onClick={toggle}
      className="w-full"
    >
      {pending ? <Loader2 className="animate-spin" /> : enabled ? <BellOff /> : <BellRing />}
      {enabled ? "Desactivar avisos push" : "Activar avisos push"}
    </Button>
  );
}
