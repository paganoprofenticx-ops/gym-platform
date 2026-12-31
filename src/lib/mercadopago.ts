import { createHmac, timingSafeEqual } from "node:crypto";
import { AppError } from "@/lib/errors";
import { fetchWithTimeout, PAYMENT_TIMEOUT_MS } from "@/lib/timeout";

const API_BASE = "https://api.mercadopago.com";
/** Tolerancia máxima para el timestamp de la firma (replay protection). */
const MAX_SIGNATURE_AGE_MS = 10 * 60 * 1000;

type Config = {
  accessToken: string;
  webhookSecret: string;
};

export function isMercadoPagoConfigured(): boolean {
  return Boolean(
    process.env.MERCADOPAGO_ACCESS_TOKEN?.trim() &&
      process.env.MERCADOPAGO_WEBHOOK_SECRET?.trim(),
  );
}

async function getConfig(): Promise<Config> {
  const accessToken = process.env.MERCADOPAGO_ACCESS_TOKEN?.trim();
  const webhookSecret = process.env.MERCADOPAGO_WEBHOOK_SECRET?.trim();
  if (!accessToken || !webhookSecret) {
    throw new AppError(
      "UNKNOWN",
      "Mercado Pago no está configurado. Comunicate con el gimnasio para abonar tu membresía.",
    );
  }
  return { accessToken, webhookSecret };
}

/** Verifica la firma `x-signature` de Mercado Pago (HMAC-SHA256 sobre el manifest canónico). */
export function verifyWebhookSignature(params: {
  xSignature: string | null;
  xRequestId: string | null;
  dataId: string | null;
  secret: string;
  nowMs?: number;
}): boolean {
  const { xSignature, xRequestId, dataId, secret, nowMs = Date.now() } = params;
  if (!xSignature || !secret) return false;

  const fields = new Map<string, string>();
  for (const part of xSignature.split(",")) {
    const separator = part.indexOf("=");
    if (separator === -1) continue;
    fields.set(part.slice(0, separator).trim().toLowerCase(), part.slice(separator + 1).trim());
  }
  const ts = fields.get("ts");
  const v1 = fields.get("v1");
  if (!ts || !/^\d+$/.test(ts) || !v1 || !/^[0-9a-f]+$/i.test(v1)) return false;

  const manifestParts: string[] = [];
  if (dataId) manifestParts.push(`id:${dataId.toLowerCase()}`);
  if (xRequestId) manifestParts.push(`request-id:${xRequestId}`);
  manifestParts.push(`ts:${ts}`);
  const manifest = `${manifestParts.join(";")};`;

  const expected = createHmac("sha256", secret).update(manifest).digest();
  const received = Buffer.from(v1, "hex");
  if (expected.length !== received.length || !timingSafeEqual(expected, received)) return false;

  const numericTs = Number(ts);
  const tsMs = numericTs < 1e12 ? numericTs * 1000 : numericTs;
  return Math.abs(nowMs - tsMs) <= MAX_SIGNATURE_AGE_MS;
}

export type MercadoPagoPayment = {
  id: string;
  status: string;
  external_reference: string | null;
  transaction_amount: number;
  currency_id: string;
};

/** Consulta el pago a la API de Mercado Pago; el webhook por sí solo no es fuente de verdad. */
export async function getMercadoPagoPayment(paymentId: string): Promise<MercadoPagoPayment> {
  const { accessToken } = await getConfig();
  const response = await fetchWithTimeout(
    `${API_BASE}/v1/payments/${encodeURIComponent(paymentId)}`,
    {
      headers: { Authorization: `Bearer ${accessToken}` },
      cache: "no-store",
    },
    PAYMENT_TIMEOUT_MS,
    "Mercado Pago tardó demasiado al verificar el pago.",
  );
  if (!response.ok) {
    throw new AppError("UNKNOWN", "No se pudo verificar el pago en Mercado Pago");
  }
  const data = (await response.json()) as {
    id?: number | string;
    status?: string;
    external_reference?: string | null;
    transaction_amount?: number;
    currency_id?: string;
  };
  return {
    id: String(data.id ?? paymentId),
    status: data.status ?? "",
    external_reference: data.external_reference ?? null,
    transaction_amount: Number(data.transaction_amount ?? 0),
    currency_id: data.currency_id ?? "",
  };
}
