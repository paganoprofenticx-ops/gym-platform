/* KINETIC Service Worker · Etapa 6
 * - Assets estáticos: cache-first versionado.
 * - Navegaciones autenticadas: network-first con caché privada por cookie (Vary: Cookie)
 *   y fallback a /offline.html. Nunca se cachean respuestas /api/.
 * - Web Push: muestra notificación y abre la app en el destino indicado.
 */
const VERSION = "kinetic-v6";
const STATIC_CACHE = `kinetic-static-${VERSION}`;
const PAGE_CACHE = `kinetic-pages-${VERSION}`;
const SHELL_CACHE = `kinetic-shell-${VERSION}`;

const PRECACHE = [
  "/offline.html",
  "/icons/icon-192.png",
  "/icons/icon-512.png",
  "/icons/icon-maskable-512.png",
  "/icons/apple-touch-icon.png",
];

const STATIC_PREFIXES = ["/_next/static/", "/icons/", "/manifest.webmanifest"];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(SHELL_CACHE)
      .then((cache) => cache.addAll(PRECACHE))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter(
              (key) =>
                key.startsWith("kinetic-") &&
                key !== STATIC_CACHE &&
                key !== PAGE_CACHE &&
                key !== SHELL_CACHE,
            )
            .map((key) => caches.delete(key)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("message", (event) => {
  if (event.data?.type === "SKIP_WAITING") {
    self.skipWaiting();
    return;
  }
  if (event.data?.type === "CLEAR_PAGE_CACHE") {
    event.waitUntil(caches.delete(PAGE_CACHE));
  }
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin || url.pathname.startsWith("/api/")) return;

  if (request.mode === "navigate") {
    event.respondWith(networkFirstPage(request));
    return;
  }
  if (STATIC_PREFIXES.some((prefix) => url.pathname.startsWith(prefix))) {
    event.respondWith(cacheFirstStatic(request));
  }
});

async function networkFirstPage(request) {
  try {
    const response = await fetch(request);
    if (response.ok && response.headers.get("content-type")?.includes("text/html")) {
      // Solo se guardan páginas marcadas como privadas (X-Kinetic-Private / Vary: Cookie)
      // para no servir datos de un usuario a otro en el mismo dispositivo.
      const isPrivate =
        response.headers.get("x-kinetic-private") === "1" ||
        /\bcookie\b/i.test(response.headers.get("vary") ?? "");
      if (isPrivate) {
        const cache = await caches.open(PAGE_CACHE);
        await cache.put(request, response.clone());
      }
    }
    return response;
  } catch {
    const pageCache = await caches.open(PAGE_CACHE);
    const cached = await pageCache.match(request, { ignoreSearch: true });
    if (cached) return cached;
    const shell = await caches.open(SHELL_CACHE);
    return (
      (await shell.match("/offline.html")) ??
      new Response("Sin conexión", { status: 503, headers: { "Content-Type": "text/plain" } })
    );
  }
}

async function cacheFirstStatic(request) {
  const cached = await caches.match(request);
  if (cached) return cached;
  const response = await fetch(request);
  if (response.ok) {
    const cache = await caches.open(STATIC_CACHE);
    await cache.put(request, response.clone());
  }
  return response;
}

self.addEventListener("push", (event) => {
  let payload = { title: "KINETIC", body: "", url: "/mi", tag: "kinetic" };
  try {
    if (event.data) payload = { ...payload, ...event.data.json() };
  } catch {
    // Carga útil vacía: se usa el título por defecto.
  }
  event.waitUntil(
    self.registration.showNotification(payload.title, {
      body: payload.body || undefined,
      icon: "/icons/icon-192.png",
      badge: "/icons/icon-192.png",
      tag: payload.tag || "kinetic",
      data: { url: payload.url || "/mi" },
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const target = event.notification.data?.url ?? "/mi";
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((clients) => {
      for (const client of clients) {
        if (client.url.startsWith(self.location.origin) && "focus" in client) {
          if ("navigate" in client) client.navigate(target);
          return client.focus();
        }
      }
      return self.clients.openWindow(target);
    }),
  );
});
