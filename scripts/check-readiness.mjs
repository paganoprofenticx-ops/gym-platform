// Diagnóstico de prontitud para lanzamiento (Etapa 7).
// Nunca imprime secretos: solo indica si están configurados.
// Uso: node scripts/check-readiness.mjs
import { readFileSync, readdirSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";

const envText = readFileSync(".env.local", "utf8");
const env = Object.fromEntries(
  envText
    .split(/\r?\n/)
    .filter((line) => line && !line.trim().startsWith("#"))
    .map((line) => {
      const index = line.indexOf("=");
      return [line.slice(0, index).trim(), line.slice(index + 1).trim()];
    }),
);

const has = (key) => Boolean(env[key] && env[key].length > 10);
const admin = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, {
  auth: { persistSession: false },
});

console.log("=== Configuración local (.env.local) ===");
console.log(`Supabase URL / Anon / Service Role: ${has("NEXT_PUBLIC_SUPABASE_URL")}/${has("NEXT_PUBLIC_SUPABASE_ANON_KEY")}/${has("SUPABASE_SERVICE_ROLE_KEY")}`);
console.log(`VAPID (pública / privada / subject): ${has("VAPID_PUBLIC_KEY")}/${has("VAPID_PRIVATE_KEY")}/${Boolean(env.VAPID_SUBJECT)}`);
console.log(`Mercado Pago (access token / webhook secret): ${has("MERCADOPAGO_ACCESS_TOKEN")}/${has("MERCADOPAGO_WEBHOOK_SECRET")}`);
console.log(`NEXT_PUBLIC_APP_URL: ${env.NEXT_PUBLIC_APP_URL ?? "(no definida)"}`);

console.log("\n=== Base de datos remota ===");
const migrations = readdirSync("supabase/migrations").filter((f) => f.endsWith(".sql")).sort();
console.log(`Migraciones en disco: ${migrations.length} (última: ${migrations.at(-1)})`);

const tables = [
  "gyms",
  "profiles",
  "students",
  "attendance_logs",
  "training_slots",
  "training_bookings",
  "push_subscriptions",
];
const tableStatus = await Promise.all(
  tables.map(async (table) => {
    const { error } = await admin.from(table).select("id", { count: "exact", head: true });
    return `${table}=${error ? `FALTA (${error.code})` : "OK"}`;
  }),
);
console.log(`Tablas: ${tableStatus.join(", ")}`);

const [{ count: gymCount }, { count: studentCount }, { count: slotCount }, { data: usersData, error: usersError }] =
  await Promise.all([
    admin.from("gyms").select("id", { count: "exact", head: true }),
    admin.from("students").select("id", { count: "exact", head: true }),
    admin.from("training_slots").select("id", { count: "exact", head: true }),
    admin.auth.admin.listUsers({ page: 1, perPage: 200 }),
  ]);
console.log(`Gimnasios=${gymCount} Alumnos=${studentCount} Turnos configurados=${slotCount} Usuarios auth=${usersError ? "error" : usersData?.total ?? 0}`);

console.log("\n=== Pendientes de configuración manual ===");
const pending = [];
if (!env.NEXT_PUBLIC_APP_URL?.startsWith("https://")) pending.push("HTTPS + NEXT_PUBLIC_APP_URL de producción (requerido para PWA, QR y Web Push)");
if (!has("VAPID_PUBLIC_KEY") || !has("VAPID_PRIVATE_KEY")) pending.push("VAPID de producción (npm run push:keys) y carga en Supabase Edge/Functions si aplica");
if (!has("MERCADOPAGO_ACCESS_TOKEN") || !has("MERCADOPAGO_WEBHOOK_SECRET")) pending.push("Credenciales de Mercado Pago Checkout Pro + URL del webhook /api/webhooks/mercadopago");
pending.push("SMTP en Supabase Auth para recuperación de contraseña y confirmación de correo");
pending.push("Rotar contraseña temporal del super_admin y activar MFA en Supabase Auth");
pending.push("Configurar backups automáticos (PITR) y alertas de Supabase");
pending.push("Verificar auth redirect URLs permitidas en Supabase (Site URL + Redirect URLs)");
for (const item of pending) console.log(`- ${item}`);
