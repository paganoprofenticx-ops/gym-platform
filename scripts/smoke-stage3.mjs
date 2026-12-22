// Smoke test real de la Etapa 3 contra Supabase remoto.
// Crea datos efímeros (gimnasio + 3 usuarios), verifica CRUD/RLS/publicación/notificaciones
// y elimina todo en `finally`. Requiere SUPABASE_SERVICE_ROLE_KEY en .env.local.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { createClient } from "@supabase/supabase-js";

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

const URL = env.NEXT_PUBLIC_SUPABASE_URL;
const ANON = env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const SERVICE = env.SUPABASE_SERVICE_ROLE_KEY;
if (!URL || !ANON || !SERVICE) throw new Error("Faltan variables de Supabase en .env.local");

const suffix = Math.random().toString(16).slice(2, 10);
const slug = `kinetic-smoke-${suffix}`;
const password = `Smoke!${suffix}A9`;
const adminEmail = `smoke-${suffix}-admin@kinetic.test`;
const trainerEmail = `smoke-${suffix}-trainer@kinetic.test`;
const studentEmail = `smoke-${suffix}-student@kinetic.test`;

const admin = createClient(URL, SERVICE, { auth: { persistSession: false, autoRefreshToken: false } });
const anon = createClient(URL, ANON, { auth: { persistSession: false, autoRefreshToken: false } });

const results = [];
let gymId = null;
const userIds = [];

function check(name, condition, detail = "") {
  results.push({ name, ok: Boolean(condition), detail });
  console.log(`${condition ? "PASS" : "FAIL"}  ${name}${detail ? ` — ${detail}` : ""}`);
}

async function expectError(name, promiseFactory, code) {
  const { error } = await promiseFactory();
  const ok = Boolean(error) && (!code || error.code === code || String(error.message).includes(code));
  check(name, ok, error ? `${error.code ?? ""} ${error.message}` : "se permitió la operación");
}

function signedInClient() {
  return createClient(URL, ANON, { auth: { persistSession: false, autoRefreshToken: false } });
}

async function signIn(email) {
  const client = signedInClient();
  const { error } = await client.auth.signInWithPassword({ email, password });
  if (error) throw new Error(`No se pudo iniciar sesión como ${email}: ${error.message}`);
  return client;
}

async function createUser(email, fullName, role) {
  const { data, error } = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { full_name: fullName, role, gym_id: gymId },
  });
  if (error) throw new Error(`No se pudo crear ${role}: ${error.message}`);
  userIds.push(data.user.id);
  return data.user.id;
}

try {
  const { data: gym, error: gymError } = await admin
    .from("gyms")
    .insert({ name: `Gimnasio Smoke ${suffix}`, slug })
    .select("id")
    .single();
  if (gymError) throw new Error(`No se pudo crear gimnasio: ${gymError.message}`);
  gymId = gym.id;

  const adminId = await createUser(adminEmail, "Admin Smoke", "admin");
  const trainerUserId = await createUser(trainerEmail, "Trainer Smoke", "trainer");
  const studentUserId = await createUser(studentEmail, "Student Smoke", "student");

  const { data: members } = await admin.from("gym_members").select("user_id, role, status").eq("gym_id", gymId);
  check(
    "handle_new_auth_user crea memberships activos con rol correcto",
    members?.length === 3 &&
      members.find((m) => m.user_id === adminId)?.role === "admin" &&
      members.find((m) => m.user_id === trainerUserId)?.role === "trainer" &&
      members.find((m) => m.user_id === studentUserId)?.role === "student",
    `${members?.length ?? 0} miembros`,
  );

  const { data: activeGyms } = await admin.from("user_active_gym").select("user_id, gym_id");
  check(
    "user_active_gym asigna el gimnasio a los 3 usuarios",
    activeGyms?.filter((row) => row.gym_id === gymId).length === 3,
  );

  const adminClient = await signIn(adminEmail);
  const trainerClient = await signIn(trainerEmail);
  const studentClient = await signIn(studentEmail);

  const { data: ctxGym } = await trainerClient.rpc("current_gym_id");
  check("current_gym_id resuelve gimnasio activo para trainer", ctxGym === gymId);

  const { data: trainerRow, error: trainerError } = await adminClient
    .from("trainers")
    .insert({
      gym_id: gymId,
      user_id: trainerUserId,
      first_name: "Entrenador",
      last_name: "Smoke",
      dni: `TR${suffix}`,
    })
    .select("id")
    .single();
  if (trainerError) throw new Error(`No se pudo crear ficha de entrenador: ${trainerError.message}`);

  const { data: studentRow, error: studentError } = await adminClient
    .from("students")
    .insert({
      gym_id: gymId,
      user_id: studentUserId,
      trainer_id: trainerRow.id,
      first_name: "Alumno",
      last_name: "Asignado",
      dni: `ST${suffix}`,
    })
    .select("id")
    .single();
  if (studentError) throw new Error(`No se pudo crear ficha de alumno: ${studentError.message}`);

  const { data: otherStudent, error: otherError } = await adminClient
    .from("students")
    .insert({
      gym_id: gymId,
      trainer_id: null,
      first_name: "Alumno",
      last_name: "Sin asignar",
      dni: `OT${suffix}`,
    })
    .select("id")
    .single();
  if (otherError) throw new Error(`No se pudo crear segundo alumno: ${otherError.message}`);

  const { data: category } = await adminClient
    .from("exercise_categories")
    .insert({ gym_id: gymId, name: `Pecho Smoke ${suffix}`, slug: `pecho-smoke-${suffix}` })
    .select("id")
    .single();
  const { data: exercise, error: exerciseError } = await adminClient
    .from("exercises")
    .insert({
      gym_id: gymId,
      category_id: category.id,
      name: `Press Banca Smoke ${suffix}`,
      primary_muscle: "Pecho",
      created_by: adminId,
    })
    .select("id")
    .single();
  check("Admin crea categoría y ejercicio", Boolean(exercise?.id), exerciseError?.message ?? "");

  const { data: template, error: templateError } = await adminClient
    .from("routines")
    .insert({
      gym_id: gymId,
      student_id: null,
      trainer_id: null,
      name: "Plantilla sin entrenador",
      is_template: true,
      created_by: adminId,
    })
    .select("id")
    .single();
  check("Admin crea plantilla con trainer_id null (0007)", Boolean(template?.id), templateError?.message ?? "");

  const { data: trainerVisible } = await trainerClient.from("routines").select("id").eq("id", template.id);
  check("Trainer no ve rutinas sin entrenador asignado", !trainerVisible?.length);

  // RLS negativos de trainer
  await expectError(
    "Trainer no puede insertar alumnos",
    () =>
      trainerClient.from("students").insert({
        gym_id: gymId,
        first_name: "Ilegal",
        last_name: "Trainer",
        dni: `IL${suffix}`,
      }),
  );
  await expectError(
    "Trainer no puede crear rutina para alumno no asignado",
    () =>
      trainerClient.from("routines").insert({
        gym_id: gymId,
        student_id: otherStudent.id,
        trainer_id: trainerRow.id,
        name: "Rutina ilegal",
      }),
  );

  // Flujo real de borrador -> publicación -> versión 2 (equivalente a Server Actions)
  const { data: draft, error: draftError } = await trainerClient
    .from("routines")
    .insert({
      gym_id: gymId,
      student_id: studentRow.id,
      trainer_id: trainerRow.id,
      name: "Rutina Smoke V1",
      created_by: trainerUserId,
    })
    .select("id")
    .single();
  check("Trainer crea borrador para alumno asignado", Boolean(draft?.id), draftError?.message ?? "");

  const { data: day, error: dayError } = await trainerClient
    .from("routine_days")
    .insert({ gym_id: gymId, routine_id: draft.id, name: "Día A", day_order: 1 })
    .select("id")
    .single();
  check("RLS permite days bajo rutina propia", Boolean(day?.id), dayError?.message ?? "");

  const { error: reError } = await trainerClient.from("routine_exercises").insert({
    gym_id: gymId,
    routine_day_id: day.id,
    exercise_id: exercise.id,
    position: 1,
    sets: 3,
    reps_target: "8-12",
    rest_seconds: 90,
  });
  check("RLS permite routine_exercises bajo día propio", !reError, reError?.message ?? "");

  const { error: promoteError } = await adminClient
    .from("gym_members")
    .update({ role: "admin" })
    .eq("gym_id", gymId)
    .eq("user_id", trainerUserId);
  const { data: promoted } = await adminClient
    .from("gym_members")
    .select("role")
    .eq("gym_id", gymId)
    .eq("user_id", trainerUserId)
    .maybeSingle();
  check("Cambio de rol persiste (trigger BEFORE devuelve NEW)", !promoteError && promoted?.role === "admin", promoteError?.message ?? "");

  const { error: demoteError } = await adminClient
    .from("gym_members")
    .update({ role: "trainer", status: "inactive" })
    .eq("gym_id", gymId)
    .eq("user_id", trainerUserId);
  const { data: demoted } = await adminClient
    .from("gym_members")
    .select("role, status")
    .eq("gym_id", gymId)
    .eq("user_id", trainerUserId)
    .maybeSingle();
  check("Cambio de rol/estado persiste", !demoteError && demoted?.role === "trainer" && demoted?.status === "inactive", demoteError?.message ?? "");

  await adminClient
    .from("gym_members")
    .update({ status: "active" })
    .eq("gym_id", gymId)
    .eq("user_id", trainerUserId);

  await expectError(
    "Admin no puede degradar/eliminar el último administrador activo",
    () =>
      adminClient
        .from("gym_members")
        .update({ role: "trainer" })
        .eq("gym_id", gymId)
        .eq("user_id", adminId),
    "42501",
  );

  const { error: archiveErr } = await trainerClient.rpc("archive_student_routines", {
    p_student_id: studentRow.id,
    p_exclude_routine_id: draft.id,
  });
  check("RPC archive_student_routines ejecuta sin error", !archiveErr, archiveErr?.message ?? "");

  const { error: publishErr } = await trainerClient
    .from("routines")
    .update({ status: "published", published_at: new Date().toISOString() })
    .eq("id", draft.id)
    .eq("gym_id", gymId);
  check("Trainer publica rutina", !publishErr, publishErr?.message ?? "");

  const { data: notification, error: notifyErr } = await trainerClient.rpc("notify_gym_user", {
    p_user_id: studentUserId,
    p_type: "routine_assigned",
    p_title: "Nueva rutina asignada",
    p_body: "Rutina Smoke V1",
    p_payload: { routine_id: draft.id },
  });
  check("RPC notify_gym_user crea notificación para el alumno", Boolean(notification) && !notifyErr, notifyErr?.message ?? "");

  const { data: studentRoutines } = await studentClient
    .from("routines")
    .select("id, status, version")
    .eq("gym_id", gymId);
  check("Alumno ve su rutina publicada (y no borradores de otros)", studentRoutines?.length === 1 && studentRoutines[0].status === "published");

  const { data: ownNotifications } = await studentClient.from("notifications").select("id").eq("id", notification);
  check("Alumno lee su notificación", ownNotifications?.length === 1);

  await expectError(
    "Alumno no puede alterar el contenido de sus notificaciones",
    () => studentClient.from("notifications").update({ title: "Hackeada" }).eq("id", notification),
    "42501",
  );
  const { data: studentAudit } = await studentClient.from("audit_logs").select("id").limit(1);
  check("Alumno no ve registros de audit_logs (RLS filtra a 0 filas)", !studentAudit?.length);
  await expectError(
    "Anon no puede leer alumnos",
    () => anon.from("students").select("id").limit(1),
  );

  // Nueva versión sobre la publicada (clonado + publicación + archivado anterior)
  const { data: v2, error: v2Error } = await trainerClient
    .from("routines")
    .insert({
      gym_id: gymId,
      student_id: studentRow.id,
      trainer_id: trainerRow.id,
      name: "Rutina Smoke V1",
      version: 2,
      created_by: trainerUserId,
    })
    .select("id")
    .single();
  check("Trainer clona versión 2 en draft", Boolean(v2?.id), v2Error?.message ?? "");

  const { data: day2 } = await trainerClient
    .from("routine_days")
    .insert({ gym_id: gymId, routine_id: v2.id, name: "Día A", day_order: 1 })
    .select("id")
    .single();
  await trainerClient.from("routine_exercises").insert({
    gym_id: gymId,
    routine_day_id: day2.id,
    exercise_id: exercise.id,
    position: 1,
    sets: 4,
  });
  await trainerClient.rpc("archive_student_routines", {
    p_student_id: studentRow.id,
    p_exclude_routine_id: v2.id,
  });
  await trainerClient.from("routines").update({ status: "published" }).eq("id", v2.id);
  const { data: routineStatuses } = await adminClient
    .from("routines")
    .select("id, version, status")
    .eq("student_id", studentRow.id)
    .order("version");
  check(
    "Publicar V2 archiva V1 y deja V2 publicada",
    routineStatuses?.length === 2 &&
      routineStatuses[0]?.status === "archived" &&
      routineStatuses[1]?.status === "published" &&
      routineStatuses[1]?.version === 2,
    JSON.stringify(routineStatuses),
  );

  const { data: auditRows } = await adminClient.from("audit_logs").select("id").eq("gym_id", gymId);
  check("Audit_logs registra operaciones y admin puede leerlas", (auditRows?.length ?? 0) > 0, `${auditRows?.length ?? 0} eventos`);
} catch (error) {
  check("Ejecución sin excepciones", false, error instanceof Error ? error.message : String(error));
} finally {
  if (gymId) {
    const { error: deleteError } = await admin.from("gyms").delete().eq("id", gymId);
    if (deleteError) console.error("Error al borrar gimnasio efímero:", deleteError.message, deleteError.code);
    const { count: leftoverMembers } = await admin
      .from("gym_members")
      .select("id", { count: "exact", head: true })
      .eq("gym_id", gymId);
    const { count: leftoverAudit } = await admin
      .from("audit_logs")
      .select("id", { count: "exact", head: true })
      .eq("gym_id", gymId);
    check("Borrado de gimnasio hace cascada sobre members y audit_logs", !deleteError && leftoverMembers === 0 && leftoverAudit === 0);
  }
  // Tras borrar el gym (y con él gym_members/audit_logs), se limpian perfiles
  // antes de auth.users para evitar FKs de triggers durante el delete de GoTrue.
  await admin.from("profiles").delete().in("id", userIds);
  for (const id of userIds) await admin.auth.admin.deleteUser(id);
  const { count } = await admin.from("gyms").select("id", { count: "exact", head: true }).eq("id", gymId ?? "00000000-0000-0000-0000-000000000000");
  check("Limpieza: gimnasio efímero eliminado", count === 0);
}

const failed = results.filter((item) => !item.ok);
console.log(`\nResultado: ${results.length - failed.length}/${results.length} verificaciones OK`);
if (failed.length) process.exit(1);
