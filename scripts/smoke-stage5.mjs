// Verificación end-to-end de la Etapa 5 (planes, membresías, pagos y webhook).
// Requiere el servidor Next en http://localhost:3000.
// Uso: node scripts/smoke-stage5.mjs
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { createClient } from "@supabase/supabase-js";

const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";
const envText = readFileSync(join(process.cwd(), ".env.local"), "utf8");
const env = Object.fromEntries(
  envText
    .split(/\r?\n/)
    .filter((line) => line && !line.trim().startsWith("#"))
    .map((line) => {
      const index = line.indexOf("=");
      return [line.slice(0, index).trim(), line.slice(index + 1).trim()];
    }),
);
const url = env.NEXT_PUBLIC_SUPABASE_URL;
const anon = env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const admin = createClient(url, env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });

let passed = 0;
let total = 0;
function check(name, condition, detail = "") {
  total += 1;
  if (condition) {
    passed += 1;
    console.log(`PASS  ${name}${detail ? ` — ${detail}` : ""}`);
  } else {
    console.error(`FAIL  ${name}${detail ? ` — ${detail}` : ""}`);
  }
}

function makeCookie(accessToken, refreshToken) {
  return (
    `sb-${new URL(url).hostname.split(".")[0]}-auth-token=` +
    encodeURIComponent(
      JSON.stringify({
        access_token: accessToken,
        refresh_token: refreshToken,
        token_type: "bearer",
        expires_in: 3600,
        expires_at: Math.floor(Date.now() / 1000) + 3600,
      }),
    )
  );
}

async function findActionIds(cookie, page, names) {
  const html = await fetch(`${appUrl}${page}`, { headers: { cookie } }).then((r) => r.text());
  const srcs = [...html.matchAll(/src="([^"]+\.js[^"]*)"/g)].map((m) => m[1]);
  const found = new Map();
  for (const src of srcs) {
    const js = await fetch(new URL(src, appUrl), { headers: { cookie } }).then((r) => r.text());
    for (const name of names) {
      if (found.has(name)) continue;
      const match = js.match(new RegExp(`"([0-9a-f]{42})":\\{"name":"${name}"\\}`));
      if (match) found.set(name, match[1]);
    }
    if (found.size === names.length) break;
  }
  return found;
}

async function callAction(cookie, actionId, args, page = "/membresias") {
  const res = await fetch(`${appUrl}${page}`, {
    method: "POST",
    headers: {
      cookie,
      "Next-Action": actionId,
      "Content-Type": "text/plain;charset=UTF-8",
    },
    body: JSON.stringify(args),
  });
  return res.text();
}

const suffix = Math.random().toString(16).slice(2, 8);
const adminEmail = `admin-billing-${suffix}@kinetic.test`;
const studentEmail = `student-billing-${suffix}@kinetic.test`;
const password = "BillingSeguro123";
const planName = `Plan Smoke ${suffix}`;
let gymId;
let adminUserId;
let studentUserId;
let studentId;

try {
  const { data: gym, error: gymError } = await admin.from("gyms").select("id").limit(1).maybeSingle();
  if (gymError) throw gymError;
  if (!gym) throw new Error("No hay gimnasios en la BD para el smoke");
  gymId = gym.id;

  const createdAdmin = await admin.auth.admin.createUser({
    email: adminEmail,
    password,
    email_confirm: true,
    user_metadata: { full_name: "Admin Billing", gym_id: gymId, role: "admin" },
  });
  if (createdAdmin.error) throw createdAdmin.error;
  adminUserId = createdAdmin.data.user.id;

  const createdStudent = await admin.auth.admin.createUser({
    email: studentEmail,
    password,
    email_confirm: true,
    user_metadata: { full_name: "Alumno Billing", gym_id: gymId, role: "student" },
  });
  if (createdStudent.error) throw createdStudent.error;
  studentUserId = createdStudent.data.user.id;

  const { data: student, error: studentError } = await admin
    .from("students")
    .insert({
      gym_id: gymId,
      user_id: studentUserId,
      first_name: "Alumno",
      last_name: "Billing",
      dni: `DNI${suffix}`,
      status: "active",
    })
    .select("id")
    .single();
  if (studentError) throw studentError;
  studentId = student.id;

  const adminClient = createClient(url, anon, { auth: { persistSession: false } });
  const studentClient = createClient(url, anon, { auth: { persistSession: false } });
  const adminSignIn = await adminClient.auth.signInWithPassword({ email: adminEmail, password });
  if (adminSignIn.error) throw adminSignIn.error;
  const studentSignIn = await studentClient.auth.signInWithPassword({ email: studentEmail, password });
  if (studentSignIn.error) throw studentSignIn.error;
  const adminCookie = makeCookie(adminSignIn.data.session.access_token, adminSignIn.data.session.refresh_token);
  const studentCookie = makeCookie(studentSignIn.data.session.access_token, studentSignIn.data.session.refresh_token);

  const billingHtml = await fetch(`${appUrl}/membresias`, { headers: { cookie: adminCookie } }).then((r) => r.text());
  check("/membresias renderiza la gestión de planes, membresías y pagos",
    billingHtml.includes("Membresías y pagos") &&
      billingHtml.includes("Planes de membresía") &&
      billingHtml.includes("Actualizar vencimientos") &&
      billingHtml.includes(">Pagos"),
    `len=${billingHtml.length}`);

  const miHtml = await fetch(`${appUrl}/mi`, { headers: { cookie: studentCookie } }).then((r) => r.text());
  check("/mi incluye la pestaña Membresía", miHtml.includes("Membresía"));

  const actionNames = [
    "saveMembershipPlanAction",
    "saveMembershipAction",
    "savePaymentAction",
    "confirmPaymentAction",
    "voidPaymentAction",
    "refreshMembershipStatusesAction",
  ];
  const billingActions = await findActionIds(adminCookie, "/membresias", actionNames);
  for (const name of actionNames) {
    check(`Se resuelve el Server Action ${name}`, Boolean(billingActions.get(name)), billingActions.get(name) ?? "");
  }
  if (actionNames.some((name) => !billingActions.has(name))) throw new Error("Faltan Server Actions de facturación");

  const checkoutActions = await findActionIds(studentCookie, "/mi", ["startCheckoutAction"]);
  check("Se resuelve startCheckoutAction en /mi", Boolean(checkoutActions.get("startCheckoutAction")));

  const planResult = await callAction(adminCookie, billingActions.get("saveMembershipPlanAction"), [
    {
      name: planName,
      description: "Plan de prueba",
      price: 25000,
      duration_days: 30,
      training_frequency: 3,
      benefits: ["Musculación", "Clases"],
      is_active: true,
    },
  ]);
  check("saveMembershipPlanAction crea un plan admin", planResult.includes('"ok":true'), planResult.slice(0, 220));
  const { data: plan, error: planError } = await admin
    .from("membership_plans")
    .select("id, price, duration_days, benefits")
    .eq("name", planName)
    .single();
  if (planError) throw planError;
  check("El plan persiste con precio ARS y beneficios", Number(plan.price) === 25000 && plan.benefits.length === 2);

  const studentPlanWrite = await studentClient.from("membership_plans").insert({
    gym_id: gymId,
    name: `Falso ${suffix}`,
    price: 1,
    duration_days: 1,
  });
  check("RLS impide que un alumno cree planes", Boolean(studentPlanWrite.error));

  const paidAt = new Date().toISOString();
  const paymentResult = await callAction(adminCookie, billingActions.get("savePaymentAction"), [
    {
      student_id: studentId,
      plan_id: plan.id,
      amount: 25000,
      currency: "ARS",
      paid_at: paidAt,
      method: "cash",
      status: "confirmed",
      period_start: "",
      period_end: "",
      notes: "Pago smoke",
    },
  ]);
  check("savePaymentAction confirma pago y activa membresía",
    paymentResult.includes('"ok":true'), paymentResult.slice(0, 220));

  const { data: memberships } = await admin.from("memberships").select("*").eq("student_id", studentId);
  const { data: payments } = await admin.from("payments").select("*").eq("student_id", studentId);
  check("Se crea exactamente 1 membresía activa y 1 pago confirmado",
    memberships?.length === 1 && memberships[0].status === "active" && payments?.length === 1 && payments[0].status === "confirmed" && payments[0].membership_id === memberships[0].id,
    `membresías=${memberships?.length} pagos=${payments?.length}`);

  const repeatedConfirm = await callAction(adminCookie, billingActions.get("confirmPaymentAction"), [payments[0].id]);
  check("confirmPaymentAction es idempotente", repeatedConfirm.includes('"ok":true'));
  const { data: afterRepeat } = await admin.from("memberships").select("id").eq("student_id", studentId);
  check("Reconfirmar no duplica membresías", afterRepeat?.length === 1);

  const pendingResult = await callAction(adminCookie, billingActions.get("savePaymentAction"), [
    {
      student_id: studentId,
      plan_id: plan.id,
      amount: 25000,
      currency: "ARS",
      paid_at: paidAt,
      method: "transfer",
      status: "pending",
      period_start: "",
      period_end: "",
      notes: "Pendiente smoke",
    },
  ]);
  check("savePaymentAction registra pagos pendientes", pendingResult.includes('"ok":true'));
  const { data: pendingPayment } = await admin
    .from("payments")
    .select("id")
    .eq("student_id", studentId)
    .eq("status", "pending")
    .single();
  const voidResult = await callAction(adminCookie, billingActions.get("voidPaymentAction"), [pendingPayment.id]);
  check("voidPaymentAction anula un pago pendiente", voidResult.includes('"ok":true'));
  const voidedConfirm = await callAction(adminCookie, billingActions.get("confirmPaymentAction"), [pendingPayment.id]);
  check("No se puede confirmar un pago anulado", voidedConfirm.includes('"ok":false'), voidedConfirm.slice(0, 220));

  const studentPayments = await studentClient.from("payments").select("id").eq("student_id", studentId);
  check("RLS permite al alumno leer solo sus pagos confirmados", studentPayments.data?.length === 1);
  await studentClient.from("memberships").update({ status: "cancelled" }).eq("id", memberships[0].id);
  const { data: membershipAfterStudentWrite } = await admin
    .from("memberships")
    .select("status")
    .eq("id", memberships[0].id)
    .single();
  check("RLS impide que el alumno modifique su membresía", membershipAfterStudentWrite?.status === "active");
  const webhookEventsRead = await studentClient.from("webhook_events").select("id");
  check("RLS impide leer webhook_events al alumno", Boolean(webhookEventsRead.error));

  const checkoutResult = await callAction(studentCookie, checkoutActions.get("startCheckoutAction"), [plan.id], "/mi");
  check("Sin credenciales MP no se simula checkout", checkoutResult.includes('"ok":false') && checkoutResult.includes("no está configurado"), checkoutResult.slice(0, 220));
  const webhookRes = await fetch(`${appUrl}/api/webhooks/mercadopago`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ type: "payment", data: { id: "123" } }),
  });
  check("Webhook sin configurar responde 503 (sin pagos simulados)", webhookRes.status === 503, `status=${webhookRes.status}`);

  const { error: expiredError } = await admin.from("memberships").insert({
    gym_id: gymId,
    student_id: studentId,
    plan_id: plan.id,
    start_date: "2025-01-01",
    end_date: "2025-01-31",
    status: "active",
  });
  if (expiredError) throw expiredError;
  const refreshResult = await callAction(adminCookie, billingActions.get("refreshMembershipStatusesAction"), []);
  check("refreshMembershipStatusesAction vence membresías antiguas", refreshResult.includes('"ok":true'));
  const { data: expiredRows } = await admin.from("memberships").select("status").eq("student_id", studentId).eq("end_date", "2025-01-31");
  check("La membresía vencida pasa a expired", expiredRows?.[0]?.status === "expired");
} finally {
  if (gymId && studentId) {
    await admin.from("payments").delete().eq("student_id", studentId);
    await admin.from("memberships").delete().eq("student_id", studentId);
  }
  if (gymId) await admin.from("membership_plans").delete().eq("name", planName);
  if (studentId) await admin.from("students").delete().eq("id", studentId);
  for (const userId of [studentUserId, adminUserId]) {
    if (userId && gymId) {
      await admin.from("notifications").delete().eq("user_id", userId);
      await admin.from("audit_logs").delete().eq("actor_user_id", userId);
      await admin.from("user_active_gym").delete().eq("user_id", userId);
      await admin.from("gym_members").delete().eq("user_id", userId);
      await admin.from("profiles").delete().eq("id", userId);
      await admin.auth.admin.deleteUser(userId);
    }
  }
  const [gyms, users, plans, memberships, payments] = await Promise.all([
    admin.from("gyms").select("id", { count: "exact", head: true }),
    admin.from("students").select("id", { count: "exact", head: true }),
    admin.from("membership_plans").select("id", { count: "exact", head: true }),
    admin.from("memberships").select("id", { count: "exact", head: true }),
    admin.from("payments").select("id", { count: "exact", head: true }),
  ]);
  check(
    "Limpieza: solo queda el gimnasio original y sin datos de prueba",
    gyms.count === 1 && users.count === 0 && plans.count === 0 && memberships.count === 0 && payments.count === 0,
    `gyms=${gyms.count} alumnos=${users.count} planes=${plans.count} membresías=${memberships.count} pagos=${payments.count}`,
  );
  console.log(`\nResultado: ${passed}/${total} verificaciones OK`);
  if (passed !== total) process.exitCode = 1;
}
