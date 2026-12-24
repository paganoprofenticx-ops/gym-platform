// Genera un par de claves VAPID y lo agrega a .env.local sin imprimir secretos.
// Uso: node scripts/generate-vapid.mjs
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { generateVAPIDKeys } from "web-push";

const file = join(process.cwd(), ".env.local");
if (!existsSync(file)) {
  throw new Error("No existe .env.local. Copiá .env.example primero.");
}
const env = readFileSync(file, "utf8");
if (env.includes("VAPID_PUBLIC_KEY=")) {
  console.log("VAPID ya está configurado en .env.local (no se modificó).");
  process.exit(0);
}
const keys = generateVAPIDKeys();
writeFileSync(
  file,
  `${env.replace(/\s*$/, "")}\n\n# Web Push VAPID (Etapa 6) — claves generadas localmente\nVAPID_PUBLIC_KEY=${keys.publicKey}\nVAPID_PRIVATE_KEY=${keys.privateKey}\nVAPID_SUBJECT=mailto:matias.pagano07@gmail.com\n`,
);
console.log("Claves VAPID agregadas a .env.local. Configurá VAPID_SUBJECT con tu correo de contacto.");
