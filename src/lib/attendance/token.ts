import { createHmac, timingSafeEqual } from "node:crypto";

/** Ventana de rotación del pase QR en segundos. */
export const QR_WINDOW_SECONDS = 20;
const QR_PREFIX = "K1";
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function deriveQrSecret(): string {
  const dedicated = process.env.ACCESS_QR_SECRET?.trim();
  if (dedicated && dedicated.length >= 16) return dedicated;

  // Derivación separada por dominio usando la clave de servidor ya configurada.
  const base =
    process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() ||
    process.env.MERCADOPAGO_WEBHOOK_SECRET?.trim();
  if (!base) {
    throw new Error("Falta ACCESS_QR_SECRET o SUPABASE_SERVICE_ROLE_KEY para firmar pases QR");
  }
  return createHmac("sha256", base).update("kinetic:access-qr:v1").digest("hex");
}

function computeSignature(params: {
  gymId: string;
  studentId: string;
  slot: number;
  secret: string;
}): string {
  const payload = `${QR_PREFIX}.${params.gymId}.${params.studentId}.${params.slot}`;
  return createHmac("sha256", params.secret)
    .update(payload)
    .digest("base64url")
    .slice(0, 22);
}

export type SignedAccessPass = {
  token: string;
  slot: number;
  issuedAt: number;
  expiresAt: number;
  windowSeconds: number;
};

/**
 * Genera un token compacto y firmado (HMAC-SHA256) válido por 20 segundos:
 * formato: `K1.<gymId>.<studentId>.<slot>.<signature>`
 */
export function createAccessPassToken(params: {
  gymId: string;
  studentId: string;
  nowMs?: number;
  secret?: string;
}): SignedAccessPass {
  const nowMs = params.nowMs ?? Date.now();
  const secret = params.secret ?? deriveQrSecret();
  const windowMs = QR_WINDOW_SECONDS * 1000;
  const slot = Math.floor(nowMs / windowMs);
  const sig = computeSignature({
    gymId: params.gymId,
    studentId: params.studentId,
    slot,
    secret,
  });

  return {
    token: `${QR_PREFIX}.${params.gymId}.${params.studentId}.${slot}.${sig}`,
    slot,
    issuedAt: slot * windowMs,
    expiresAt: (slot + 1) * windowMs,
    windowSeconds: QR_WINDOW_SECONDS,
  };
}

export type VerifyAccessPassResult =
  | { ok: true; gymId: string; studentId: string; slot: number }
  | { ok: false; reason: "malformed" | "expired" | "invalid_signature" | "wrong_gym" };

/**
 * Verifica el token QR con comparación en tiempo constante (`timingSafeEqual`),
 * exige coincidencia de sede (`expectedGymId`) y admite hasta ±1 ventana
 * (skew de reloj menor) alrededor de la ventana actual de 20s.
 */
export function verifyAccessPassToken(params: {
  token: string;
  expectedGymId: string;
  nowMs?: number;
  secret?: string;
  maxSkewWindows?: number;
}): VerifyAccessPassResult {
  const { token, expectedGymId, nowMs = Date.now(), maxSkewWindows = 1 } = params;
  const parts = token.trim().split(".");
  if (parts.length !== 5) return { ok: false, reason: "malformed" };

  const [prefix, gymId, studentId, rawSlot, sig] = parts;
  if (!prefix || !gymId || !studentId || !rawSlot || !sig) {
    return { ok: false, reason: "malformed" };
  }
  if (prefix !== QR_PREFIX) return { ok: false, reason: "malformed" };
  if (!UUID_RE.test(gymId) || !UUID_RE.test(studentId)) return { ok: false, reason: "malformed" };
  if (!/^\d{1,12}$/.test(rawSlot) || !/^[A-Za-z0-9_-]{22}$/.test(sig)) {
    return { ok: false, reason: "malformed" };
  }

  if (gymId.toLowerCase() !== expectedGymId.toLowerCase()) {
    return { ok: false, reason: "wrong_gym" };
  }

  const slot = Number(rawSlot);
  const currentSlot = Math.floor(nowMs / (QR_WINDOW_SECONDS * 1000));
  if (Math.abs(currentSlot - slot) > maxSkewWindows) {
    return { ok: false, reason: "expired" };
  }

  const secret = params.secret ?? deriveQrSecret();
  const expectedSig = computeSignature({ gymId, studentId, slot, secret });
  const a = Buffer.from(sig);
  const b = Buffer.from(expectedSig);
  if (a.length !== b.length || !timingSafeEqual(a, b)) {
    return { ok: false, reason: "invalid_signature" };
  }

  return { ok: true, gymId, studentId, slot };
}
