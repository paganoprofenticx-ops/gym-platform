// Crea el primer gimnasio y su administrador sin habilitar el registro público.
// Uso:
//   $env:BOOTSTRAP_ADMIN_PASSWORD = "UnaContraseñaSegura..."
//   node scripts/bootstrap-admin.mjs --gym "KINETIC" --slug "kinetic" `
//     --name "Tu Nombre" --email "admin@tu-gimnasio.com"
// Requiere SUPABASE_SERVICE_ROLE_KEY (solo servidor) en .env.local.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { createClient } from "@supabase/supabase-js";

const args = Object.fromEntries(
  process.argv.slice(2).reduce((entries, token, index, all) => {
    if (token.startsWith("--")) entries.push([token.slice(2), all[index + 1]]);
    return entries;
  }, []),
);
const gymName = args.gym?.trim();
const slug = args.slug?.trim().toLowerCase();
const fullName = args.name?.trim();
const email = args.email?.trim().toLowerCase();
const password = process.env.BOOTSTRAP_ADMIN_PASSWORD;

if (!gymName || !slug || !fullName || !email || !password) {
  console.error(
    "Faltan argumentos. Ejemplo:\n" +
      '  $env:BOOTSTRAP_ADMIN_PASSWORD = "..."\n' +
      '  node scripts/bootstrap-admin.mjs --gym "KINETIC" --slug "kinetic" --name "Admin" --email "admin@ejemplo.com"',
  );
  process.exit(1);
}
if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) {
  console.error("El slug debe contener solo minúsculas, números y guiones.");
  process.exit(1);
}
if (password.length < 8) {
  console.error("La contraseña debe tener al menos 8 caracteres.");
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
const admin = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
});

const { count: gymCount } = await admin.from("gyms").select("id", { count: "exact", head: true });
if (gymCount && gymCount > 0) {
  console.error("Ya existe al menos un gimnasio. Usá el panel > Usuarios > Invitar usuario para dar altas.");
  process.exit(1);
}

const { data: gym, error: gymError } = await admin
  .from("gyms")
  .insert({ name: gymName, slug })
  .select("id, name, slug")
  .single();
if (gymError) {
  console.error("No se pudo crear el gimnasio:", gymError.message);
  process.exit(1);
}

const { data: created, error: userError } = await admin.auth.admin.createUser({
  email,
  password,
  email_confirm: true,
  user_metadata: { full_name: fullName, role: "admin", gym_id: gym.id },
});
if (userError) {
  console.error("No se pudo crear el administrador:", userError.message);
  await admin.from("gyms").delete().eq("id", gym.id);
  process.exit(1);
}

const { data: membership } = await admin
  .from("gym_members")
  .select("role, status")
  .eq("gym_id", gym.id)
  .eq("user_id", created.user.id)
  .maybeSingle();

if (membership?.role !== "admin" || membership?.status !== "active") {
  console.error("El usuario se creó pero no se vinculó como admin activo. Revisá el trigger handle_new_auth_user.");
  process.exit(1);
}

console.log(`Listo: gimnasio "${gym.name}" (${gym.slug}) y administrador ${email} creados.`);
console.log("Ingresá en /login con ese correo y contraseña. El registro público sigue desactivado.");
