"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireActionPermission, requireRole } from "@/lib/auth/guards";
import { logSystemAudit } from "@/lib/audit";
import { AppError, failure, success, type ActionResult } from "@/lib/errors";
import { isMercadoPagoConfigured, createCheckoutPreference } from "@/lib/mercadopago";
import { isPushConfigured } from "@/lib/push/config";
import { sendPushToUser } from "@/lib/push/deliver";
import { createAdminClient } from "@/lib/supabase/admin";
import { uuidSchema } from "@/lib/validation/common";
import {
  checkoutSchema,
  membershipPlanSchema,
  membershipSchema,
  paymentSchema,
  type MembershipInput,
  type MembershipPlanInput,
  type PaymentInput,
} from "@/lib/validation/billing";

function revalidateBilling(): void {
  revalidatePath("/membresias");
  revalidatePath("/panel");
  revalidatePath("/mi");
  revalidatePath("/alumnos");
}

/** Verifica que un alumno pertenezca al gimnasio activo. */
async function assertGymStudent(
  supabase: Awaited<ReturnType<typeof createClient>>,
  gymId: string,
  studentId: string,
): Promise<void> {
  const { data } = await supabase
    .from("students")
    .select("id")
    .eq("gym_id", gymId)
    .eq("id", studentId)
    .maybeSingle();
  if (!data) throw new AppError("NOT_FOUND", "No se encontró el alumno en este gimnasio");
}

export async function saveMembershipPlanAction(
  input: MembershipPlanInput & { id?: string },
): Promise<ActionResult<{ id: string }>> {
  try {
    const context = await requireActionPermission("memberships:manage");
    const parsed = membershipPlanSchema.parse(input);
    const supabase = await createClient();

    const payload = {
      ...parsed,
      benefits: parsed.benefits.map((item) => item.trim()).filter(Boolean),
      training_frequency: parsed.training_frequency ?? null,
      description: parsed.description?.trim() || null,
    };

    const planId = input.id ? uuidSchema.parse(input.id) : null;
    const { data, error } = planId
      ? await supabase
          .from("membership_plans")
          .update(payload)
          .eq("id", planId)
          .eq("gym_id", context.gymId)
          .select("id")
          .single()
      : await supabase
          .from("membership_plans")
          .insert({ ...payload, gym_id: context.gymId })
          .select("id")
          .single();

    if (error) throw error;
    revalidateBilling();
    return success({ id: data.id });
  } catch (error) {
    return failure(error);
  }
}

export async function saveMembershipAction(
  input: MembershipInput & { id?: string },
): Promise<ActionResult<{ id: string }>> {
  try {
    const context = await requireActionPermission("memberships:manage");
    const parsed = membershipSchema.parse(input);
    const supabase = await createClient();
    await assertGymStudent(supabase, context.gymId, parsed.student_id);

    const { data: plan } = await supabase
      .from("membership_plans")
      .select("id")
      .eq("gym_id", context.gymId)
      .eq("id", parsed.plan_id)
      .maybeSingle();
    if (!plan) throw new AppError("NOT_FOUND", "No se encontró el plan en este gimnasio");

    const payload = {
      student_id: parsed.student_id,
      plan_id: parsed.plan_id,
      start_date: parsed.start_date,
      end_date: parsed.end_date,
      auto_renew: parsed.auto_renew,
      status: "active" as const,
      cancelled_at: null,
    };

    const membershipId = input.id ? uuidSchema.parse(input.id) : null;
    const { data, error } = membershipId
      ? await supabase
          .from("memberships")
          .update(payload)
          .eq("id", membershipId)
          .eq("gym_id", context.gymId)
          .select("id")
          .single()
      : await supabase
          .from("memberships")
          .insert({ ...payload, gym_id: context.gymId })
          .select("id")
          .single();
    if (error) throw error;
    revalidateBilling();
    return success({ id: data.id });
  } catch (error) {
    return failure(error);
  }
}

export async function cancelMembershipAction(
  membershipId: string,
): Promise<ActionResult<undefined>> {
  try {
    const context = await requireActionPermission("memberships:manage");
    if (!uuidSchema.safeParse(membershipId).success) {
      throw new AppError("VALIDATION_ERROR", "Identificador inválido");
    }
    const supabase = await createClient();
    const { error } = await supabase
      .from("memberships")
      .update({ status: "cancelled", cancelled_at: new Date().toISOString() })
      .eq("id", membershipId)
      .eq("gym_id", context.gymId)
      .eq("status", "active");
    if (error) throw error;
    revalidateBilling();
    return success(undefined);
  } catch (error) {
    return failure(error);
  }
}

export async function refreshMembershipStatusesAction(): Promise<ActionResult<undefined>> {
  try {
    const context = await requireActionPermission("memberships:manage");
    const supabase = await createClient();
    const since = new Date(Date.now() - 2000).toISOString();
    const { error } = await supabase.rpc("refresh_membership_statuses");
    if (error) throw error;

    if (isPushConfigured()) {
      const { data: newNotifications } = await createAdminClient()
        .from("notifications")
        .select("gym_id, user_id, type, title, body")
        .eq("gym_id", context.gymId)
        .in("type", ["membership_expired", "membership_expiring"])
        .gte("created_at", since);
      for (const notification of newNotifications ?? []) {
        await sendPushToUser({
          gymId: notification.gym_id,
          userId: notification.user_id,
          title: notification.title,
          body: notification.body,
          url: "/mi",
          tag: notification.type,
        }).catch((err) => {
          console.error("[billing] Push no entregado", err instanceof Error ? err.message : err);
        });
      }
    }

    await logSystemAudit({
      gymId: context.gymId,
      actorUserId: context.userId,
      action: "update",
      entityType: "memberships",
      details: { operation: "refresh_expirations" },
    });
    revalidateBilling();
    return success(undefined);
  } catch (error) {
    return failure(error);
  }
}

export async function savePaymentAction(
  input: PaymentInput,
): Promise<ActionResult<{ id: string; membershipId: string | null }>> {
  try {
    const context = await requireActionPermission("payments:manage");
    const parsed = paymentSchema.parse(input);
    const supabase = await createClient();
    await assertGymStudent(supabase, context.gymId, parsed.student_id);

    if (parsed.plan_id) {
      const { data: plan } = await supabase
        .from("membership_plans")
        .select("id")
        .eq("gym_id", context.gymId)
        .eq("id", parsed.plan_id)
        .maybeSingle();
      if (!plan) throw new AppError("NOT_FOUND", "No se encontró el plan en este gimnasio");
    }

    // Se inserta siempre como `pending` para que la confirmación pase por el RPC
    // atómico `apply_confirmed_payment`, que crea/renueva la membresía.
    const { data: payment, error: insertError } = await supabase
      .from("payments")
      .insert({
        gym_id: context.gymId,
        student_id: parsed.student_id,
        plan_id: parsed.plan_id || null,
        amount: parsed.amount,
        currency: parsed.currency,
        paid_at: parsed.paid_at,
        method: parsed.method,
        period_start: parsed.period_start || null,
        period_end: parsed.period_end || null,
        notes: parsed.notes?.trim() || null,
        recorded_by: context.userId,
        status: "pending",
      })
      .select("id")
      .single();
    if (insertError) throw insertError;

    let membershipId: string | null = null;
    if (parsed.status === "confirmed") {
      const { data, error } = await supabase.rpc("apply_confirmed_payment", {
        p_payment_id: payment.id,
      });
      if (error) throw error;
      membershipId = data as string;
      await logSystemAudit({
        gymId: context.gymId,
        actorUserId: context.userId,
        action: "confirm_payment",
        entityType: "payments",
        entityId: payment.id,
        details: { membership_id: membershipId, amount: parsed.amount, method: parsed.method },
      });
    }

    revalidateBilling();
    return success({ id: payment.id, membershipId });
  } catch (error) {
    return failure(error);
  }
}

export async function confirmPaymentAction(
  paymentId: string,
): Promise<ActionResult<{ membershipId: string }>> {
  try {
    const context = await requireActionPermission("payments:manage");
    if (!uuidSchema.safeParse(paymentId).success) {
      throw new AppError("VALIDATION_ERROR", "Identificador inválido");
    }
    const supabase = await createClient();
    const { data, error } = await supabase.rpc("apply_confirmed_payment", {
      p_payment_id: paymentId,
    });
    if (error) throw error;
    await logSystemAudit({
      gymId: context.gymId,
      actorUserId: context.userId,
      action: "confirm_payment",
      entityType: "payments",
      entityId: paymentId,
      details: { membership_id: data },
    });
    revalidateBilling();
    return success({ membershipId: data as string });
  } catch (error) {
    return failure(error);
  }
}

export async function voidPaymentAction(paymentId: string): Promise<ActionResult<undefined>> {
  try {
    const context = await requireActionPermission("payments:manage");
    if (!uuidSchema.safeParse(paymentId).success) {
      throw new AppError("VALIDATION_ERROR", "Identificador inválido");
    }
    const supabase = await createClient();
    const { error } = await supabase
      .from("payments")
      .update({ status: "void" })
      .eq("id", paymentId)
      .eq("gym_id", context.gymId)
      .eq("status", "pending");
    if (error) throw error;
    revalidateBilling();
    return success(undefined);
  } catch (error) {
    return failure(error);
  }
}

/** Inicia un checkout real de Mercado Pago para la renovación/compra del alumno. */
export async function startCheckoutAction(planId: string): Promise<ActionResult<{ initPoint: string }>> {
  try {
    const context = await requireRole("student");
    const parsed = checkoutSchema.parse({ plan_id: planId });
    if (!isMercadoPagoConfigured()) {
      throw new AppError(
        "UNKNOWN",
        "Mercado Pago no está configurado. Comunicate con el gimnasio para abonar tu membresía.",
      );
    }
    const supabase = await createClient();
    const { data: plan } = await supabase
      .from("membership_plans")
      .select("id, name, price, is_active")
      .eq("gym_id", context.gymId)
      .eq("id", parsed.plan_id)
      .eq("is_active", true)
      .maybeSingle();
    if (!plan) throw new AppError("NOT_FOUND", "El plan no está disponible");

    const { data: studentId, error: studentError } = await supabase.rpc("my_student_id");
    if (studentError) throw studentError;
    if (!studentId) throw new AppError("FORBIDDEN", "Tu usuario no está vinculado a un alumno");

    const externalReference = randomUUID();
    const { error: paymentError } = await supabase.from("payments").insert({
      gym_id: context.gymId,
      student_id: studentId,
      plan_id: plan.id,
      amount: plan.price,
      currency: "ARS",
      method: "mercadopago",
      provider: "mercadopago",
      external_reference: externalReference,
      status: "pending",
      notes: `Checkout plan ${plan.name}`,
    });
    if (paymentError) throw paymentError;

    const preference = await createCheckoutPreference({
      planName: plan.name,
      amount: Number(plan.price),
      externalReference,
    });
    return success({ initPoint: preference.init_point });
  } catch (error) {
    return failure(error);
  }
}
