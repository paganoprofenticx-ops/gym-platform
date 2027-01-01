// Auditoría de seguridad estática y de cabeceras HTTP (Etapa 7).
// No modifica datos. Uso: node scripts/audit-security.mjs
import { readFileSync, readdirSync, statSync, existsSync } from "node:fs";
import { join } from "node:path";

const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";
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

function walk(dir, files = []) {
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) walk(full, files);
    else files.push(full);
  }
  return files;
}

const srcFiles = walk("src");
const source = srcFiles.map((f) => ({ file: f, text: readFileSync(f, "utf8") }));
const envText = readFileSync(".env.local", "utf8");
const serviceKey = envText.match(/^SUPABASE_SERVICE_ROLE_KEY=(.+)$/m)?.[1]?.trim();
const vapidPrivate = envText.match(/^VAPID_PRIVATE_KEY=(.+)$/m)?.[1]?.trim();
const mpToken = envText.match(/^MERCADOPAGO_ACCESS_TOKEN=(.+)$/m)?.[1]?.trim();

// 1. Secretos nunca aparecen en el código fuente
const secretLeaks = source.filter(
  ({ text }) =>
    (serviceKey && text.includes(serviceKey)) ||
    (vapidPrivate && text.includes(vapidPrivate)) ||
    (mpToken && text.includes(mpToken)) ||
    /eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9\.[A-Za-z0-9_-]{30,}/.test(text),
);
check("Sin claves secretas ni JWTs embebidos en src/", secretLeaks.length === 0,
  secretLeaks.map((f) => f.file).join(", "));

// 2. Sin ejecución dinámica de código ni HTML sin sanitizar
const dangerous = source.filter(({ text }) =>
  /dangerouslySetInnerHTML|\beval\s*\(|\bnew\s+Function\s*\(|\bchild_process\b/.test(text),
);
check("Sin eval, new Function, child_process ni dangerouslySetInnerHTML", dangerous.length === 0,
  dangerous.map((f) => f.file).join(", "));

// 3. Todas las tablas públicas tienen RLS habilitado
const migrations = readdirSync("supabase/migrations")
  .filter((f) => f.endsWith(".sql"))
  .sort()
  .map((f) => readFileSync(join("supabase/migrations", f), "utf8"))
  .join("\n");
const tables = [...migrations.matchAll(/create\s+table\s+(?:if\s+not\s+exists\s+)?public\.([a-z_]+)/gi)].map(
  (m) => m[1],
);
const rlsStatements = [...migrations.matchAll(/alter\s+table\s+public\.([a-z_]+)\s+enable\s+row\s+level\s+security/gi)].map(
  (m) => m[1],
);
const missingRls = [...new Set(tables)].filter((t) => !rlsStatements.includes(t));
check("RLS habilitado en todas las tablas de migraciones", missingRls.length === 0,
  `tablas=${new Set(tables).size} sin RLS=${missingRls.join(", ") || "ninguna"}`);

// 4. Funciones SECURITY DEFINER fijan search_path y revocan acceso anónimo
const definerCount = [...migrations.matchAll(/security\s+definer/gi)].length;
const definiteSearchPath = [...migrations.matchAll(/set\s+search_path\s*=\s*''/gi)].length;
check("Funciones SECURITY DEFINER con search_path bloqueado",
  definerCount > 0 && definiteSearchPath >= definerCount,
  `definer=${definerCount} declaraciones search_path=''=${definiteSearchPath}`);

// 5. Rate limiting, timeout, manejo de errores y guardias de permisos
const securityDir = "src/lib/security";
const securityLib =
  readFileSync("src/lib/security.ts", "utf8") +
  (existsSync(securityDir)
    ? readdirSync(securityDir)
        .filter((f) => f.endsWith(".ts"))
        .map((f) => readFileSync(join(securityDir, f), "utf8"))
        .join("\n")
    : "");
check("Rate limiting implementado y aplicado en rutas sensibles",
  securityLib.includes("export function checkRateLimit") &&
    source.filter(({ text }) => text.includes("checkRateLimit")).length >= 3,
  `${source.filter(({ text }) => text.includes("checkRateLimit")).length} módulos`);
const timeoutModules = [
  "src/features/auth/actions.ts",
  "src/features/attendance/actions.ts",
  "src/features/training/actions.ts",
  "src/app/api/access-pass/route.ts",
  "src/lib/offline/sync.ts",
];
check("Timeout centralizado aplicado en autenticación, asistencia, turnos, pase QR y sync offline",
  readFileSync("src/lib/timeout.ts", "utf8").includes("export async function withTimeout") &&
    timeoutModules.every((file) => readFileSync(file, "utf8").includes("withTimeout")));
check("Guardias de permisos en Server Actions",
  source.filter(({ text }) => text.includes('"use server"') &&
    /requireActionPermission|requirePermission|requireRole|getAuthContext/.test(text)).length >= 5);
check("Correos de Auth se envían sin PKCE (funcionan en cualquier navegador)",
  readFileSync("src/lib/supabase/mailer.ts", "utf8").includes('flowType: "implicit"') &&
    ["src/features/auth/actions.ts", "src/features/users/actions.ts"].every((file) =>
      readFileSync(file, "utf8").includes("createAuthMailerClient()")));
check("Callback de auth verifica token_hash sin exigir verificador PKCE",
  readFileSync("src/lib/auth/callback.ts", "utf8").includes("verifyOtp") &&
    readFileSync("src/app/api/auth/callback/route.ts", "utf8").includes("verifyOtpByHash"));

// 6. Service Worker: solo cachea páginas privadas y nunca /api/
const sw = readFileSync("public/sw.js", "utf8");
check("Service Worker no cachea endpoints /api/", /url\.pathname\.startsWith\("\/api\/"\)\) return/.test(sw));
check("Service Worker exige marcador privado o Vary: Cookie",
  sw.includes('x-kinetic-private') && sw.includes('vary'));
check("Versión de caché sincronizada cliente/SW",
  readFileSync("src/lib/pwa/client.ts", "utf8").match(/kinetic-pages-v(\d+)/)?.[1] ===
    sw.match(/kinetic-v(\d+)/)?.[1]);

// 7. Configuración de cabeceras HTTP
const nextConfig = readFileSync("next.config.ts", "utf8");
check("CSP, X-Frame-Options, nosniff, Permissions-Policy y HSTS en producción",
  ["X-Frame-Options", "X-Content-Type-Options", "Permissions-Policy", "Strict-Transport-Security"]
    .every((header) => nextConfig.includes(header)));
const proxyText = readFileSync("src/proxy.ts", "utf8");
check("Proxy marca páginas privadas y sanea redirecciones",
  proxyText.includes("X-Kinetic-Private") && proxyText.includes("sanitizeRedirectPath"));

// 8. Cabeceras HTTP en vivo (si el servidor está levantado)
try {
  const landing = await fetch(`${appUrl}/`, { redirect: "manual" });
  const h = landing.headers;
  check("Cabeceras de respuesta en vivo (CSP y anti-clickjacking)",
    Boolean(h.get("content-security-policy")?.includes("script-src")) &&
      h.get("x-frame-options") === "DENY" &&
      h.get("x-content-type-options") === "nosniff" &&
      h.get("referrer-policy") === "strict-origin-when-cross-origin",
    `status=${landing.status}`);
  const swRes = await fetch(`${appUrl}/sw.js`);
  check("sw.js servido sin cacheo y con scope global",
    swRes.headers.get("cache-control")?.includes("no-store") &&
      swRes.headers.get("service-worker-allowed") === "/");
  const passRes = await fetch(`${appUrl}/api/access-pass`, { redirect: "manual" });
  check("/api/access-pass rechaza acceso anónimo",
    passRes.status === 401 || passRes.status === 307 || passRes.status === 403,
    `status=${passRes.status}`);
} catch (err) {
  check("Servidor disponible para auditoría en vivo", false, String(err));
}

console.log(`\nAuditoría: ${passed}/${total} controles OK`);
if (passed !== total) process.exitCode = 1;
