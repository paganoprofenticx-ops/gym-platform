// Verificación end-to-end de la Etapa 6 (PWA, Web Push y media de ejercicios).
// Requiere el servidor Next en http://localhost:3000.
// Uso: node scripts/smoke-stage6.mjs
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

async function callAction(cookie, actionId, args, page = "/mi") {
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
const adminEmail = `admin-pwa-${suffix}@kinetic.test`;
const studentEmail = `student-pwa-${suffix}@kinetic.test`;
const password = "PwaSeguro123";
const endpoint = `https://fcm.googleapis.com/fcm/send/smoke-${suffix}`;
const p256dh = "BEl62iUYgUivxIkv69yViEuiBIa-Ib9-SkvMeAtA3LFgDzkrxZJjSgSnfckjBJuBkr3qBUYIHBQFLXYp5Nksh8U";
const authKey = "dGVzdC1hdXRoLWtleQ";
let gymId;
let adminUserId;
let studentUserId;
let studentId;
let mediaPath;

// PNG 1x1 válido (transparente), para probar subida real al bucket privado.
const tinyPng = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
  "base64",
);

try {
  // 1. Recursos PWA y cabeceras
  const manifestRes = await fetch(`${appUrl}/manifest.webmanifest`);
  const manifest = await manifestRes.json();
  check(
    "Manifest PWA servido con nombre, start_url y PNG masks",
    manifestRes.status === 200 &&
      manifest.short_name === "KINETIC" &&
      manifest.start_url === "/mi" &&
      manifest.display === "standalone" &&
      manifest.icons.some((i) => i.purpose === "maskable" && i.sizes === "512x512"),
    `status=${manifestRes.status} ct=${manifestRes.headers.get("content-type")}`,
  );

  const swRes = await fetch(`${appUrl}/sw.js`);
  const swCode = await swRes.text();
  check(
    "Service Worker servido como JS con precache, fallback y push",
    swRes.status === 200 &&
      swRes.headers.get("content-type")?.includes("javascript") &&
      swCode.includes("/offline.html") &&
      swCode.includes('addEventListener("push"') &&
      swCode.includes("CLEAR_PAGE_CACHE"),
    `status=${swRes.status} len=${swCode.length}`,
  );

  const offlineRes = await fetch(`${appUrl}/offline.html`);
  const offlineHtml = await offlineRes.text();
  check(
    "Fallback offline estático disponible",
    offlineRes.status === 200 && offlineHtml.includes("Sin conexión") && offlineHtml.includes("Reintentar"),
  );

  const iconRes = await fetch(`${appUrl}/icons/icon-512.png`);
  const iconBytes = Buffer.from(await iconRes.arrayBuffer());
  const pngValid =
    iconRes.status === 200 &&
    iconRes.headers.get("content-type") === "image/png" &&
    iconBytes.subarray(0, 8).toString("hex") === "89504e470d0a1a0a" &&
    iconBytes.readUInt32BE(16) === 512 &&
    iconBytes.readUInt32BE(20) === 512;
  check("Icono PNG 512x512 real y servido correctamente", pngValid, `bytes=${iconBytes.length}`);

  // 2. Usuarios de prueba
  const { data: gym, error: gymError } = await admin.from("gyms").select("id").limit(1).maybeSingle();
  if (gymError) throw gymError;
  if (!gym) throw new Error("No hay gimnasios en la BD para el smoke");
  gymId = gym.id;

  const createdAdmin = await admin.auth.admin.createUser({
    email: adminEmail,
    password,
    email_confirm: true,
    user_metadata: { full_name: "Admin PWA", gym_id: gymId, role: "admin" },
  });
  if (createdAdmin.error) throw createdAdmin.error;
  adminUserId = createdAdmin.data.user.id;

  const createdStudent = await admin.auth.admin.createUser({
    email: studentEmail,
    password,
    email_confirm: true,
    user_metadata: { full_name: "Alumno PWA", gym_id: gymId, role: "student" },
  });
  if (createdStudent.error) throw createdStudent.error;
  studentUserId = createdStudent.data.user.id;

  const { data: student, error: studentError } = await admin
    .from("students")
    .insert({
      gym_id: gymId,
      user_id: studentUserId,
      first_name: "Alumno",
      last_name: "PWA",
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

  const miRes = await fetch(`${appUrl}/mi`, { headers: { cookie: studentCookie } });
  const miHtml = await miRes.text();
  check("/mi autenticado responde HTML privado marcado para el Service Worker",
    miRes.status === 200 && miRes.headers.get("x-kinetic-private") === "1",
    `status=${miRes.status} private=${miRes.headers.get("x-kinetic-private")} vary=${miRes.headers.get("vary")}`);
  check("/mi renderiza metadata PWA (manifest, iconos)", miHtml.includes("manifest.webmanifest") &&
    miHtml.includes("apple-touch-icon.png"));

  // 3. API de suscripciones push + RLS
  const unauthRes = await fetch(`${appUrl}/api/push/subscribe`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ endpoint, p256dh, auth: authKey }),
  });
  check("POST /api/push/subscribe sin sesión devuelve 401", unauthRes.status === 401);

  const invalidRes = await fetch(`${appUrl}/api/push/subscribe`, {
    method: "POST",
    headers: { cookie: studentCookie, "Content-Type": "application/json" },
    body: JSON.stringify({ endpoint: "http://inseguro", p256dh, auth: authKey }),
  });
  check("POST /api/push/subscribe rechaza payload inválido (400)", invalidRes.status === 400);

  const subscribeRes = await fetch(`${appUrl}/api/push/subscribe`, {
    method: "POST",
    headers: { cookie: studentCookie, "Content-Type": "application/json" },
    body: JSON.stringify({ endpoint, p256dh, auth: authKey, user_agent: "smoke-stage6" }),
  });
  check("POST /api/push/subscribe guarda la suscripción del alumno", subscribeRes.status === 200,
    `status=${subscribeRes.status}`);

  const { data: ownRows } = await studentClient.from("push_subscriptions").select("id, user_id").eq("endpoint", endpoint);
  check("RLS permite al alumno leer su propia suscripción", ownRows?.length === 1 && ownRows[0].user_id === studentUserId);

  const otherEndpoint = `https://fcm.googleapis.com/fcm/send/other-${suffix}`;
  const { error: seedError } = await admin.from("push_subscriptions").insert({
    gym_id: gymId,
    user_id: adminUserId,
    endpoint: otherEndpoint,
    p256dh,
    auth: authKey,
  });
  if (seedError) throw seedError;
  const { data: updatedRows } = await studentClient
    .from("push_subscriptions")
    .update({ auth: "otra-clave-valida" })
    .eq("endpoint", otherEndpoint)
    .select("id");
  const { data: deletedRows } = await studentClient
    .from("push_subscriptions")
    .delete()
    .eq("endpoint", otherEndpoint)
    .select("id");
  const { data: unchanged } = await admin.from("push_subscriptions").select("auth").eq("endpoint", otherEndpoint).maybeSingle();
  check("RLS impide al alumno alterar o borrar suscripciones de otro usuario",
    (updatedRows?.length ?? 0) === 0 && (deletedRows?.length ?? 0) === 0 && unchanged?.auth === authKey,
    `updated=${updatedRows?.length ?? 0} deleted=${deletedRows?.length ?? 0} auth=${unchanged?.auth ?? "borrada"}`);

  const { data: adminSeesRows } = await adminClient.from("push_subscriptions").select("id").eq("endpoint", endpoint);
  check("RLS permite al admin leer suscripciones del gimnasio", adminSeesRows?.length === 1);

  const unsubscribeRes = await fetch(`${appUrl}/api/push/unsubscribe`, {
    method: "POST",
    headers: { cookie: studentCookie, "Content-Type": "application/json" },
    body: JSON.stringify({ endpoint }),
  });
  const { count: remainingSubs } = await admin
    .from("push_subscriptions")
    .select("id", { count: "exact", head: true })
    .eq("endpoint", endpoint);
  check("POST /api/push/unsubscribe elimina la suscripción", unsubscribeRes.status === 200 && remainingSubs === 0);

  // 4. Media de ejercicios en Storage (bucket privado)
  mediaPath = `${gymId}/exercises/${crypto.randomUUID()}.png`;
  const { error: uploadError } = await adminClient.storage
    .from("exercise-media")
    .upload(mediaPath, tinyPng, { contentType: "image/png", upsert: false });
  check("Admin sube imagen al bucket privado exercise-media", !uploadError, uploadError?.message ?? "");

  const { data: studentDownload } = await studentClient.storage.from("exercise-media").download(mediaPath);
  check("Alumno del mismo gimnasio puede descargar la media", Boolean(studentDownload));

  const { error: studentUploadError } = await studentClient.storage
    .from("exercise-media")
    .upload(`${gymId}/exercises/denegado.png`, tinyPng, { contentType: "image/png" });
  check("RLS impide al alumno subir media de ejercicios", Boolean(studentUploadError), studentUploadError?.message ?? "");

  const exerciseActions = await findActionIds(adminCookie, "/ejercicios", ["getExerciseMediaUrlAction"]);
  const getMediaId = exerciseActions.get("getExerciseMediaUrlAction");
  check("Se resuelve el Server Action getExerciseMediaUrlAction", Boolean(getMediaId), getMediaId ?? "");
  if (!getMediaId) throw new Error("Falta getExerciseMediaUrlAction");

  const signedResult = await callAction(adminCookie, getMediaId, [mediaPath], "/ejercicios");
  const signedMatch = signedResult.match(/https:\/\/[^"\\]+\/object\/sign\/[^"\\]+/);
  check("getExerciseMediaUrlAction devuelve URL firmada", signedMatch !== null);
  if (signedMatch) {
    const mediaRes = await fetch(signedMatch[0]);
    const mediaBytes = Buffer.from(await mediaRes.arrayBuffer());
    check("La URL firmada sirve el archivo privado", mediaRes.status === 200 && mediaBytes.equals(tinyPng),
      `status=${mediaRes.status} bytes=${mediaBytes.length}`);
  }

  const forbiddenResult = await callAction(adminCookie, getMediaId, [
    "11111111-1111-4111-8111-111111111111/exercises/otro.png",
  ], "/ejercicios");
  check("getExerciseMediaUrlAction rechaza rutas de otro gimnasio",
    forbiddenResult.includes('"ok":false') && forbiddenResult.includes("no pertenece a este gimnasio"),
    forbiddenResult.slice(0, 200));

  const studentMediaResult = await callAction(studentCookie, getMediaId, [mediaPath], "/mi");
  check("El alumno también obtiene URL firmada de la media de su gimnasio",
    studentMediaResult.includes('"url"'), studentMediaResult.slice(0, 220));

  const { error: removeError } = await adminClient.storage.from("exercise-media").remove([mediaPath]);
  check("Limpieza del archivo subido", !removeError, removeError?.message ?? "");
  mediaPath = undefined;
} finally {
  if (mediaPath) await admin.storage.from("exercise-media").remove([mediaPath]);
  if (gymId) {
    await admin.from("push_subscriptions").delete().eq("gym_id", gymId).in("user_id", [adminUserId, studentUserId].filter(Boolean));
  }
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
  const [gyms, users, sessions, subs, objects] = await Promise.all([
    admin.from("gyms").select("id", { count: "exact", head: true }),
    admin.from("students").select("id", { count: "exact", head: true }),
    admin.from("workout_sessions").select("id", { count: "exact", head: true }),
    admin.from("push_subscriptions").select("id", { count: "exact", head: true }),
    admin.storage.from("exercise-media").list("", { limit: 100 }),
  ]);
  check(
    "Limpieza: BD sin datos de prueba ni objetos huérfanos",
    gyms.count === 1 && users.count === 0 && sessions.count === 0 && subs.count === 0 && (objects.data?.length ?? 0) === 0,
    `gyms=${gyms.count} alumnos=${users.count} sesiones=${sessions.count} push=${subs.count} media=${objects.data?.length ?? 0}`,
  );
  console.log(`\nResultado: ${passed}/${total} verificaciones OK`);
  if (passed !== total) process.exitCode = 1;
}
