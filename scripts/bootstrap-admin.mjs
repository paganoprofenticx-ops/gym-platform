// Crea el primer gimnasio + administrador, o un super administrador de plataforma.
// Uso:
//   $env:BOOTSTRAP_ADMIN_PASSWORD = "UnaContraseñaSegura..."
//   node scripts/bootstrap-admin.mjs --gym "KINETIC" --slug "kinetic" --name "Tu Nombre" --email "admin@tu-gimnasio.com" [--super]
// Requiere SUPABASE_SERVICE_ROLE_KEY (solo servidor) en .env.local.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { createClient } from "@supabase/supabase-js";

const flags = new Set(process.argv.slice(2).filter((token) => token.startsWith("--")));
const args = Object.fromEntries(
  process.argv.slice(2).reduce((entries, token, index, all) => {
    if (token.startsWith("--") && all[index + 1] && !all[index + 1].startsWith("--")) {
      entries.push([token.slice(2), all[index + 1]]);
    }
    return entries;
  }, []),
);
const isSuper = flags.has("--super");
const gymName = args.gym?.trim();
const slug = args.slug?.trim().toLowerCase();
const fullName = args.name?.trim();
const email = args.email?.trim().toLowerCase();
const password = process.env.BOOTSTRAP_ADMIN_PASSWORD;

if (!fullName || !email || !password || (!isSuper && (!gymName || !slug))) {
  console.error(
    "Faltan argumentos. Ejemplos:\n" +
      '  $env:BOOTSTRAP_ADMIN_PASSWORD = "..."\n' +
      '  node scripts/bootstrap-admin.mjs --gym "KINETIC" --slug "kinetic" --name "Admin" --email "admin@ejemplo.com"\n' +
      '  node scripts/bootstrap-admin.mjs --name "Super Admin" --email "super@ejemplo.com" --super',
  );
  process.exit(1);
}
if (slug && !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) {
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

let { data: gyms } = await admin.from("gyms").select("id, name, slug").order("created_at").limit(1);
let gym = gyms?.[0];

if (!isSuper && gym) {
  console.error("Ya existe al menos un gimnasio. Usá --super o el panel > Usuarios > Invitar usuario.");
  process.exit(1);
}

if (!gym) {
  const { data: createdGym, error: gymError } = await admin
    .from("gyms")
    .insert({ name: gymName, slug })
    .select("id, name, slug")
    .single();
  if (gymError) {
    console.error("No se pudo crear el gimnasio:", gymError.message);
    process.exit(1);
  }
  gym = createdGym;
}

const role = isSuper ? "super_admin" : "admin";
const metadata = { full_name: fullName, role, gym_id: gym.id };
const { data: existingList } = await admin.auth.admin.listUsers({ perPage: 1000 });
const existing = (existingList?.users ?? []).find((u) => u.email?.toLowerCase() === email);

let userId;
if (existing) {
  const { data: updated, error: updateError } = await admin.auth.admin.updateUserById(existing.id, {
    password,
    email_confirm: true,
    user_metadata: metadata,
  });
  if (updateError) {
    console.error("No se pudo actualizar el usuario:", updateError.message);
    process.exit(1);
  }
  userId = updated.user.id;
  await admin
    .from("profiles")
    .update({ full_name: fullName, email })
    .eq("id", userId);
} else {
  const { data: created, error: userError } = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: metadata,
  });
  if (userError) {
    console.error("No se pudo crear el usuario:", userError.message);
    process.exit(1);
  }
  userId = created.user.id;
}

const { error: memberError } = await admin.from("gym_members").upsert(
  { gym_id: gym.id, user_id: userId, role, status: "active" },
  { onConflict: "gym_id,user_id" },
);
if (memberError) {
  console.error("No se pudo vincular la membresía:", memberError.message);
  process.exit(1);
}
await admin
  .from("user_active_gym")
  .upsert({ user_id: userId, gym_id: gym.id }, { onConflict: "user_id" });

console.log(
  `Listo: gimnasio "${gym.name}" (${gym.slug}) y ${isSuper ? "super administrador" : "administrador"} ${email} configurados.`,
);
console.log("Ingresá en /login con ese correo y contraseña. El registro público sigue desactivado.");
