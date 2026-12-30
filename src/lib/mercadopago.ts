import { createHmac, timingSafeEqual } from "node:crypto";
import { AppError } from "@/lib/errors";
import { isAllowedMercadoPagoUrl } from "@/lib/security";
import { getAppUrl } from "@/lib/env";
import { fetchWithTimeout, PAYMENT_TIMEOUT_MS } from "@/lib/timeout";

const API_BASE = "https://api.mercadopago.com";
/** Tolerancia máxima para el timestamp de la firma (replay protection). */
const MAX_SIGNATURE_AGE_MS = 10 * 60 * 1000;

type Config = {
  accessToken: string;
  webhookSecret: string;
  appUrl: string;
};

export function isMercadoPagoConfigured(): boolean {
  return Boolean(
    process.env.MERCADOPAGO_ACCESS_TOKEN?.trim() &&
      process.env.MERCADOPAGO_WEBHOOK_SECRET?.trim(),
  );
}

function getConfig(): Config {
  const accessToken = process.env.MERCADOPAGO_ACCESS_TOKEN?.trim();
  const webhookSecret = process.env.MERCADOPAGO_WEBHOOK_SECRET?.trim();
  if (!accessToken || !webhookSecret) {
    throw new AppError(
      "UNKNOWN",
      "Mercado Pago no está configurado. Comunicate con el gimnasio para abonar tu membresía.",
    );
  }
  const appUrl = (getAppUrl() || "http://localhost:3000").replace(/\/$/, "");
  return { accessToken, webhookSecret, appUrl };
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

export type CheckoutPreference = {
  id: string;
  init_point: string;
};

/** Crea una preferencia real de Checkout Pro; nunca simula un cobro. */
export async function createCheckoutPreference(params: {
  planName: string;
  amount: number;
  externalReference: string;
}): Promise<CheckoutPreference> {
  const { accessToken, appUrl } = getConfig();
  const response = await fetchWithTimeout(
    `${API_BASE}/checkout/preferences`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
        "X-Idempotency-Key": `pref-${params.externalReference}`,
      },
      body: JSON.stringify({
        items: [
          {
            title: `Membresía ${params.planName}`,
            quantity: 1,
            unit_price: params.amount,
            currency_id: "ARS",
          },
        ],
        external_reference: params.externalReference,
        binary_mode: true,
        back_urls: {
          success: `${appUrl}/mi?pago=exito`,
          pending: `${appUrl}/mi?pago=pendiente`,
          failure: `${appUrl}/mi?pago=rechazado`,
        },
        auto_return: "approved",
        notification_url: `${appUrl}/api/webhooks/mercadopago`,
      }),
      cache: "no-store",
    },
    PAYMENT_TIMEOUT_MS,
    "Mercado Pago tardó demasiado en responder. Intentá nuevamente en unos instantes.",
  );

  if (!response.ok) {
    throw new AppError("UNKNOWN", "No se pudo iniciar el cobro en Mercado Pago");
  }
  const data = (await response.json()) as { id?: string; init_point?: string };
  if (!data.id || !data.init_point || !isAllowedMercadoPagoUrl(data.init_point)) {
    throw new AppError("UNKNOWN", "Mercado Pago no devolvió un enlace de pago válido");
  }
  return { id: data.id, init_point: data.init_point };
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
  const { accessToken } = getConfig();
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
