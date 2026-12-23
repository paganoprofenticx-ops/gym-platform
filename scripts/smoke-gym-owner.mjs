// Verificación end-to-end del alta directa del administrador dueño de un gimnasio.
// Requiere el servidor Next en http://localhost:3000 y un super_admin autenticado.
// Uso:
//   $env:SMOKE_SUPER_EMAIL = "matias.pagano07@gmail.com"
//   $env:SMOKE_SUPER_PASSWORD = "..."
//   node scripts/smoke-gym-owner.mjs
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { createClient } from "@supabase/supabase-js";

const superEmail = process.env.SMOKE_SUPER_EMAIL;
const superPassword = process.env.SMOKE_SUPER_PASSWORD;
const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";
if (!superEmail || !superPassword) {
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

async function authCookie(email, password) {
  const r = await fetch(`${url}/auth/v1/token?grant_type=password`, {
    method: "POST",
    headers: { apikey: anon, "Content-Type": "application/json" },
    body: JSON.stringify({ email, password }),
  });
  const j = await r.json();
  if (!r.ok) throw new Error(`Auth: ${j.error_description ?? j.msg ?? r.status}`);
  return {
    cookie:
      `sb-${new URL(url).hostname.split(".")[0]}-auth-token=` +
      encodeURIComponent(
        JSON.stringify({
          access_token: j.access_token,
          refresh_token: j.refresh_token,
          token_type: "bearer",
          expires_in: j.expires_in,
          expires_at: Math.floor(Date.now() / 1000) + j.expires_in,
        }),
      ),
    userId: j.user.id,
  };
}

async function findActionId(cookie, name) {
  const html = await fetch(`${appUrl}/gimnasios`, { headers: { cookie } }).then((r) => r.text());
  const srcs = [...html.matchAll(/src="([^"]+\.js[^"]*)"/g)].map((m) => m[1]);
  for (const src of srcs) {
    const js = await fetch(new URL(src, appUrl), { headers: { cookie } }).then((r) => r.text());
    const match = js.match(new RegExp(`"([0-9a-f]{42})":\\{"name":"${name}"\\}`));
    if (match) return match[1];
  }
  return null;
}

const suffix = Math.random().toString(16).slice(2, 8);
const slug = `owner-smoke-${suffix}`;
const email = `owner-${suffix}@kinetic.test`;
const password = "OwnerSeguro123";
let gymId;
let ownerUserId;

try {
  const { cookie: superCookie } = await authCookie(superEmail, superPassword);
  const html = await fetch(`${appUrl}/gimnasios`, { headers: { cookie: superCookie } }).then((r) =>
    r.text(),
  );
  check("La página /gimnasios ofrece «Asignar dueño»", html.includes("Asignar dueño"));

  const actionId = await findActionId(superCookie, "createGymOwnerAction");
  check("Se resuelve el Server Action createGymOwnerAction", Boolean(actionId), actionId ?? "");
  if (!actionId) throw new Error("No se encontró el Server Action");

  const { data: gym, error: gymError } = await admin
    .from("gyms")
    .insert({ name: "Owner Smoke", slug })
    .select("id")
    .single();
  if (gymError) throw gymError;
  gymId = gym.id;

  const actionResponse = await fetch(`${appUrl}/gimnasios`, {
    method: "POST",
    headers: {
      cookie: superCookie,
      "Next-Action": actionId,
      "Content-Type": "text/plain;charset=UTF-8",
    },
    body: JSON.stringify([{ gymId, fullName: "Dueño Smoke", email, password }]),
  });
  const body = await actionResponse.text();
  check(
    "createGymOwnerAction crea al admin dueño",
    actionResponse.ok && body.includes('"ok":true') && body.includes('"created":true'),
    `status=${actionResponse.status}`,
  );

  const owner = await authCookie(email, password);
  ownerUserId = owner.userId;
  const ownerClient = createClient(url, anon, { auth: { persistSession: false } });
  const signIn = await ownerClient.auth.signInWithPassword({ email, password });
  check("El dueño inicia sesión con la contraseña definida", !signIn.error);

  const [isSuper, isAdmin, currentGym, memberships] = await Promise.all([
    ownerClient.rpc("is_super_admin"),
    ownerClient.rpc("has_role", { p_role: "admin" }),
    ownerClient.rpc("current_gym_id"),
    ownerClient.from("gym_members").select("gym_id, role, status"),
  ]);
  check("Es admin de su gym y NO super_admin", isAdmin.data === true && isSuper.data === false);
  check("Su gimnasio activo es el asignado", currentGym.data === gymId);
  check(
    "RLS: solo ve la membresía de su gimnasio",
    memberships.data?.length === 1 && memberships.data[0]?.gym_id === gymId,
  );

  const canAddStudent = await ownerClient.from("students").insert({
    gym_id: gymId,
    first_name: "Alumno",
    last_name: "Smoke",
    dni: `DNI${suffix}`,
    status: "active",
  });
  check("Puede crear alumnos en su gimnasio (permiso de admin)", !canAddStudent.error, canAddStudent.error?.message ?? "");

  const cannotCreateGym = await ownerClient
    .from("gyms")
    .insert({ name: "Hack", slug: `hack-${suffix}` });
  check("No puede crear gimnasios (sin escalada a super_admin)", Boolean(cannotCreateGym.error));
} finally {
  if (gymId) await admin.from("gyms").delete().eq("id", gymId);
  if (ownerUserId) {
    await admin.from("profiles").delete().eq("id", ownerUserId);
    await admin.auth.admin.deleteUser(ownerUserId);
  }
  const { count } = await admin.from("gyms").select("id", { count: "exact", head: true });
  check("Limpieza: solo queda el gimnasio original", count === 1, `gimnasios=${count ?? "?"}`);
  console.log(`\nResultado: ${passed}/${total} verificaciones OK`);
  if (passed !== total) process.exitCode = 1;
}
