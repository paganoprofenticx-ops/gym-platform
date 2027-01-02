"use server";

import { revalidatePath } from "next/cache";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireActionPermission } from "@/lib/auth/guards";
import { AppError, failure, success, type ActionResult } from "@/lib/errors";
import {
  getNextPlatformBillingPeriod,
  getPlatformBillingToday,
} from "@/lib/billing/platform";
import { createClient } from "@/lib/supabase/server";
import { uuidSchema } from "@/lib/validation/common";
import {
  platformSubscriptionSchema,
  type PlatformSubscriptionInput,
} from "@/lib/validation/platform-billing";

export async function savePlatformSubscriptionAction(
  gymId: string,
  input: PlatformSubscriptionInput,
): Promise<ActionResult> {
  try {
    await requireActionPermission("gyms:manage");
    const id = uuidSchema.parse(gymId);
    const parsed = platformSubscriptionSchema.parse(input);
    const admin = createAdminClient();

    const { data: gym, error: gymError } = await admin
      .from("gyms")
      .select("id")
      .eq("id", id)
      .maybeSingle();
    if (gymError) throw gymError;
    if (!gym) throw new AppError("NOT_FOUND", "No se encontró el gimnasio");

    const { error } = await admin.from("platform_subscriptions").upsert(
      {
        gym_id: id,
        plan_name: parsed.plan_name,
        amount: parsed.amount,
        currency: parsed.currency,
        billing_day: parsed.billing_day,
        period_start: parsed.period_start,
        period_end: parsed.period_end,
        status: parsed.status,
        notes: parsed.notes ?? null,
      },
      { onConflict: "gym_id" },
    );
    if (error) throw error;

    revalidatePath("/gimnasios");
    revalidatePath("/panel");
    return success(undefined);
  } catch (error) {
    return failure(error);
  }
}

export async function markPlatformSubscriptionPaidAction(
  gymId: string,
): Promise<ActionResult<{ periodStart: string; periodEnd: string }>> {
  try {
    await requireActionPermission("gyms:manage");
    const id = uuidSchema.parse(gymId);
    const admin = createAdminClient();
    const { data: subscription, error: subscriptionError } = await admin
      .from("platform_subscriptions")
      .select("amount, billing_day, period_end")
      .eq("gym_id", id)
      .maybeSingle();
    if (subscriptionError) throw subscriptionError;
    if (!subscription) {
      throw new AppError("NOT_FOUND", "Primero configurá el abono de este gimnasio");
    }

    const { count: existingPayments, error: paymentError } = await admin
      .from("platform_payments")
      .select("id", { count: "exact", head: true })
      .eq("gym_id", id)
      .eq("period_end", subscription.period_end)
      .eq("status", "confirmed");
    if (paymentError) throw paymentError;
    if ((existingPayments ?? 0) > 0) {
      throw new AppError("CONFLICT", "El vencimiento actual ya figura como pagado");
    }

    const { periodStart, periodEnd } = getNextPlatformBillingPeriod(
      subscription.period_end,
      subscription.billing_day,
      getPlatformBillingToday(),
    );
    const supabase = await createClient();
    const { error } = await supabase.rpc("apply_platform_payment", {
      p_gym_id: id,
      p_amount: Number(subscription.amount),
      p_period_start: periodStart,
      p_period_end: periodEnd,
      p_method: "transfer",
      p_notes: "Pago registrado desde el informe de facturación de plataforma",
      p_external_reference: `platform-payment:${id}:${subscription.period_end}`,
    });
    if (error) throw error;

    revalidatePath("/gimnasios");
    revalidatePath("/panel");
    return success({ periodStart, periodEnd });
  } catch (error) {
    return failure(error);
  }
}
