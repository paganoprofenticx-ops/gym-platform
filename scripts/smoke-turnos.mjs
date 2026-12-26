// Verificación end-to-end del sistema de turnos: migración 0019, RLS, cupos
// atómicos, reservas/cancelaciones y Server Actions.
// Requiere el servidor Next en http://localhost:3000.
// Uso: node scripts/smoke-turnos.mjs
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

async function callAction(cookie, actionId, args, page = "/turnos") {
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
const adminEmail = `admin-turnos-${suffix}@kinetic.test`;
const studentEmail = `alumno-turnos-${suffix}@kinetic.test`;
const student2Email = `alumno2-turnos-${suffix}@kinetic.test`;
const otherEmail = `otro-turnos-${suffix}@kinetic.test`;
const password = "TurnosSeguro123";

let gymId;
let otherGymId;
let adminUserId;
let studentUserId;
let student2UserId;
let otherUserId;
let studentId;
let student2Id;
let planId;
let membershipIds = [];
let slotIds = [];
let bookingIds = [];
let baselineSlots = 0;

try {
  const { count: initialSlots } = await admin
    .from("training_slots")
    .select("id", { count: "exact", head: true });
  baselineSlots = initialSlots ?? 0;
  const { data: gym, error: gymError } = await admin.from("gyms").select("id").limit(1).maybeSingle();
  if (gymError) throw gymError;
  if (!gym) throw new Error("No hay gimnasios en la BD para el smoke");
  gymId = gym.id;

  const { data: otherGym, error: otherGymError } = await admin
    .from("gyms")
    .insert({
      slug: `turnos-otro-${suffix}`,
      name: `Otro Gimnasio ${suffix}`,
      timezone: "America/Argentina/Buenos_Aires",
      currency: "ARS",
    })
    .select("id")
    .single();
  if (otherGymError) throw otherGymError;
  otherGymId = otherGym.id;

  async function createUser(email, fullName, role, targetGymId) {
    const created = await admin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: { full_name: fullName, gym_id: targetGymId, role },
    });
    if (created.error) throw created.error;
    return created.data.user.id;
  }

  adminUserId = await createUser(adminEmail, "Admin Turnos", "admin", gymId);
  studentUserId = await createUser(studentEmail, "Alumno Turnos", "student", gymId);
  student2UserId = await createUser(student2Email, "Alumno Dos", "student", gymId);
  otherUserId = await createUser(otherEmail, "Admin Otro", "admin", otherGymId);

  const { data: students, error: studentsError } = await admin
    .from("students")
    .insert([
      { gym_id: gymId, user_id: studentUserId, first_name: "Alumno", last_name: "Turnos", dni: `T1${suffix}`, status: "active" },
      { gym_id: gymId, user_id: student2UserId, first_name: "Alumno", last_name: "Dos", dni: `T2${suffix}`, status: "active" },
    ])
    .select("id, user_id");
  if (studentsError) throw studentsError;
  studentId = students.find((s) => s.user_id === studentUserId).id;
  student2Id = students.find((s) => s.user_id === student2UserId).id;

  const { data: plan, error: planError } = await admin
    .from("membership_plans")
    .insert({
      gym_id: gymId,
      name: `Plan Turnos ${suffix}`,
      price: 10000,
      currency: "ARS",
      duration_days: 30,
      is_active: true,
    })
    .select("id")
    .single();
  if (planError) throw planError;
  planId = plan.id;

  const today = todayArgentina();
  const monthLater = new Date(Date.UTC(Number(today.slice(0, 4)), Number(today.slice(5, 7)) - 1 + 1, Number(today.slice(8, 10))))
    .toISOString()
    .slice(0, 10);
  const { data: memberships, error: membershipError } = await admin
    .from("memberships")
    .insert([
      { gym_id: gymId, student_id: studentId, plan_id: planId, start_date: today, end_date: monthLater, status: "active" },
      { gym_id: gymId, student_id: student2Id, plan_id: planId, start_date: today, end_date: monthLater, status: "active" },
    ])
    .select("id");
  if (membershipError) throw membershipError;
  membershipIds = memberships.map((m) => m.id);

  async function signinClient(email) {
    const client = createClient(url, anon, { auth: { persistSession: false } });
    const { data, error } = await client.auth.signInWithPassword({ email, password });
    if (error) throw error;
    return { client, cookie: makeCookie(data.session.access_token, data.session.refresh_token) };
  }

  const adminSession = await signinClient(adminEmail);
  const studentSession = await signinClient(studentEmail);
  const student2Session = await signinClient(student2Email);
  const otherSession = await signinClient(otherEmail);

  const pageRes = await fetch(`${appUrl}/turnos`, { headers: { cookie: adminSession.cookie } });
  check("GET /turnos responde 200 para admin", pageRes.status === 200, `status=${pageRes.status}`);

  const actionNames = [
    "saveTrainingSlotAction",
    "setTrainingSlotActiveAction",
    "bookTrainingSlotAction",
    "cancelTrainingBookingAction",
    "setTrainingBookingAttendanceAction",
  ];
  const actions = await findActionIds(adminSession.cookie, "/turnos", actionNames);
  check("Se resuelven los Server Actions de turnos", actions.size === actionNames.length,
    [...actions.keys()].join(", "));
  for (const name of actionNames) {
    if (!actions.has(name)) throw new Error(`Falta ${name}`);
  }

  const targetWeekday = Number(todayArgentina().slice(8, 10)) % 7;
  const bookingDate = dateForWeekday(targetWeekday);
  const wrongDate = dateForWeekday((targetWeekday + 1) % 7);

  const createSlot = async (cookie, overrides = {}) =>
    callAction(cookie, actions.get("saveTrainingSlotAction"), [
      {
        title: `Personalizado ${suffix}`,
        modality: "personalized",
        weekday: targetWeekday,
        start_time: "17:00",
        duration_minutes: 60,
        capacity: 1,
        trainer_id: null,
        plan_id: null,
        location: "Sala A",
        notes: "Traer mat",
        is_active: true,
        ...overrides,
      },
    ]);

  const studentCreateSlot = await createSlot(studentSession.cookie, { title: `Prohibido ${suffix}` });
  check("Un alumno no puede crear turnos (FORBIDDEN)",
    studentCreateSlot.includes('"ok":false') && studentCreateSlot.includes("permiso"),
    studentCreateSlot.slice(0, 180));

  const createPersonal = await createSlot(adminSession.cookie);
  check("Admin crea turno personalizado con cupo 1", createPersonal.includes('"ok":true'),
    createPersonal.slice(0, 180));
  const slotIdMatch = createPersonal.match(/"id":"([0-9a-f-]{36})"/);
  if (!slotIdMatch) throw new Error("No se devolvió el id del turno");
  const personalSlotId = slotIdMatch[1];
  slotIds.push(personalSlotId);

  const createGroup = await createSlot(adminSession.cookie, {
    title: `Grupo reducido ${suffix}`,
    modality: "group",
    start_time: "19:00",
    capacity: 2,
    plan_id: planId,
  });
  const groupMatch = createGroup.match(/"id":"([0-9a-f-]{36})"/);
  check("Admin crea turno grupal con plan requerido", createGroup.includes('"ok":true') && Boolean(groupMatch),
    createGroup.slice(0, 180));
  if (groupMatch) slotIds.push(groupMatch[1]);

  const badDate = await callAction(studentSession.cookie, actions.get("bookTrainingSlotAction"), [
    { slotId: personalSlotId, bookingDate: wrongDate },
  ]);
  check("Se rechaza reservar en un día que no coincide con el horario",
    badDate.includes('"ok":false') && badDate.includes("no coincide"),
    badDate.slice(0, 180));

  const book1 = await callAction(studentSession.cookie, actions.get("bookTrainingSlotAction"), [
    { slotId: personalSlotId, bookingDate },
  ]);
  check("Alumno con membresía activa reserva su turno", book1.includes('"ok":true'),
    book1.slice(0, 180));
  const booking1Match = book1.match(/"id":"([0-9a-f-]{36})"/);
  if (booking1Match) bookingIds.push(booking1Match[1]);

  const duplicate = await callAction(studentSession.cookie, actions.get("bookTrainingSlotAction"), [
    { slotId: personalSlotId, bookingDate },
  ]);
  check("Se impide reserva duplicada del mismo alumno",
    duplicate.includes('"ok":false') && duplicate.includes("Ya tenés un turno reservado"),
    duplicate.slice(0, 180));

  const full = await callAction(student2Session.cookie, actions.get("bookTrainingSlotAction"), [
    { slotId: personalSlotId, bookingDate },
  ]);
  check("Se impide superar el cupo máximo del turno",
    full.includes('"ok":false') && full.includes("cupo máximo"),
    full.slice(0, 180));

  const directInsert = await studentSession.client
    .from("training_bookings")
    .insert({
      gym_id: gymId,
      slot_id: personalSlotId,
      student_id: student2Id,
      booking_date: bookingDate,
    });
  check("RLS impide INSERT directo de reservas desde el cliente", Boolean(directInsert.error),
    directInsert.error?.message ?? "");

  const { data: availability } = await studentSession.client.rpc("training_slots_availability", {
    p_from_date: bookingDate,
    p_to_date: bookingDate,
  });
  check("Disponibilidad agregada visible sin exponer datos de otros alumnos",
    (availability ?? []).some((row) => row.slot_id === personalSlotId && Number(row.reserved) === 1),
    JSON.stringify(availability));

  const { data: studentVisibleBookings } = await studentSession.client
    .from("training_bookings")
    .select("id, student_id")
    .eq("slot_id", personalSlotId);
  check("RLS limita al alumno a ver solo sus propias reservas",
    studentVisibleBookings?.length === 1 && studentVisibleBookings[0].student_id === studentId,
    JSON.stringify(studentVisibleBookings));

  const crossTenant = await otherSession.client.rpc("book_training_slot", {
    p_slot_id: personalSlotId,
    p_booking_date: bookingDate,
  });
  check("Un admin de otra sede no puede reservar turnos de esta sede", Boolean(crossTenant.error),
    crossTenant.error?.message ?? "");

  const cancelOther = await callAction(student2Session.cookie, actions.get("cancelTrainingBookingAction"), [
    { bookingId: booking1Match?.[1] },
  ]);
  check("Un alumno no puede cancelar la reserva de otro",
    cancelOther.includes('"ok":false') && cancelOther.includes('"code":"FORBIDDEN"'),
    cancelOther.slice(0, 180));

  const attended = await callAction(adminSession.cookie, actions.get("setTrainingBookingAttendanceAction"), [
    booking1Match?.[1],
    true,
  ]);
  check("Staff marca asistencia a la reserva", attended.includes('"ok":true'),
    attended.slice(0, 180));

  const { data: attendedRow } = await admin
    .from("training_bookings")
    .select("status")
    .eq("id", booking1Match?.[1] ?? "00000000-0000-0000-0000-000000000000")
    .maybeSingle();
  check("La asistencia queda persistida en la base", attendedRow?.status === "attended",
    attendedRow?.status ?? "sin fila");

  const pause = await callAction(adminSession.cookie, actions.get("setTrainingSlotActiveAction"), [
    personalSlotId,
    false,
  ]);
  check("Staff pausa un turno", pause.includes('"ok":true'), pause.slice(0, 180));

  const pausedBook = await callAction(student2Session.cookie, actions.get("bookTrainingSlotAction"), [
    { slotId: personalSlotId, bookingDate },
  ]);
  check("Un turno pausado no admite nuevas reservas",
    pausedBook.includes('"ok":false') && pausedBook.includes("no está disponible"),
    pausedBook.slice(0, 180));
} finally {
  if (slotIds.length) await admin.from("training_slots").delete().in("id", slotIds);
  if (membershipIds.length) await admin.from("memberships").delete().in("id", membershipIds);
  if (planId) await admin.from("membership_plans").delete().eq("id", planId);
  for (const userId of [studentUserId, student2UserId, otherUserId, adminUserId]) {
    if (!userId) continue;
    await admin.from("students").delete().eq("user_id", userId);
    await admin.from("training_bookings").delete().eq("student_id", userId);
    await admin.from("notifications").delete().eq("user_id", userId);
    await admin.from("audit_logs").delete().eq("actor_user_id", userId);
    await admin.from("user_active_gym").delete().eq("user_id", userId);
    await admin.from("gym_members").delete().eq("user_id", userId);
    await admin.from("profiles").delete().eq("id", userId);
    await admin.auth.admin.deleteUser(userId);
  }
  if (otherGymId) await admin.from("gyms").delete().eq("id", otherGymId);

  const [gyms, slots, bookings, students] = await Promise.all([
    admin.from("gyms").select("id", { count: "exact", head: true }),
    admin.from("training_slots").select("id", { count: "exact", head: true }),
    admin.from("training_bookings").select("id", { count: "exact", head: true }),
    admin.from("students").select("id", { count: "exact", head: true }),
  ]);
  check(
    "Limpieza: BD sin datos de prueba de turnos",
    gyms.count === 1 &&
      slots.count === baselineSlots &&
      bookings.count === 0 &&
      students.count === 0,
    `gyms=${gyms.count} slots=${slots.count} (base=${baselineSlots}) bookings=${bookings.count} alumnos=${students.count}`,
  );
  console.log(`\nResultado: ${passed}/${total} verificaciones OK`);
  if (passed !== total) process.exitCode = 1;
}
