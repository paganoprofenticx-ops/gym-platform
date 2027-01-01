const IPV4_OCTET = /^(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)$/;
const IPV6_CHARS = /^[0-9a-f:.]+$/i;

function normalizeIp(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const candidate = raw.split(",")[0]?.trim() ?? "";
  if (!candidate || candidate.length > 64) return null;

  const octets = candidate.split(".");
  if (octets.length === 4 && octets.every((part) => IPV4_OCTET.test(part))) {
    return candidate;
  }
  if (candidate.includes(":") && IPV6_CHARS.test(candidate)) {
    return candidate;
  }
  return null;
}

/**
 * Extrae la IP del cliente desde headers de proxy estándar.
 * Prioriza `x-real-ip` (estable en Vercel) y, si solo hay `x-forwarded-for`,
 * toma la última IP válida: la añadida por el proxy de confianza, evitando que
 * un prefijo manipulado por el cliente altere la clave del rate limiter.
 */
export function getClientIpFromHeaders(headers: Headers): string {
  const realIp = normalizeIp(headers.get("x-real-ip"));
  if (realIp) return realIp;

  const forwarded = headers.get("x-forwarded-for");
  if (forwarded) {
    const candidates = forwarded.split(",");
    for (let index = candidates.length - 1; index >= 0; index -= 1) {
      const ip = normalizeIp(candidates[index]);
      if (ip) return ip;
    }
  }
  return "unknown";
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
