import { createClient } from "@/lib/supabase/server";
import { requireRole } from "@/lib/auth/guards";
import { DEFAULT_BILLING_CUTOFF_DAY } from "@/lib/billing/cutoff";
import { isMercadoPagoConfigured } from "@/lib/mercadopago";
import type {
  MembershipStatus,
  PaymentMethod,
  PaymentStatus,
} from "@/types/database";

export type BillingPlan = {
  id: string;
  name: string;
  description: string | null;
  price: number;
  duration_days: number;
  training_frequency: number | null;
  benefits: string[];
  is_active: boolean;
};

export type BillingMembership = {
  id: string;
  student_id: string;
  student_name: string;
  plan_id: string;
  plan_name: string;
  start_date: string;
  end_date: string;
  status: MembershipStatus;
  auto_renew: boolean;
};

export type BillingPayment = {
  id: string;
  student_id: string;
  student_name: string;
  plan_id: string | null;
  plan_name: string | null;
  amount: number;
  currency: string;
  paid_at: string;
  method: PaymentMethod;
  status: PaymentStatus;
  provider: string | null;
  provider_payment_id: string | null;
  external_reference: string | null;
  notes: string | null;
};

export type BillingData = {
  plans: BillingPlan[];
  memberships: BillingMembership[];
  payments: BillingPayment[];
  students: { id: string; first_name: string; last_name: string }[];
  billingCutoffDay: number;
  mercadopagoConfigured: boolean;
};

export async function getBillingData(): Promise<BillingData> {
  const context = await requireRole("super_admin", "admin");
  const supabase = await createClient();

  const [planRows, membershipRows, paymentRows, studentRows, gymRow] = await Promise.all([
    supabase
      .from("membership_plans")
      .select(
        "id, name, description, price, duration_days, training_frequency, benefits, is_active",
      )
      .order("name"),
    supabase
      .from("memberships")
      .select("id, student_id, plan_id, start_date, end_date, status, auto_renew")
      .order("created_at", { ascending: false })
      .limit(200),
    supabase
      .from("payments")
      .select(
        "id, student_id, plan_id, amount, currency, paid_at, method, status, provider, provider_payment_id, external_reference, notes",
      )
      .order("paid_at", { ascending: false })
      .limit(200),
    supabase.from("students").select("id, first_name, last_name").order("last_name").limit(500),
    supabase.from("gyms").select("billing_cutoff_day").eq("id", context.gymId).maybeSingle(),
  ]);

  const studentNames = new Map(
    (studentRows.data ?? []).map((s) => [s.id, `${s.first_name} ${s.last_name}`]),
  );
  const planNames = new Map((planRows.data ?? []).map((p) => [p.id, p.name]));

  return {
    plans: (planRows.data ?? []).map((plan) => ({
      ...plan,
      price: Number(plan.price),
      benefits: plan.benefits ?? [],
    })),
    memberships: (membershipRows.data ?? []).map((membership) => ({
      ...membership,
      student_name: studentNames.get(membership.student_id) ?? "Alumno",
      plan_name: planNames.get(membership.plan_id) ?? "Plan",
    })),
    payments: (paymentRows.data ?? []).map((payment) => ({
      ...payment,
      amount: Number(payment.amount),
      student_name: studentNames.get(payment.student_id) ?? "Alumno",
      plan_name: payment.plan_id ? (planNames.get(payment.plan_id) ?? null) : null,
    })),
    students: (studentRows.data ?? []).map((s) => ({
      id: s.id,
      first_name: s.first_name,
      last_name: s.last_name,
    })),
    billingCutoffDay: gymRow.data?.billing_cutoff_day ?? DEFAULT_BILLING_CUTOFF_DAY,
    mercadopagoConfigured: isMercadoPagoConfigured(),
  };
}
