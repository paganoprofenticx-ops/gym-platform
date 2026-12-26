// Verificación end-to-end del perfil self-service, saludo con nombre real,
// textos sin mojibake y retiro del buscador del navbar.
// Requiere `npm run dev` en http://localhost:3000.
// Uso: node scripts/smoke-profile.mjs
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

const suffix = Math.random().toString(16).slice(2, 8);
const password = `PerfilSeguro${suffix}123`;
const adminEmail = `perfil-admin-${suffix}@kinetic.test`;
const trainerEmail = `perfil-trainer-${suffix}@kinetic.test`;
const studentEmail = `perfil-alumno-${suffix}@kinetic.test`;
const student2Email = `perfil-alumno2-${suffix}@kinetic.test`;

const createdUsers = [];
let gymId;
let baseline;
const cleanHtml = (html) => html.replace(/<!--.*?-->/g, "");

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

async function findActionId(cookie, page, name) {
  const html = await fetch(`${appUrl}${page}`, { headers: { cookie } }).then((r) => r.text());
  const srcs = [...html.matchAll(/src="([^"]+\.js[^"]*)"/g)].map((m) => m[1]);
  for (const src of srcs) {
    const js = await fetch(new URL(src, appUrl), { headers: { cookie } }).then((r) => r.text());
    const match = js.match(new RegExp(`"([0-9a-f]{42})":\\{"name":"${name}"\\}`));
    if (match) return match[1];
  }
  return null;
}

async function callAction(cookie, actionId, args, page = "/perfil") {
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

async function bundleText(cookie, page) {
  const html = await fetch(`${appUrl}${page}`, { headers: { cookie } }).then((r) => r.text());
  const srcs = [...html.matchAll(/src="([^"]+\.js[^"]*)"/g)].map((m) => m[1]);
  const chunks = [];
  for (const src of srcs) {
    chunks.push(await fetch(new URL(src, appUrl), { headers: { cookie } }).then((r) => r.text()));
  }
  return { html, js: chunks.join("\n") };
}

try {
  const { data: gym } = await admin.from("gyms").select("id").limit(1).maybeSingle();
  if (!gym) throw new Error("No hay gimnasios en la BD para el smoke");
  gymId = gym.id;
  const [g, st, tr, pr, sl, bk] = await Promise.all([
    admin.from("gyms").select("id", { count: "exact", head: true }),
    admin.from("students").select("id", { count: "exact", head: true }),
    admin.from("trainers").select("id", { count: "exact", head: true }),
    admin.from("profiles").select("id", { count: "exact", head: true }),
    admin.from("training_slots").select("id", { count: "exact", head: true }),
    admin.from("training_bookings").select("id", { count: "exact", head: true }),
  ]);
  baseline = {
    gyms: g.count,
    students: st.count,
    trainers: tr.count,
    profiles: pr.count,
    slots: sl.count,
    bookings: bk.count,
  };

  async function createUser(email, fullName, role) {
    const created = await admin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: { full_name: fullName, gym_id: gymId, role },
    });
    if (created.error) throw created.error;
    createdUsers.push(created.data.user.id);
    await admin
      .from("profiles")
      .upsert({ id: created.data.user.id, full_name: fullName, email, gym_id: gymId }, { onConflict: "id" });
    await admin.from("user_active_gym").upsert({ user_id: created.data.user.id, gym_id: gymId });
    if (role !== "super_admin") {
      await admin.from("gym_members").insert({ gym_id: gymId, user_id: created.data.user.id, role });
    }
    return created.data.user.id;
  }

  const adminUserId = await createUser(adminEmail, "Marta Admin", "admin");
  const trainerUserId = await createUser(trainerEmail, "Diego Entrenador", "trainer");
  const studentUserId = await createUser(studentEmail, "Sofía Alumna", "student");
  const student2UserId = await createUser(student2Email, "Otro Alumno", "student");

  const { error: trainerErr } = await admin.from("trainers").insert({
    gym_id: gymId,
    user_id: trainerUserId,
    first_name: "Diego",
    last_name: "Entrenador",
    phone: "1100000000",
    status: "active",
  });
  if (trainerErr) throw trainerErr;

  const { data: students, error: studentErr } = await admin
    .from("students")
    .insert([
      {
        gym_id: gymId,
        user_id: studentUserId,
        first_name: "Sofía",
        last_name: "Alumna",
        dni: `P1${suffix}`,
        phone: "1111111111",
        address: "Calle Falsa 123",
        status: "active",
      },
      {
        gym_id: gymId,
        user_id: student2UserId,
        first_name: "Otro",
        last_name: "Alumno",
        dni: `P2${suffix}`,
        status: "active",
      },
    ])
    .select("id, user_id");
  if (studentErr) throw studentErr;

  async function signin(email) {
    const client = createClient(url, anon, { auth: { persistSession: false } });
    const { data, error } = await client.auth.signInWithPassword({ email, password });
    if (error) throw error;
    return { client, cookie: makeCookie(data.session.access_token, data.session.refresh_token) };
  }

  const adminSession = await signin(adminEmail);
  const trainerSession = await signin(trainerEmail);
  const studentSession = await signin(studentEmail);

  const panelHtml = cleanHtml(
    await fetch(`${appUrl}/panel`, { headers: { cookie: adminSession.cookie } }).then((r) => r.text()),
  );
  check("Panel saluda por nombre (admin)", panelHtml.includes("Hola, Marta."), panelHtml.match(/Hola,[^<]{0,40}/)?.[0]);
  check("Panel ya no ofrece ⌘K", !panelHtml.includes("⌘K"));

  const dashboardJs = await bundleText(adminSession.cookie, "/alumnos");
  check("Formularios sin mojibake (Teléfono / Correo electrónico / Dirección)",
    dashboardJs.js.includes("Teléfono") &&
      dashboardJs.js.includes("Correo electrónico") &&
      dashboardJs.js.includes("Dirección") &&
      !dashboardJs.js.includes("TelÃ©fono") &&
      !dashboardJs.js.includes("Correo electrÃ³nico"),
  );
  check("Sin paleta de comandos en el layout",
    !dashboardJs.js.includes("⌘K") && !dashboardJs.html.includes("⌘K"),
  );

  const perfilHtml = cleanHtml(
    await fetch(`${appUrl}/perfil`, { headers: { cookie: adminSession.cookie } }).then((r) => r.text()),
  );
  check("/perfil muestra saludo y datos personales",
    perfilHtml.includes("Hola, Marta") && perfilHtml.includes("Mis datos personales") &&
      perfilHtml.includes("Teléfono") && perfilHtml.includes("Correo de acceso"),
    perfilHtml.match(/Hola,[^<]{0,40}/)?.[0],
  );

  const actionId = await findActionId(adminSession.cookie, "/perfil", "updateMyProfileAction");
  check("Se resuelve updateMyProfileAction", Boolean(actionId), actionId ?? "");
  if (!actionId) throw new Error("Falta updateMyProfileAction");

  const adminUpdate = await callAction(
    adminSession.cookie,
    actionId,
    [{ first_name: "Mariana", last_name: "Admin", phone: "+54 9 11 2222-3333", address: "" }],
  );
  check("Admin actualiza su perfil", adminUpdate.includes('"ok":true'), adminUpdate.slice(0, 160));

  const { data: adminProfile } = await admin
    .from("profiles")
    .select("full_name, phone")
    .eq("id", adminUserId)
    .maybeSingle();
  check("profiles del admin actualizado",
    adminProfile?.full_name === "Mariana Admin" && adminProfile?.phone === "+54 9 11 2222-3333",
    JSON.stringify(adminProfile),
  );

  const panelAfter = cleanHtml(
    await fetch(`${appUrl}/panel`, { headers: { cookie: adminSession.cookie } }).then((r) => r.text()),
  );
  check("Saludo del panel refleja el nuevo nombre", panelAfter.includes("Hola, Mariana."));

  const trainerUpdate = await callAction(
    trainerSession.cookie,
    actionId,
    [{ first_name: "Matías", last_name: "Entrenador", phone: "1199998888", address: "" }],
    "/perfil",
  );
  check("Entrenador actualiza su perfil", trainerUpdate.includes('"ok":true'), trainerUpdate.slice(0, 160));

  const { data: trainerRow } = await admin
    .from("trainers")
    .select("first_name, last_name, phone")
    .eq("user_id", trainerUserId)
    .maybeSingle();
  check("ficha del entrenador actualizada (RLS 0020)",
    trainerRow?.first_name === "Matías" && trainerRow?.phone === "1199998888",
    JSON.stringify(trainerRow),
  );

  const trainerPanel = cleanHtml(
    await fetch(`${appUrl}/panel`, { headers: { cookie: trainerSession.cookie } }).then((r) => r.text()),
  );
  check("Panel del entrenador saluda con su nombre", trainerPanel.includes("Hola, Matías."));

  const studentUpdate = await callAction(
    studentSession.cookie,
    actionId,
    [{ first_name: "Valentina", last_name: "Alumna", phone: "1133334444", address: "Av. Corrientes 456" }],
    "/mi/perfil",
  );
  check("Alumna actualiza su perfil", studentUpdate.includes('"ok":true'), studentUpdate.slice(0, 160));

  const { data: studentRow } = await admin
    .from("students")
    .select("first_name, last_name, phone, address")
    .eq("user_id", studentUserId)
    .maybeSingle();
  check("ficha de la alumna actualizada",
    studentRow?.first_name === "Valentina" && studentRow?.phone === "1133334444" &&
      studentRow?.address === "Av. Corrientes 456",
    JSON.stringify(studentRow),
  );

  const miHtml = cleanHtml(
    await fetch(`${appUrl}/mi`, { headers: { cookie: studentSession.cookie } }).then((r) => r.text()),
  );
  check("Mi espacio saluda con el nombre real", miHtml.includes("Hola, Valentina"),
    miHtml.match(/Hola,[^<]{0,40}/)?.[0]);
  check("Header del alumno enlaza a /mi/perfil con su nombre", miHtml.includes("/mi/perfil") && miHtml.includes("Valentina"));

  const miPerfilHtml = cleanHtml(
    await fetch(`${appUrl}/mi/perfil`, { headers: { cookie: studentSession.cookie } }).then((r) => r.text()),
  );
  check("/mi/perfil muestra dirección y datos actualizados",
    miPerfilHtml.includes("Dirección") && miPerfilHtml.includes("Av. Corrientes 456"),
  );

  // Aislamiento: la alumna no puede modificar la ficha de otro alumno.
  const { error: crossError } = await studentSession.client
    .from("students")
    .update({ first_name: "Hackeada" })
    .eq("user_id", student2UserId);
  const { data: otherStudent } = await admin
    .from("students")
    .select("first_name")
    .eq("user_id", student2UserId)
    .maybeSingle();
  check("RLS impide editar otro alumno", !crossError && otherStudent?.first_name === "Otro",
    JSON.stringify({ crossError: crossError?.message, otherStudent }));
} finally {
  for (const userId of createdUsers) {
    await admin.from("students").delete().eq("user_id", userId);
    await admin.from("trainers").delete().eq("user_id", userId);
    await admin.from("notifications").delete().eq("user_id", userId);
    await admin.from("audit_logs").delete().eq("actor_user_id", userId);
    await admin.from("audit_logs").delete().eq("entity_id", userId);
    await admin.from("user_active_gym").delete().eq("user_id", userId);
    await admin.from("gym_members").delete().eq("user_id", userId);
    await admin.from("profiles").delete().eq("id", userId);
    await admin.auth.admin.deleteUser(userId);
    await admin.from("profiles").delete().eq("id", userId);
  }

  const [gyms, students, trainers, profiles, slots, bookings] = await Promise.all([
    admin.from("gyms").select("id", { count: "exact", head: true }),
    admin.from("students").select("id", { count: "exact", head: true }),
    admin.from("trainers").select("id", { count: "exact", head: true }),
    admin.from("profiles").select("id", { count: "exact", head: true }),
    admin.from("training_slots").select("id", { count: "exact", head: true }),
    admin.from("training_bookings").select("id", { count: "exact", head: true }),
  ]);
  check(
    "Limpieza: BD sin datos de prueba",
    gyms.count === baseline.gyms &&
      students.count === baseline.students &&
      trainers.count === baseline.trainers &&
      profiles.count === baseline.profiles &&
      slots.count === baseline.slots &&
      bookings.count === baseline.bookings,
    `gyms=${gyms.count} alumnos=${students.count} entrenadores=${trainers.count} perfiles=${profiles.count} turnos=${slots.count} reservas=${bookings.count}`,
  );
  console.log(`\nResultado: ${passed}/${total} verificaciones OK`);
  if (passed !== total) process.exitCode = 1;
}
