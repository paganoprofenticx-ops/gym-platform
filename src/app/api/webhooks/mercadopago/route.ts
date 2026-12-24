import { revalidatePath } from "next/cache";
import { NextResponse, type NextRequest } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { logSystemAudit } from "@/lib/audit";
import {
  getMercadoPagoPayment,
  isMercadoPagoConfigured,
  verifyWebhookSignature,
} from "@/lib/mercadopago";
import { checkRateLimit, getClientIpFromHeaders } from "@/lib/security";

export const dynamic = "force-dynamic";

const MAX_WEBHOOK_BYTES = 32_768;
const NUMERIC_RESOURCE_ID = /^\d{1,32}$/;

type WebhookNotification = {
  type?: string;
  action?: string;
  data?: { id?: string | number };
};

/**
 * Webhook real de Mercado Pago: valida la firma HMAC, consulta el pago a la API
 * oficial y confirma la membresía de forma idempotente. No acepta pagos simulados.
 */
export async function POST(request: NextRequest) {
  if (!isMercadoPagoConfigured()) {
    return NextResponse.json({ error: "Mercado Pago no está configurado" }, { status: 503 });
  }

  const clientIp = getClientIpFromHeaders(request.headers);
  const rate = checkRateLimit({
    key: `webhook:mp:${clientIp}`,
    limit: 60,
    windowMs: 60_000,
  });
  if (!rate.allowed) {
    return NextResponse.json(
      { error: "Demasiadas solicitudes" },
      { status: 429, headers: { "Retry-After": String(rate.retryAfterSeconds) } },
    );
  }

  const rawBody = await request.text();
  if (rawBody.length > MAX_WEBHOOK_BYTES) {
    return NextResponse.json({ error: "Payload demasiado grande" }, { status: 413 });
  }

  let body: WebhookNotification;
  try {
    body = JSON.parse(rawBody) as WebhookNotification;
  } catch {
    return NextResponse.json({ error: "Payload inválido" }, { status: 400 });
  }

  const queryDataId = request.nextUrl.searchParams.get("data.id");
  const resourceId = queryDataId || (body.data?.id != null ? String(body.data.id) : "");
  const xSignature = request.headers.get("x-signature");
  const xRequestId = request.headers.get("x-request-id");
  const secret = process.env.MERCADOPAGO_WEBHOOK_SECRET!.trim();

  if (
    !verifyWebhookSignature({
      xSignature,
      xRequestId,
      dataId: queryDataId,
      secret,
    })
  ) {
    return NextResponse.json({ error: "Firma inválida" }, { status: 401 });
  }

  // Los eventos de otros topics se ack-ean sin procesar.
  if (body.type !== "payment" || !resourceId) {
    return NextResponse.json({ ok: true, ignored: true });
  }
  if (!NUMERIC_RESOURCE_ID.test(resourceId)) {
    return NextResponse.json({ error: "Identificador de recurso inválido" }, { status: 400 });
  }

  const admin = createAdminClient();
  const eventId = `${body.action ?? "payment"}:${resourceId}:${xRequestId ?? ""}`;
  const { error: eventError } = await admin.from("webhook_events").insert({
    provider: "mercadopago",
    event_id: eventId,
    payload: body,
  });
  if (eventError) {
    if (eventError.code === "23505") {
      return NextResponse.json({ ok: true, duplicate: true });
    }
    console.error("[mercadopago] No se pudo registrar el evento", eventError.message);
    return NextResponse.json({ error: "No se pudo registrar el evento" }, { status: 500 });
  }

  let mpPayment;
  try {
    mpPayment = await getMercadoPagoPayment(resourceId);
  } catch (error) {
    const isTimeout =
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      (error as { code?: string }).code === "TIMEOUT";
    return NextResponse.json(
      { error: isTimeout ? "Tiempo de espera agotado al verificar el pago" : "No se pudo verificar el pago" },
      { status: isTimeout ? 504 : 502 },
    );
  }
  if (mpPayment.status !== "approved" || !mpPayment.external_reference) {
    return NextResponse.json({ ok: true, ignored: "not_approved" });
  }

  const { data: localPayment, error: paymentError } = await admin
    .from("payments")
    .select("id, gym_id, amount, currency, status, external_reference, provider")
    .eq("provider", "mercadopago")
    .eq("external_reference", mpPayment.external_reference)
    .maybeSingle();
  if (paymentError) {
    return NextResponse.json({ error: "No se pudo localizar el pago" }, { status: 500 });
  }
  if (!localPayment || localPayment.status === "confirmed") {
    return NextResponse.json({ ok: true, ignored: "unknown_or_confirmed" });
  }
  if (
    Number(localPayment.amount) !== mpPayment.transaction_amount ||
    mpPayment.currency_id !== localPayment.currency.trim()
  ) {
    await logSystemAudit({
      gymId: localPayment.gym_id,
      actorUserId: null,
      action: "update",
      entityType: "payments",
      entityId: localPayment.id,
      details: { operation: "webhook_amount_mismatch", provider_payment_id: mpPayment.id },
    });
    return NextResponse.json({ ok: true, ignored: "amount_mismatch" });
  }

  await admin
    .from("payments")
    .update({ provider_payment_id: mpPayment.id })
    .eq("id", localPayment.id);

  const { data: membershipId, error: confirmError } = await admin.rpc("apply_confirmed_payment", {
    p_payment_id: localPayment.id,
  });
  if (confirmError) {
    console.error("[mercadopago] No se pudo activar la membresía", confirmError.message);
    return NextResponse.json({ error: "No se pudo activar la membresía" }, { status: 500 });
  }

  await logSystemAudit({
    gymId: localPayment.gym_id,
    actorUserId: null,
    action: "confirm_payment",
    entityType: "payments",
    entityId: localPayment.id,
    details: {
      provider: "mercadopago",
      provider_payment_id: mpPayment.id,
      membership_id: membershipId,
    },
  });

  revalidatePath("/mi");
  revalidatePath("/membresias");
  revalidatePath("/panel");
  return NextResponse.json({ ok: true, membership_id: membershipId });
}
