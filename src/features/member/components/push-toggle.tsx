"use client";

import { useState, useTransition } from "react";
import { BellRing, BellOff, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  isPushSupported,
  pushSubscriptionKeys,
  subscribeDeviceToPush,
  unsubscribeDeviceFromPush,
} from "@/lib/pwa/client";
import { fetchWithTimeout, PUSH_TIMEOUT_MS, withTimeout } from "@/lib/timeout";
import { toAppError } from "@/lib/errors";

export function PushToggle({
  vapidPublicKey,
  initialEnabled,
}: {
  vapidPublicKey: string | null;
  initialEnabled: boolean;
}) {
  const [enabled, setEnabled] = useState(initialEnabled);
  const [inlineError, setInlineError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  if (!vapidPublicKey || !isPushSupported()) {
    return (
      <Alert variant="warning">
        <p className="text-xs">
          {!vapidPublicKey
            ? "Los avisos push todavía no están configurados en este gimnasio. Seguís recibiendo notificaciones acá dentro."
            : "Tu navegador no soporta notificaciones push en este dispositivo."}
        </p>
      </Alert>
    );
  }

  function toggle() {
    if (!vapidPublicKey) return;
    setInlineError(null);
    startTransition(async () => {
      try {
        if (enabled) {
          const registration = await withTimeout(
            navigator.serviceWorker.ready,
            PUSH_TIMEOUT_MS,
            "El Service Worker no respondió a tiempo. Recargá la página e intentá nuevamente.",
          );
          const current = await registration.pushManager.getSubscription();
          if (current) {
            const response = await fetchWithTimeout(
              "/api/push/unsubscribe",
              {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ endpoint: current.endpoint }),
              },
              PUSH_TIMEOUT_MS,
              "El servidor de notificaciones no respondió a tiempo.",
            );
            if (!response.ok) {
              const body = (await response.json().catch(() => null)) as { error?: string } | null;
              const msg = body?.error ?? "No se pudo desactivar el aviso push en el servidor";
              setInlineError(msg);
              toast.error(msg);
              return;
            }
          }
          await unsubscribeDeviceFromPush();
          setEnabled(false);
          toast.success("Avisos push desactivados");
          return;
        }

        const subscription = await withTimeout(
          subscribeDeviceToPush(vapidPublicKey),
          PUSH_TIMEOUT_MS + 3_000,
          "No se pudo completar la suscripción push. Verificá los permisos de notificación del navegador.",
        );
        const keys = pushSubscriptionKeys(subscription);
        if (!keys) {
          await subscription.unsubscribe().catch(() => undefined);
          throw new Error("El navegador no devolvió las claves de la suscripción");
        }
        const response = await fetchWithTimeout(
          "/api/push/subscribe",
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              endpoint: subscription.endpoint,
              p256dh: keys.p256dh,
              auth: keys.auth,
              user_agent: navigator.userAgent.slice(0, 512),
            }),
          },
          PUSH_TIMEOUT_MS,
          "El servidor de mensajería no respondió a tiempo.",
        );
        if (!response.ok) {
          await subscription.unsubscribe().catch(() => undefined);
          const body = (await response.json().catch(() => null)) as { error?: string } | null;
          const msg = body?.error ?? "No se pudo registrar la suscripción push";
          setInlineError(msg);
          toast.error(msg);
          return;
        }
        setEnabled(true);
        toast.success("Avisos push activados");
      } catch (error) {
        const msg = error instanceof Error ? error.message : toAppError(error).message;
        setInlineError(msg);
        toast.error(msg);
      }
    });
  }

  return (
    <div className="space-y-2">
      <Button
        size="sm"
        variant={enabled ? "outline" : "default"}
        disabled={pending}
        onClick={toggle}
        className="w-full"
      >
        {pending ? <Loader2 className="animate-spin" /> : enabled ? <BellOff /> : <BellRing />}
        {pending
          ? "Conectando…"
          : enabled
            ? "Desactivar avisos push"
            : "Activar avisos push"}
      </Button>
      {inlineError ? <Alert variant="destructive" className="text-xs">{inlineError}</Alert> : null}
    </div>
  );
}
