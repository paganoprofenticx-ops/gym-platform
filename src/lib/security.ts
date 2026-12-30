/**
 * Utilidades de seguridad centralizadas para KINETIC:
 * - Sanitización estricta de redirects internos (anti open-redirect)
 * - Validación de orígenes confiables (CSRF / host header)
 * - Validación de endpoints Web Push (anti SSRF)
 * - Validación de URLs de checkout de Mercado Pago
 * - Rate limiting sliding-window en memoria para rutas y Server Actions sensibles
 */

import { getAppUrl } from "@/lib/env";

const CONTROL_CHARS = /[\u0000-\u001f\u007f]/;

/** Permite solo rutas relativas internas seguras (ej. `/mi`, `/panel?tab=1`). */
export function sanitizeRedirectPath(raw: string | null | undefined, fallback = "/"): string {
  if (!raw || typeof raw !== "string") return fallback;
  const trimmed = raw.trim();
  if (!trimmed.startsWith("/") || trimmed.startsWith("//")) return fallback;
  if (trimmed.includes("\\") || CONTROL_CHARS.test(trimmed)) return fallback;

  try {
    const parsed = new URL(trimmed, "http://kinetic.local");
    if (parsed.origin !== "http://kinetic.local") return fallback;
    return `${parsed.pathname}${parsed.search}${parsed.hash}`;
  } catch {
    return fallback;
  }
}

/** Resuelve el origin confiable de la app sin confiar ciegamente en `Host`. */
export function getTrustedAppOrigin(fallbackOrigin: string): string {
  const configured = getAppUrl();
  if (configured) {
    try {
      return new URL(configured).origin;
    } catch {
      // Si la env está mal formada, caemos al fallback.
    }
  }
  return fallbackOrigin;
}

const IPV4_PATTERN = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/;

function isPrivateOrLoopbackHost(hostname: string): boolean {
  const host = hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (
    host === "localhost" ||
    host.endsWith(".localhost") ||
    host.endsWith(".local") ||
    host.endsWith(".internal") ||
    host === "::1" ||
    host === "0.0.0.0" ||
    (host.includes(":") &&
      (host.startsWith("fc") || host.startsWith("fd") || host.startsWith("fe80:")))
  ) {
    return true;
  }

  const ipv4 = host.match(IPV4_PATTERN);
  if (ipv4) {
    const [a, b] = [Number(ipv4[1]), Number(ipv4[2])];
    if (a === 10 || a === 127 || a === 0) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
  }
  return false;
}

const ALLOWED_PUSH_HOST_SUFFIXES = [
  "fcm.googleapis.com",
  "android.googleapis.com",
  "push.services.mozilla.com",
  "updates.push.services.mozilla.com",
  "notify.windows.com",
  "push.apple.com",
  "windows.com",
  "webpush.opera.com",
  "push.yandex.ru",
];

/**
 * Valida que un endpoint Web Push sea HTTPS público y pertenezca a un servicio
 * de push legítimo (mitiga SSRF y abuso del servidor como proxy).
 */
export function isAllowedPushEndpoint(rawUrl: string): boolean {
  try {
    const url = new URL(rawUrl);
    if (url.protocol !== "https:") return false;
    if (url.username || url.password) return false;
    if (url.port && url.port !== "443") return false;
    const host = url.hostname.toLowerCase();
    if (isPrivateOrLoopbackHost(host)) return false;

    return ALLOWED_PUSH_HOST_SUFFIXES.some(
      (suffix) => host === suffix || host.endsWith(`.${suffix}`),
    );
  } catch {
    return false;
  }
}

/** Valida que el enlace de Checkout Pro provenga de un dominio oficial de Mercado Pago. */
export function isAllowedMercadoPagoUrl(rawUrl: string): boolean {
  try {
    const url = new URL(rawUrl);
    if (url.protocol !== "https:") return false;
    const host = url.hostname.toLowerCase();
    return (
      host === "mercadopago.com" ||
      host.endsWith(".mercadopago.com") ||
      host === "mercadopago.com.ar" ||
      host.endsWith(".mercadopago.com.ar") ||
      host === "mercadopago.com.br" ||
      host.endsWith(".mercadopago.com.br") ||
      host === "mercadopago.cl" ||
      host.endsWith(".mercadopago.cl") ||
      host === "mercadopago.com.mx" ||
      host.endsWith(".mercadopago.com.mx") ||
      host === "mercadopago.com.uy" ||
      host.endsWith(".mercadopago.com.uy")
    );
  } catch {
    return false;
  }
}

/** Extrae la IP del cliente desde headers de proxy estándar (mejor esfuerzo). */
export function getClientIpFromHeaders(headers: Headers): string {
  const forwarded = headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first.slice(0, 64);
  }
  return headers.get("x-real-ip")?.trim().slice(0, 64) || "unknown";
}

type Bucket = { timestamps: number[] };
const rateBuckets = new Map<string, Bucket>();
const MAX_BUCKETS = 2000;

export type RateLimitResult = {
  allowed: boolean;
  remaining: number;
  retryAfterSeconds: number;
};

/**
 * Rate limiter sliding-window en memoria para protección de capa de aplicación.
 * Complementa los límites nativos de Supabase Auth / WAF.
 */
export function checkRateLimit(params: {
  key: string;
  limit: number;
  windowMs: number;
  nowMs?: number;
}): RateLimitResult {
  const { key, limit, windowMs, nowMs = Date.now() } = params;
  const cutoff = nowMs - windowMs;

  if (rateBuckets.size > MAX_BUCKETS) {
    for (const [bucketKey, bucket] of rateBuckets) {
      const alive = bucket.timestamps.filter((ts) => ts > cutoff);
      if (alive.length === 0) rateBuckets.delete(bucketKey);
      else bucket.timestamps = alive;
    }
  }

  const current = rateBuckets.get(key) ?? { timestamps: [] };
  const valid = current.timestamps.filter((ts) => ts > cutoff);

  if (valid.length >= limit) {
    const oldest = valid[0] ?? nowMs;
    const retryAfterSeconds = Math.max(1, Math.ceil((oldest + windowMs - nowMs) / 1000));
    rateBuckets.set(key, { timestamps: valid });
    return { allowed: false, remaining: 0, retryAfterSeconds };
  }

  valid.push(nowMs);
  rateBuckets.set(key, { timestamps: valid });
  return {
    allowed: true,
    remaining: Math.max(0, limit - valid.length),
    retryAfterSeconds: 0,
  };
}

/** Construye la cabecera CSP siguiendo la guía oficial de Next.js 16 (nonce por request). */
export function buildContentSecurityPolicy(params: {
  nonce: string;
  isDev: boolean;
  supabaseOrigin?: string | null;
}): string {
  const { nonce, isDev, supabaseOrigin } = params;
  const connectSources = ["'self'", "https://*.supabase.co", "wss://*.supabase.co"];
  const mediaSources = ["'self'", "blob:", "https://*.supabase.co"];
  const imgSources = ["'self'", "blob:", "data:", "https://*.supabase.co"];

  if (supabaseOrigin) {
    connectSources.push(supabaseOrigin);
    try {
      const ws = new URL(supabaseOrigin);
      ws.protocol = ws.protocol === "https:" ? "wss:" : "ws:";
      connectSources.push(ws.origin);
    } catch {
      // Ignoramos origen inválido.
    }
    mediaSources.push(supabaseOrigin);
    imgSources.push(supabaseOrigin);
  }

  if (isDev) {
    connectSources.push("http://127.0.0.1:*", "http://localhost:*", "ws://127.0.0.1:*", "ws://localhost:*");
    mediaSources.push("http://127.0.0.1:*", "http://localhost:*");
    imgSources.push("http://127.0.0.1:*", "http://localhost:*");
  }

  const directives = [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${isDev ? " 'unsafe-eval'" : ""}`,
    // Radix UI / Recharts / Tailwind v4 usan estilos inline dinámicos para posicionamiento.
    "style-src 'self' 'unsafe-inline'",
    `img-src ${Array.from(new Set(imgSources)).join(" ")}`,
    `media-src ${Array.from(new Set(mediaSources)).join(" ")}`,
    "font-src 'self' data:",
    `connect-src ${Array.from(new Set(connectSources)).join(" ")}`,
    "worker-src 'self'",
    "manifest-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self' https://www.mercadopago.com.ar https://www.mercadopago.com",
    "frame-ancestors 'none'",
    ...(isDev ? [] : ["upgrade-insecure-requests"]),
  ];

  return directives.join("; ");
}

/** Etiquetas legibles en español para eventos de auditoría. */
export function auditActionLabel(action: string): string {
  switch (action) {
    case "insert":
      return "Creación";
    case "update":
      return "Actualización";
    case "delete":
      return "Eliminación";
    case "publish":
      return "Publicación";
    case "confirm_payment":
      return "Pago confirmado";
    case "role_change":
      return "Cambio de rol";
    case "sync":
      return "Entreno sincronizado";
    case "settings_change":
      return "Ajuste de config.";
    case "login":
      return "Inicio de sesión";
    case "logout":
      return "Cierre de sesión";
    case "invite":
      return "Invitación enviada";
    default:
      return action;
  }
}

export function auditEntityLabel(entity: string): string {
  switch (entity) {
    case "students":
      return "Alumnos";
    case "trainers":
      return "Entrenadores";
    case "routines":
      return "Rutinas";
    case "exercises":
      return "Ejercicios";
    case "payments":
      return "Pagos";
    case "memberships":
      return "Membresías";
    case "membership_plans":
      return "Planes";
    case "workout_sessions":
      return "Sesiones";
    case "gym_members":
      return "Usuarios";
    case "gyms":
      return "Gimnasios";
    case "auth.session":
      return "Sesión";
    case "auth.user":
      return "Cuenta";
    default:
      return entity;
  }
}

