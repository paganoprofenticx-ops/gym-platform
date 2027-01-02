/* KINETIC Service Worker · Etapa 6
 * - Assets estáticos: cache-first versionado.
 * - Navegaciones autenticadas: network-first; solo se cachean respuestas marcadas
 *   como privadas (X-Kinetic-Private o Vary: Cookie) y con fallback a /offline.html.
 *   Nunca se cachean respuestas /api/.
 * - Web Push: muestra notificación y abre la app en el destino indicado.
 */
// Subir la versión en cada deploy invalida los caches estáticos/de página
// (evita servir CSS o HTML viejos a PWA y navegadores con Service Worker).
const VERSION = "kinetic-v10";
const CACHE_NUM = VERSION.replace("kinetic-v", "");
const STATIC_CACHE = `kinetic-static-${VERSION}`;
const PAGE_CACHE = `kinetic-pages-v${CACHE_NUM}`;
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
    return;
  }
  // Calienta la caché de la página privada actual en sesiones ya iniciadas
  // (el SW solo cachea navegaciones completas, no transiciones RSC).
  if (event.data?.type === "WARM_PAGE_CACHE") {
    const target = safeSameOriginUrl(event.data.url);
    if (!target) return;
    event.waitUntil(
      (async () => {
        const request = new Request(target, { credentials: "include" });
        const response = await fetch(request);
        if (response.ok && isPrivateHtml(response)) {
          const cache = await caches.open(PAGE_CACHE);
          await cache.put(request, response.clone());
        }
      })().catch(() => undefined),
    );
  }
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin || url.pathname.startsWith("/api/")) return;

  if (request.mode === "navigate") {
    event.respondWith(networkFirstPage(event, request));
    return;
  }
  if (STATIC_PREFIXES.some((prefix) => url.pathname.startsWith(prefix))) {
    event.respondWith(cacheFirstStatic(request));
  }
});

async function networkFirstPage(event, request) {
  try {
    const response = await fetch(request);
    if (response.ok && isPrivateHtml(response)) {
      const cache = await caches.open(PAGE_CACHE);
      // No retenemos la entrega del HTML mientras se escribe en Cache Storage.
      event.waitUntil(cache.put(request, response.clone()));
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

function isPrivateHtml(response) {
  if (response.headers.get("content-type")?.includes("text/html") !== true) return false;
  // Solo se guardan páginas marcadas como privadas (X-Kinetic-Private / Vary: Cookie)
  // para no servir datos de un usuario a otro en el mismo dispositivo.
  return (
    response.headers.get("x-kinetic-private") === "1" ||
    /\bcookie\b/i.test(response.headers.get("vary") ?? "")
  );
}

function safeSameOriginUrl(raw, fallback = null) {
  if (typeof raw !== "string") return fallback;
  const trimmed = raw.trim();
  if (!trimmed.startsWith("/") || trimmed.startsWith("//") || trimmed.includes("\\")) {
    return fallback;
  }
  try {
    const resolved = new URL(trimmed, self.location.origin);
    if (resolved.origin !== self.location.origin || resolved.pathname.startsWith("/api/")) {
      return fallback;
    }
    return resolved;
  } catch {
    return fallback;
  }
}

function sanitizeNotificationUrl(raw) {
  const resolved = safeSameOriginUrl(raw, new URL("/mi", self.location.origin));
  return `${resolved.pathname}${resolved.search}${resolved.hash}`;
}

self.addEventListener("push", (event) => {
  let payload = { title: "KINETIC", body: "", url: "/mi", tag: "kinetic" };
  try {
    if (event.data) payload = { ...payload, ...event.data.json() };
  } catch {
    // Carga útil vacía: se usa el título por defecto.
  }
  const safeUrl = sanitizeNotificationUrl(payload.url);
  event.waitUntil(
    self.registration.showNotification(String(payload.title || "KINETIC").slice(0, 120), {
      body: payload.body ? String(payload.body).slice(0, 240) : undefined,
      icon: "/icons/icon-192.png",
      badge: "/icons/icon-192.png",
      tag: String(payload.tag || "kinetic").slice(0, 64),
      data: { url: safeUrl },
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const target = sanitizeNotificationUrl(event.notification.data?.url);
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
