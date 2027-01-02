"use client";

// Debe coincidir con VERSION en public/sw.js.
export const PAGE_CACHE_NAME = "kinetic-pages-v10";

export async function registerServiceWorker(): Promise<ServiceWorkerRegistration | null> {
  if (typeof window === "undefined" || !("serviceWorker" in navigator)) return null;
  try {
    return await navigator.serviceWorker.register("/sw.js", { scope: "/" });
  } catch {
    // Sin HTTPS o en navegadores sin soporte la app sigue funcionando online.
    return null;
  }
}

/**
 * Guarda la página privada actual en el caché offline cuando la sesión ya estaba
 * iniciada antes de instalar el Service Worker (las transiciones RSC no pasan
 * por el manejador de navegaciones del SW).
 */
export async function warmPrivatePageCache(): Promise<void> {
  if (typeof window === "undefined" || !("serviceWorker" in navigator) || !navigator.onLine) return;
  const path = window.location.pathname;
  if (!["/mi", "/panel"].some((prefix) => path === prefix || path.startsWith(`${prefix}/`))) return;
  try {
    const registration = await navigator.serviceWorker.ready;
    const worker = registration.active ?? navigator.serviceWorker.controller;
    worker?.postMessage({ type: "WARM_PAGE_CACHE", url: `${path}${window.location.search}` });
  } catch {
    /* sin Service Worker activo */
  }
}

/** Borra el HTML privado cacheado al cerrar sesión o cambiar de usuario. */
export async function clearPrivatePageCache(): Promise<void> {
  if (typeof window === "undefined") return;
  if ("caches" in window) {
    await caches.delete(PAGE_CACHE_NAME).catch(() => undefined);
  }
  if ("serviceWorker" in navigator && navigator.serviceWorker.controller) {
    navigator.serviceWorker.controller.postMessage({ type: "CLEAR_PAGE_CACHE" });
  }
}

export function urlBase64ToUint8Array(base64Url: string): Uint8Array<ArrayBuffer> {
  const padding = "=".repeat((4 - (base64Url.length % 4)) % 4);
  const base64 = (base64Url + padding).replace(/-/g, "+").replace(/_/g, "/");
  const raw = atob(base64);
  const output = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i++) {
    output[i] = raw.charCodeAt(i);
  }
  return output;
}

export function isPushSupported(): boolean {
  return (
    typeof window !== "undefined" &&
    "serviceWorker" in navigator &&
    "PushManager" in window &&
    "Notification" in window
  );
}

export async function subscribeDeviceToPush(
  vapidPublicKey: string,
): Promise<PushSubscription> {
  if (!isPushSupported()) {
    throw new Error("Este navegador no admite notificaciones push");
  }
  const permission = await Notification.requestPermission();
  if (permission !== "granted") {
    throw new Error("Permiso de notificaciones denegado");
  }
  const registration = await navigator.serviceWorker.ready;
  const existing = await registration.pushManager.getSubscription();
  if (existing) return existing;
  return registration.pushManager.subscribe({
    userVisibleOnly: true,
    applicationServerKey: urlBase64ToUint8Array(vapidPublicKey),
  });
}

function toBase64Url(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

export function pushSubscriptionKeys(subscription: PushSubscription): {
  p256dh: string;
  auth: string;
} | null {
  const p256dh = subscription.getKey("p256dh");
  const auth = subscription.getKey("auth");
  if (!p256dh || !auth) return null;
  return {
    p256dh: toBase64Url(new Uint8Array(p256dh)),
    auth: toBase64Url(new Uint8Array(auth)),
  };
}

export async function unsubscribeDeviceFromPush(): Promise<boolean> {
  if (!isPushSupported()) return false;
  const registration = await navigator.serviceWorker.ready;
  const subscription = await registration.pushManager.getSubscription();
  if (!subscription) return false;
  return subscription.unsubscribe();
}
