import { sendNotification, setVapidDetails } from "web-push";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  getVapidPrivateKey,
  getVapidPublicKey,
  getVapidSubject,
  isPushConfigured,
} from "@/lib/push/config";

export type PushMessage = {
  gymId: string;
  userId: string;
  title: string;
  body: string | null;
  url?: string;
  tag?: string;
};

/**
 * Entrega real de Web Push usando VAPID. Nunca simula envíos: si no hay
 * credenciales configuradas, no intenta conexión. Los endpoints caídos (404/410)
 * se eliminan de push_subscriptions.
 */
export async function sendPushToUser(
  message: PushMessage,
): Promise<{ sent: number; removed: number }> {
  const publicKey = getVapidPublicKey();
  const privateKey = getVapidPrivateKey();
  const subject = getVapidSubject();
  if (!isPushConfigured() || !publicKey || !privateKey || !subject) {
    return { sent: 0, removed: 0 };
  }

  const admin = createAdminClient();
  const { data: subscriptions, error } = await admin
    .from("push_subscriptions")
    .select("id, endpoint, p256dh, auth")
    .eq("gym_id", message.gymId)
    .eq("user_id", message.userId);
  if (error || !subscriptions?.length) return { sent: 0, removed: 0 };

  setVapidDetails(subject, publicKey, privateKey);
  const payload = JSON.stringify({
    title: message.title,
    body: message.body ?? "",
    url: message.url ?? "/mi",
    tag: message.tag ?? "kinetic",
  });

  let sent = 0;
  let removed = 0;
  await Promise.all(
    subscriptions.map(async (subscription) => {
      try {
        await sendNotification(
          {
            endpoint: subscription.endpoint,
            keys: { p256dh: subscription.p256dh, auth: subscription.auth },
          },
          payload,
          { TTL: 86_400 },
        );
        sent += 1;
      } catch (error) {
        const status = (error as { statusCode?: number }).statusCode;
        if (status === 404 || status === 410) {
          await admin.from("push_subscriptions").delete().eq("id", subscription.id);
          removed += 1;
          return;
        }
        console.error("Web Push delivery failed", { status, code: (error as { code?: string }).code });
      }
    }),
  );
  return { sent, removed };
}
