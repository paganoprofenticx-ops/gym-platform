// Verificación real del rol super_admin contra Supabase (datos efímeros).
// Uso:
//   $env:SMOKE_SUPER_EMAIL = "matias.pagano07@gmail.com"
//   $env:SMOKE_SUPER_PASSWORD = "..."
//   node scripts/smoke-super-admin.mjs
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { createClient } from "@supabase/supabase-js";

const email = process.env.SMOKE_SUPER_EMAIL;
const password = process.env.SMOKE_SUPER_PASSWORD;
if (!email || !password) {
  console.error("Definí SMOKE_SUPER_EMAIL y SMOKE_SUPER_PASSWORD para correr este smoke.");
  process.exit(1);
}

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
const superClient = createClient(url, anon, { auth: { persistSession: false } });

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
const slug = `kinetic-super-smoke-${suffix}`;
let gymId;
let normalUserId;
let originalGymId;

try {
  const login = await superClient.auth.signInWithPassword({ email, password });
  check("Super administrador inicia sesión", !login.error, login.error?.message ?? "");
  if (login.error) throw login.error;

  const isSuper = await superClient.rpc("is_super_admin");
  const isAdmin = await superClient.rpc("has_role", { p_role: "admin" });
  check("is_super_admin() = true y hereda has_role('admin')", isSuper.data === true && isAdmin.data === true);

  const { data: active } = await superClient.rpc("current_gym_id");
  originalGymId = active;

  const created = await superClient.from("gyms").insert({ name: "Smoke Super", slug }).select("id").single();
  gymId = created.data?.id;
  check("Super administrador crea un gimnasio vía RLS", !created.error && Boolean(gymId), created.error?.message ?? "");
  if (!gymId) throw created.error;

  const switched = await superClient.rpc("select_active_gym", { p_gym_id: gymId });
  const adminHere = await superClient.rpc("has_role", { p_role: "admin" });
  check("Puede activar un gimnasio sin membresía previa y opera como admin", !switched.error && adminHere.data === true);

  const createdUser = await admin.auth.admin.createUser({
    email: `${slug}@kinetic.test`,
    password: "TempSmoke1234!",
    email_confirm: true,
    user_metadata: { full_name: "Smoke Admin", role: "admin", gym_id: gymId },
  });
  normalUserId = createdUser.data.user.id;
  const normal = createClient(url, anon, { auth: { persistSession: false } });
  await normal.auth.signInWithPassword({ email: `${slug}@kinetic.test`, password: "TempSmoke1234!" });

  const normalSuper = await normal.rpc("is_super_admin");
  check("Admin normal no es super_admin", normalSuper.data === false);

  const normalGyms = await normal.from("gyms").select("id");
  check("Admin normal solo ve su gimnasio activo", (normalGyms.data ?? []).length === 1);

  const normalGymCreate = await normal
    .from("gyms")
    .insert({ name: "Hack", slug: `hack-${suffix}` });
  check("Admin normal no puede crear gimnasios (RLS)", Boolean(normalGymCreate.error));

  const normalSwitch = await normal.rpc("select_active_gym", { p_gym_id: originalGymId });
  check("Admin normal no puede activar otro gimnasio (RPC)", Boolean(normalSwitch.error));
} finally {
  if (gymId) await admin.from("gyms").delete().eq("id", gymId);
  if (normalUserId) {
    await admin.from("profiles").delete().eq("id", normalUserId);
    await admin.auth.admin.deleteUser(normalUserId);
  }
  if (originalGymId) {
    const { data: { user } } = await superClient.auth.getUser();
    if (user) {
      await admin
        .from("user_active_gym")
        .upsert({ user_id: user.id, gym_id: originalGymId }, { onConflict: "user_id" });
    }
  }
  const { count } = await admin.from("gyms").select("id", { count: "exact", head: true });
  check("Limpieza: solo queda el gimnasio original", count === 1, `gimnasios=${count ?? "?"}`);
  console.log(`\nResultado: ${passed}/${total} verificaciones OK`);
  if (passed !== total) process.exitCode = 1;
}
