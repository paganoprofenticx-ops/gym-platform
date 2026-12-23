// Verificación end-to-end de la Etapa 4 (app del alumno + sync idempotente).
// Requiere el servidor Next en http://localhost:3000.
// Uso: node scripts/smoke-stage4.mjs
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

async function findActionIds(cookie, names) {
  const html = await fetch(`${appUrl}/mi`, { headers: { cookie } }).then((r) => r.text());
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

async function callAction(cookie, actionId, args) {
  const res = await fetch(`${appUrl}/mi`, {
    method: "POST",
    headers: {
      cookie,
      "Next-Action": actionId,
      "Content-Type": "text/plain;charset=UTF-8",
    },
    body: JSON.stringify(args),
  });
  const text = await res.text();
  let parsed = null;
  try {
    parsed = JSON.parse(text);
  } catch {
    // Next.js puede prefijar la respuesta con metadatos RSC.
    const start = text.indexOf("{");
    if (start >= 0) {
      try {
        parsed = JSON.parse(text.slice(start));
      } catch {
        parsed = null;
      }
    }
  }
  return { okHttp: res.ok, text, parsed };
}

const suffix = Math.random().toString(16).slice(2, 8);
const email = `student-${suffix}@kinetic.test`;
const password = "StudentSeguro123";
const clientUuid = crypto.randomUUID();
const exerciseId = crypto.randomUUID();
const routineId = crypto.randomUUID();
const dayId = crypto.randomUUID();
const routineExerciseId = crypto.randomUUID();
let gymId;
let userId;
let studentId;
let notificationId;

try {
  const gymQuery = admin.from("gyms").select("id");
  const { data: gym, error: gymError } = process.env.SMOKE_GYM_SLUG
    ? await gymQuery.eq("slug", process.env.SMOKE_GYM_SLUG).maybeSingle()
    : await gymQuery.limit(1).maybeSingle();
  if (gymError) throw gymError;
  if (!gym) throw new Error("No hay gimnasios en la BD para el smoke");
  gymId = gym.id;

  const created = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { full_name: "Alumno Smoke", gym_id: gymId, role: "student" },
  });
  if (created.error) throw created.error;
  userId = created.data.user.id;

  const { data: student, error: studentError } = await admin
    .from("students")
    .insert({
      gym_id: gymId,
      user_id: userId,
      first_name: "Alumno",
      last_name: "Smoke",
      dni: `DNI${suffix}`,
      status: "active",
    })
    .select("id")
    .single();
  if (studentError) throw studentError;
  studentId = student.id;

  const { error: exerciseError } = await admin.from("exercises").insert({
    id: exerciseId,
    gym_id: gymId,
    name: `Sentadilla Smoke ${suffix}`,
    primary_muscle: "piernas",
    exercise_type: "strength",
    created_by: userId,
  });
  if (exerciseError) throw exerciseError;

  const { error: routineError } = await admin.from("routines").insert({
    id: routineId,
    gym_id: gymId,
    student_id: studentId,
    name: `Rutina Smoke ${suffix}`,
    status: "published",
    version: 1,
  });
  if (routineError) throw routineError;
  const { error: dayError } = await admin.from("routine_days").insert({
    id: dayId,
    gym_id: gymId,
    routine_id: routineId,
    name: "Día A",
    day_order: 1,
  });
  if (dayError) throw dayError;
  const { error: reError } = await admin.from("routine_exercises").insert({
    id: routineExerciseId,
    gym_id: gymId,
    routine_day_id: dayId,
    exercise_id: exerciseId,
    position: 1,
    sets: 2,
    reps_target: "10",
    rest_seconds: 90,
    execution_type: "normal",
  });
  if (reError) throw reError;

  const { data: notification, error: notificationError } = await admin
    .from("notifications")
    .insert({
      gym_id: gymId,
      user_id: userId,
      type: "routine_assigned",
      title: "Rutina publicada",
      body: "Tu entrenador publicó una rutina nueva",
    })
    .select("id")
    .single();
  if (notificationError) throw notificationError;
  notificationId = notification.id;

  const studentClient = createClient(url, anon, { auth: { persistSession: false } });
  const signIn = await studentClient.auth.signInWithPassword({ email, password });
  if (signIn.error) throw signIn.error;
  const cookie = makeCookie(signIn.data.session.access_token, signIn.data.session.refresh_token);

  const miHtml = await fetch(`${appUrl}/mi`, { headers: { cookie } }).then((r) => r.text());
  check("La app /mi renderiza pestañas de entrenar/progreso/avisos",
    miHtml.includes("Entrenar") && miHtml.includes("Progreso") && miHtml.includes("Avisos"));
  check("Se muestra la rutina publicada al alumno", miHtml.includes(`Rutina Smoke ${suffix}`));

  const actionNames = ["syncWorkoutAction", "saveMeasurementAction", "markNotificationReadAction"];
  const actions = await findActionIds(cookie, actionNames);
  for (const name of actionNames) {
    check(`Se resuelve el Server Action ${name}`, Boolean(actions.get(name)), actions.get(name) ?? "");
  }
  if (actionNames.some((name) => !actions.has(name))) throw new Error("Faltan Server Actions");

  const workout = {
    client_uuid: clientUuid,
    routine_id: routineId,
    routine_version: 1,
    status: "completed",
    started_at: "2026-12-23T10:00:00.000Z",
    finished_at: "2026-12-23T10:45:00.000Z",
    notes: "Entrenamiento smoke",
    device_id: "smoke-device",
    exercises: [
      {
        position: 1,
        exercise_id: exerciseId,
        routine_exercise_id: routineExerciseId,
        notes: null,
        sets: [1, 2].map((set_number) => ({
          set_number,
          reps_done: 10,
          weight: 40,
          rpe: 8,
          rest_seconds: 90,
          completed: true,
          completed_at: "2026-12-23T10:10:00.000Z",
          updated_at_client: "2026-12-23T10:10:00.000Z",
        })),
      },
    ],
  };

  const firstSync = await callAction(cookie, actions.get("syncWorkoutAction"), [workout]);
  check(
    "syncWorkoutAction registra sesión, ejercicio y series",
    firstSync.text.includes('"ok":true'),
    firstSync.text.includes('"ok":true') ? "" : firstSync.text.slice(0, 300),
  );

  const secondSync = await callAction(cookie, actions.get("syncWorkoutAction"), [workout]);
  check(
    "Reintentar el mismo payload es idempotente",
    secondSync.text.includes('"ok":true'),
    secondSync.text.includes('"ok":true') ? "" : secondSync.text.slice(0, 300),
  );

  const [sessions, exercises, sets] = await Promise.all([
    studentClient.from("workout_sessions").select("id, student_id, status"),
    studentClient.from("workout_exercises").select("id, session_id"),
    studentClient.from("workout_sets").select("id, reps_done, weight"),
  ]);
  check(
    "RLS y unicidad: exactamente 1 sesión / 1 ejercicio / 2 series",
    sessions.data?.length === 1 &&
      sessions.data[0]?.student_id === studentId &&
      exercises.data?.length === 1 &&
      sets.data?.length === 2,
    `sesiones=${sessions.data?.length} ejercicios=${exercises.data?.length} series=${sets.data?.length}`,
  );

  const badExercise = await callAction(cookie, actions.get("syncWorkoutAction"), [
    { ...workout, client_uuid: crypto.randomUUID(), exercises: [{ ...workout.exercises[0], exercise_id: crypto.randomUUID() }] },
  ]);
  check("Rechaza ejercicios que no pertenecen al gimnasio", badExercise.text.includes('"ok":false'));

  const badSets = await callAction(cookie, actions.get("syncWorkoutAction"), [
    { ...workout, client_uuid: crypto.randomUUID(), exercises: [{ ...workout.exercises[0], sets: [workout.exercises[0].sets[0], workout.exercises[0].sets[0]] }] },
  ]);
  check("Rechaza series duplicadas en el payload", badSets.text.includes('"ok":false'));

  const measurement = await callAction(cookie, actions.get("saveMeasurementAction"), [
    {
      measured_at: "2026-12-23",
      weight: 75.5,
      height_cm: 178,
      body_fat_pct: 18,
      waist_cm: 82,
      notes: null,
    },
  ]);
  check("saveMeasurementAction registra medición propia", measurement.text.includes('"ok":true'));

  const foreignMeasurement = await studentClient.from("body_measurements").insert({
    gym_id: gymId,
    student_id: crypto.randomUUID(),
    weight: 80,
  });
  check("RLS impide registrar mediciones de otro alumno", Boolean(foreignMeasurement.error));

  const readAction = await callAction(cookie, actions.get("markNotificationReadAction"), [notificationId]);
  check("markNotificationReadAction marca la notificación como leída", readAction.text.includes('"ok":true'));
  const { data: readNotification } = await studentClient
    .from("notifications")
    .select("read_at")
    .eq("id", notificationId)
    .single();
  check("La notificación queda marcada como leída en BD", Boolean(readNotification?.read_at));
} finally {
  if (gymId && studentId) {
    await admin.from("workout_sessions").delete().eq("student_id", studentId);
    await admin.from("body_measurements").delete().eq("student_id", studentId);
  }
  if (notificationId) await admin.from("notifications").delete().eq("id", notificationId);
  if (routineId) await admin.from("routines").delete().eq("id", routineId);
  if (exerciseId) await admin.from("exercises").delete().eq("id", exerciseId);
  if (studentId) await admin.from("students").delete().eq("id", studentId);
  if (userId && gymId) {
    await admin.from("user_active_gym").delete().eq("user_id", userId);
    await admin.from("gym_members").delete().eq("user_id", userId);
    await admin.from("profiles").delete().eq("id", userId);
    await admin.auth.admin.deleteUser(userId);
  }
  const [gyms, users, sessions] = await Promise.all([
    admin.from("gyms").select("id", { count: "exact", head: true }),
    admin.from("students").select("id", { count: "exact", head: true }),
    admin.from("workout_sessions").select("id", { count: "exact", head: true }),
  ]);
  check(
    "Limpieza: solo queda el gimnasio original y sin datos de prueba",
    gyms.count === 1 && users.count === 0 && sessions.count === 0,
    `gyms=${gyms.count} alumnos=${users.count} sesiones=${sessions.count}`,
  );
  console.log(`\nResultado: ${passed}/${total} verificaciones OK`);
  if (passed !== total) process.exitCode = 1;
}
