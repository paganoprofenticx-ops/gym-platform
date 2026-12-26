// E2E real con Chromium (playwright-core) para Etapa 7:
// navegación, ESI/seguridad de cabeceras, gestión de turnos por admin y
// reserva/cancelación por alumno desde la UI.
// Requiere `npm run dev` (o producción) en http://localhost:3000 y
// SMOKE_SUPER_EMAIL / SMOKE_SUPER_PASSWORD para el flujo de administración.
// Uso: node scripts/e2e-stage7.mjs
import { readFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "playwright-core";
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
const admin = createClient(url, env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });

const browserPath =
  process.env.CHROMIUM_PATH ??
  "C:\\Users\\matia\\AppData\\Local\\ms-playwright\\chromium-1234\\chrome-win64\\chrome.exe";

let passed = 0;
let total = 0;
const consoleErrors = [];
function check(name, condition, detail = "") {
  total += 1;
  if (condition) {
    passed += 1;
    console.log(`PASS  ${name}${detail ? ` — ${detail}` : ""}`);
  } else {
    console.error(`FAIL  ${name}${detail ? ` — ${detail}` : ""}`);
  }
}

function todayArgentina() {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Argentina/Buenos_Aires",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());
  const get = (type) => parts.find((p) => p.type === type)?.value;
  return `${get("year")}-${get("month")}-${get("day")}`;
}

function dateForWeekday(weekday) {
  const base = todayArgentina();
  const [y, m, d] = base.split("-").map(Number);
  for (let offset = 0; offset < 7; offset++) {
    const dt = new Date(Date.UTC(y, m - 1, d + offset));
    if (dt.getUTCDay() === weekday) return dt.toISOString().slice(0, 10);
  }
  throw new Error("No se encontró fecha para el día solicitado");
}

const suffix = Math.random().toString(16).slice(2, 8);
const studentEmail = `e2e-alumno-${suffix}@kinetic.test`;
const studentPassword = "E2eSeguro123";
const adminSlotTitle = `E2E Admin ${suffix}`;
const studentSlotTitle = `E2E Alumno ${suffix}`;

let browser;
let gymId;
let userId;
let studentId;
let planId;
let membershipId;
let slotIds = [];
let baselineSlots = 0;

try {
  if (!existsSync(browserPath)) throw new Error(`No se encontró Chromium en ${browserPath}`);
  const { count: initialSlots } = await admin
    .from("training_slots")
    .select("id", { count: "exact", head: true });
  baselineSlots = initialSlots ?? 0;
  const { data: gym } = await admin.from("gyms").select("id").limit(1).maybeSingle();
  if (!gym) throw new Error("No hay gimnasio en la BD");
  gymId = gym.id;

  browser = await chromium.launch({ executablePath: browserPath, headless: true });
  const context = await browser.newContext({
    viewport: { width: 1280, height: 900 },
    locale: "es-AR",
    timezoneId: "America/Argentina/Buenos_Aires",
  });
  const page = await context.newPage();
  page.on("console", (msg) => {
    if (msg.type() === "error") consoleErrors.push(`console: ${msg.text()}`);
  });
  page.on("pageerror", (err) => consoleErrors.push(`pageerror: ${err.message}`));

  // 1. Landing pública y cabeceras de seguridad
  const landing = await page.goto(`${appUrl}/`, { waitUntil: "networkidle" });
  check("Landing pública carga en Chromium", landing?.status() === 200, `status=${landing?.status()}`);
  const headers = landing?.headers() ?? {};
  check(
    "Cabeceras de seguridad activas",
    headers["x-content-type-options"] === "nosniff" &&
      headers["x-frame-options"] === "DENY" &&
      headers["referrer-policy"] === "strict-origin-when-cross-origin" &&
      headers["permissions-policy"]?.includes("camera=(self)"),
    `x-frame=${headers["x-frame-options"]} nosniff=${headers["x-content-type-options"]}`,
  );
  check("PWA manifest enlazado en el HTML", (await page.locator('link[rel="manifest"]').count()) === 1);

  // 2. Login de super admin y gestión visual de turnos
  const superEmail = process.env.SMOKE_SUPER_EMAIL;
  const superPassword = process.env.SMOKE_SUPER_PASSWORD;
  if (superEmail && superPassword) {
    const loginResponse = await page.goto(`${appUrl}/login`, { waitUntil: "networkidle" });
    check("Login marcado con caché privada no almacenable",
      loginResponse?.headers()["cache-control"]?.includes("no-store"),
      `cache-control=${loginResponse?.headers()["cache-control"]}`);

    check("Login ofrece acceso por magic link sin registro público",
      (await page.getByRole("button", { name: "Enviarme un enlace de acceso (sin contraseña)" }).count()) === 1);
    await page.getByRole("button", { name: "Enviarme un enlace de acceso (sin contraseña)" }).click();
    check("Formulario de magic link solicita solo correo",
      (await page.locator("#magic_email").count()) === 1);
    await page.getByRole("button", { name: "Volver" }).click();

    const badLink = await page.goto(
      `${appUrl}/api/auth/callback?token_hash=invalid&type=invite&next=/reset-password`,
      { waitUntil: "networkidle" },
    );
    check("Callback token_hash inválido redirige a /login con aviso",
      new URL(badLink.url()).pathname === "/login" &&
        (await page.getByText(/enlace de acceso es inválido/i).count()) === 1,
      badLink.url());

    await page.locator("#email").fill(superEmail);
    await page.locator("#password").fill(superPassword);
    await page.getByRole("button", { name: /Ingresar/i }).click();
    await page.waitForURL((u) => !u.pathname.startsWith("/login"), { timeout: 30_000 });

    const turnosResponse = await page.goto(`${appUrl}/turnos`, { waitUntil: "networkidle" });
    check("Vista /turnos marcada privada y sin almacenar en caché compartida",
      turnosResponse?.status() === 200 &&
      turnosResponse?.headers()["x-kinetic-private"] === "1" &&
      turnosResponse?.headers()["cache-control"]?.includes("no-store"),
      `private=${turnosResponse?.headers()["x-kinetic-private"]} cache=${turnosResponse?.headers()["cache-control"]}`);
    await page.getByRole("heading", { name: "Agenda y horarios" }).waitFor({ timeout: 20_000 });
    check("Navegación lateral incluye Turnos",
      (await page.getByRole("navigation", { name: "Navegación principal" }).getByRole("link", { name: "Turnos" }).count()) >= 1);

    await page.getByRole("button", { name: "Nuevo turno" }).click();
    await page.getByLabel("Nombre del turno").fill(adminSlotTitle);
    await page.getByLabel("Hora de inicio").fill("18:30");
    await page.getByRole("button", { name: "Crear turno" }).click();
    try {
      await page.getByText(adminSlotTitle).first().waitFor({ timeout: 20_000 });
      check("Se crea un turno desde el diálogo de la UI", true, adminSlotTitle);
    } catch {
      const alerts = await page.locator('[role="alert"]').allTextContents();
      check("Se crea un turno desde el diálogo de la UI", false,
        `${alerts.join(" | ")} · ${consoleErrors.slice(0, 3).join(" | ")}`);
    }

    const { data: createdSlot } = await admin
      .from("training_slots")
      .select("id")
      .eq("gym_id", gymId)
      .eq("title", adminSlotTitle)
      .maybeSingle();
    check("El turno creado por UI quedó persistido", Boolean(createdSlot));
    if (createdSlot) slotIds.push(createdSlot.id);

    await page.getByRole("button", { name: /Agenda del día/ }).click();
    check("La pestaña Agenda del día renderiza controles de fecha",
      (await page.getByLabel("Otra fecha").count()) === 1);
  } else {
    check("Credenciales de super_admin para E2E (opcional)", true, "omitido: SMOKE_SUPER_* no definidas");
  }

  // 3. Alumno efímero: reserva y cancelación desde /mi
  const created = await admin.auth.admin.createUser({
    email: studentEmail,
    password: studentPassword,
    email_confirm: true,
    user_metadata: { full_name: "Alumno E2E", gym_id: gymId, role: "student" },
  });
  if (created.error) throw created.error;
  userId = created.data.user.id;

  const { data: student, error: studentError } = await admin
    .from("students")
    .insert({
      gym_id: gymId,
      user_id: userId,
      first_name: "Alumno",
      last_name: "E2E",
      dni: `E2E${suffix}`,
      status: "active",
    })
    .select("id")
    .single();
  if (studentError) throw studentError;
  studentId = student.id;

  const today = todayArgentina();
  const monthLater = new Date(Date.UTC(Number(today.slice(0, 4)), Number(today.slice(5, 7)), Number(today.slice(8, 10))))
    .toISOString()
    .slice(0, 10);
  const { data: plan, error: planError } = await admin
    .from("membership_plans")
    .insert({
      gym_id: gymId,
      name: `Plan E2E ${suffix}`,
      price: 15000,
      currency: "ARS",
      duration_days: 30,
      is_active: true,
    })
    .select("id")
    .single();
  if (planError) throw planError;
  planId = plan.id;

  const { data: membership, error: membershipError } = await admin
    .from("memberships")
    .insert({
      gym_id: gymId,
      student_id: studentId,
      plan_id: planId,
      start_date: today,
      end_date: monthLater,
      status: "active",
    })
    .select("id")
    .single();
  if (membershipError) throw membershipError;
  membershipId = membership.id;

  const dayDate = todayArgentina();
  const [y, m, d] = dayDate.split("-").map(Number);
  const weekday = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  const bookingDate = dateForWeekday(weekday);
  const { data: slot, error: slotError } = await admin
    .from("training_slots")
    .insert({
      gym_id: gymId,
      title: studentSlotTitle,
      modality: "personalized",
      weekday,
      start_time: "16:00:00",
      duration_minutes: 60,
      capacity: 3,
      is_active: true,
    })
    .select("id")
    .single();
  if (slotError) throw slotError;
  slotIds.push(slot.id);

  const studentContext = await browser.newContext({
    viewport: { width: 390, height: 844 },
    locale: "es-AR",
    timezoneId: "America/Argentina/Buenos_Aires",
    isMobile: true,
    hasTouch: true,
  });
  const studentPage = await studentContext.newPage();
  studentPage.on("console", (msg) => {
    if (msg.type() === "error") consoleErrors.push(`student console: ${msg.text()}`);
  });
  studentPage.on("pageerror", (err) => consoleErrors.push(`student pageerror: ${err.message}`));

  await studentPage.goto(`${appUrl}/login`, { waitUntil: "networkidle" });
  await studentPage.locator("#email").fill(studentEmail);
  await studentPage.locator("#password").fill(studentPassword);
  await studentPage.getByRole("button", { name: /Ingresar/i }).click();
  await studentPage.waitForURL((u) => u.pathname === "/mi", { timeout: 30_000 });
  check("Alumno accede a /mi tras iniciar sesión en el navegador", true);

  const navLayout = await studentPage.evaluate(async () => {
    const nav = document.querySelector('nav[aria-label="Navegación del alumno"]');
    const buttons = [...nav.querySelectorAll("button")];
    const tops = buttons.map((b) => Math.round(b.getBoundingClientRect().top));
    const before = Math.round(nav.getBoundingClientRect().top);
    window.scrollTo(0, 200);
    await new Promise((resolve) => setTimeout(resolve, 150));
    const after = Math.round(nav.getBoundingClientRect().top);
    window.scrollTo(0, 0);
    return { count: buttons.length, sameRow: new Set(tops).size === 1, fixed: before === after };
  });
  check("Barra inferior de /mi: 6 botones en una fila y fija al hacer scroll",
    navLayout.count === 6 && navLayout.sameRow && navLayout.fixed,
    JSON.stringify(navLayout));

  await studentPage.getByRole("button", { name: "Turnos" }).click();
  await studentPage.getByText("Reservá tu lugar").waitFor({ timeout: 15_000 });
  await studentPage.getByRole("tab").first().click();
  await studentPage.getByText(studentSlotTitle).waitFor({ timeout: 15_000 });
  check("Alumno ve el turno y su horario en la agenda", true, `${bookingDate} ${studentSlotTitle}`);

  await studentPage.getByRole("button", { name: "Reservar" }).first().click();
  await studentPage.getByText("Reservado", { exact: true }).first().waitFor({ timeout: 20_000 });
  const { data: booking } = await admin
    .from("training_bookings")
    .select("id, status, booking_date")
    .eq("student_id", studentId)
    .eq("slot_id", slot.id)
    .maybeSingle();
  check("La reserva desde la UI queda persistida como booked",
    booking?.status === "booked" && booking.booking_date === bookingDate,
    JSON.stringify(booking));

  await studentPage.getByRole("button", { name: "Cancelar" }).first().click();
  await studentPage.waitForFunction(() => !document.body.innerText.includes("Reservado"), { timeout: 20_000 });
  const { data: cancelled } = await admin
    .from("training_bookings")
    .select("status")
    .eq("id", booking?.id ?? "00000000-0000-0000-0000-000000000000")
    .maybeSingle();
  check("La cancelación desde la UI queda persistida como cancelled",
    cancelled?.status === "cancelled",
    cancelled?.status ?? "sin fila");

  await studentContext.close();
  await context.close();

  const nonBenignErrors = consoleErrors.filter(
    (msg) => !/favicon|net::ERR_ABORTED|Download the React DevTools/i.test(msg),
  );
  check("Sin errores de consola ni excepciones no capturadas en Chromium",
    nonBenignErrors.length === 0,
    nonBenignErrors.slice(0, 3).join(" | "));
} finally {
  if (browser) await browser.close();
  if (slotIds.length) await admin.from("training_slots").delete().in("id", slotIds);
  if (membershipId) await admin.from("memberships").delete().eq("id", membershipId);
  if (planId) await admin.from("membership_plans").delete().eq("id", planId);
  if (studentId) await admin.from("students").delete().eq("id", studentId);
  if (userId) {
    await admin.from("notifications").delete().eq("user_id", userId);
    await admin.from("audit_logs").delete().eq("actor_user_id", userId);
    await admin.from("user_active_gym").delete().eq("user_id", userId);
    await admin.from("gym_members").delete().eq("user_id", userId);
    await admin.from("profiles").delete().eq("id", userId);
    await admin.auth.admin.deleteUser(userId);
  }
  const [gyms, slots, bookings, students] = await Promise.all([
    admin.from("gyms").select("id", { count: "exact", head: true }),
    admin.from("training_slots").select("id", { count: "exact", head: true }),
    admin.from("training_bookings").select("id", { count: "exact", head: true }),
    admin.from("students").select("id", { count: "exact", head: true }),
  ]);
  check("Limpieza after E2E: BD sin datos de prueba",
    gyms.count === 1 &&
      slots.count === baselineSlots &&
      bookings.count === 0 &&
      students.count === 0,
    `gyms=${gyms.count} slots=${slots.count} (base=${baselineSlots}) bookings=${bookings.count} alumnos=${students.count}`);
  console.log(`\nResultado: ${passed}/${total} verificaciones OK`);
  if (passed !== total) process.exitCode = 1;
}
