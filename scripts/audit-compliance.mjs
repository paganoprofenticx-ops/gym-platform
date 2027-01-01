// Auditoría verificable de cumplimiento legal (Ley 25.326/27.699, Ley 24.240,
// GDPR cuando aplica) y del SGC ISO 9001:2015. Complementa audit-security.mjs.
// Uso: node scripts/audit-compliance.mjs
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { spawnSync } from "node:child_process";

let passed = 0;
let failed = 0;

function check(name, condition, detail = "") {
  if (condition) {
    passed += 1;
    console.log(`  OK  ${name}${detail ? ` (${detail})` : ""}`);
  } else {
    failed += 1;
    console.error(`  FAIL ${name}${detail ? ` (${detail})` : ""}`);
  }
}

function read(relativePath) {
  return existsSync(relativePath) ? readFileSync(relativePath, "utf8") : "";
}

console.log("AUDITORÍA DE CUMPLIMIENTO LEGAL E ISO 9001:2015\n");

// 1. Documentación legal pública y versionada
const legalContent = read("src/lib/legal/content.ts");
check("Documentos legales versionados con LEGAL_VERSION", /export const LEGAL_VERSION = "\d{4}-\d{2}-\d{2}"/.test(legalContent));
for (const slug of ["terminos", "privacidad", "cookies", "aviso-legal", "licencias"]) {
  check(`Documento legal /legal/${slug}`, existsSync(`src/app/legal/[slug]/page.tsx`) && legalContent.includes(`slug: "${slug}"`));
}
check("Páginas /legal, layout, robots.txt y sitemap.xml",
  ["src/app/legal/page.tsx", "src/app/legal/layout.tsx", "src/app/robots.ts", "src/app/sitemap.ts"].every(existsSync));
check("Acceso público sin sesión a /legal, robots y sitemap",
  ["\"/legal\"", "\"/robots.txt\"", "\"/sitemap.xml\""].every((p) => read("src/proxy.ts").includes(p)));
check("Contacto legal resuelto desde entorno real (sin correo inventado)",
  legalContent.includes("NEXT_PUBLIC_LEGAL_CONTACT_EMAIL") && legalContent.includes("LEGAL_ENTITY_PLACEHOLDER") &&
  read(".env.example").includes("NEXT_PUBLIC_LEGAL_CONTACT_EMAIL"));
check("Pie legal accesible desde todas las áreas",
  ["src/app/(auth)/layout.tsx", "src/app/(member)/layout.tsx", "src/app/(dashboard)/layout.tsx"]
    .every((p) => read(p).includes("LegalFooter")));

// 2. Consentimiento expreso y derechos del titular
const migration = read("supabase/migrations/0025_legal_compliance.sql");
check("Migración 0025 crea legal_consents y data_subject_requests",
  migration.includes("create table if not exists public.legal_consents") &&
  migration.includes("create table if not exists public.data_subject_requests"));
check("RLS, grants y políticas por gimnasio en tablas legales",
  migration.includes("alter table public.legal_consents enable row level security") &&
  migration.includes("alter table public.data_subject_requests enable row level security") &&
  migration.includes("grant select, insert on public.legal_consents to authenticated") &&
  migration.includes("user_id = auth.uid() and gym_id = public.current_gym_id()"));
const consentTable = migration.slice(
  migration.indexOf("create table if not exists public.legal_consents"),
  migration.indexOf("create index if not exists legal_consents_user_gym_idx"),
);
check("Minimización: sin columna de IP en legal_consents",
  !/\bip(_address)?\b/i.test(consentTable) && consentTable.includes("user_agent"));
check("Aceptación registrada, banner y panel de derechos",
  ["src/features/legal/actions.ts", "src/features/legal/consent.ts", "src/features/legal/export.ts",
    "src/features/legal/components/legal-consent-banner.tsx", "src/features/legal/components/legal-consent-form.tsx",
    "src/features/legal/components/data-rights-panel.tsx"].every(existsSync));
check("Derechos ARCO y portabilidad en perfiles y auditoría",
  read("src/app/(member)/mi/perfil/page.tsx").includes("DataRightsPanel") &&
  read("src/app/(dashboard)/perfil/page.tsx").includes("DataRightsPanel") &&
  read("src/app/(dashboard)/auditoria/page.tsx").includes("data_subject_requests"));
check("Zod valida documentos y solicitudes de derechos",
  ["acceptLegalDocumentsSchema", "dataSubjectRequestSchema", "DATA_REQUEST_TYPES"]
    .every((s) => read("src/lib/validation/legal.ts").includes(s)));

// 3. Inventario de licencias y registro de tratamientos
const noticesCheck = spawnSync(process.execPath, ["scripts/generate-legal-notices.mjs", "--check"], {
  encoding: "utf8",
});
check("Avisos de terceros generados y al día", noticesCheck.status === 0, noticesCheck.stdout.trim() || noticesCheck.stderr.trim());
check("/legal/licencias publica el inventario generado",
  read("src/app/legal/[slug]/page.tsx").includes("THIRD_PARTY_PACKAGES") &&
  read("src/app/legal/[slug]/page.tsx").includes("EXTERNAL_SERVICES"));
for (const doc of [
  "docs/legal/REGISTRO_TRATAMIENTOS.md",
  "docs/legal/PLAN_RESPUESTA_BRECHAS.md",
  "docs/legal/CONFIGURACION_LEGAL.md",
  "docs/legal/TERCEROS_LICENCIAS.md",
]) {
  check(`Documento legal ${doc}`, existsSync(doc));
}
check("Plan de brechas contempla AAIP y plazo GDPR de 72 h",
  read("docs/legal/PLAN_RESPUESTA_BRECHAS.md").includes("AAIP") &&
  read("docs/legal/PLAN_RESPUESTA_BRECHAS.md").includes("72 horas"));
check("ROPA declara datos sensibles y consentimiento expreso",
  read("docs/legal/REGISTRO_TRATAMIENTOS.md").includes("Consentimiento expreso"));
check("Documentos legales describen retracto (10 días) y plazo AAIP (10 días hábiles)",
  (legalContent.match(/diez \(10\) días hábiles/g) ?? []).length >= 2);

// 4. ISO 9001:2015: documentación controlada y controles verificables
const isoDocs = [
  "00-MANUAL_CALIDAD.md",
  "01-POLITICA_Y_OBJETIVOS.md",
  "02-MATRIZ_PROCESOS.md",
  "03-CONTROL_DOCUMENTOS_Y_REGISTROS.md",
  "04-REGISTRO_RIESGOS.md",
  "05-AUDITORIA_INTERNA.md",
  "06-REVISION_DIRECCION.md",
  "07-ACCIONES_CORRECTIVAS.md",
  "08-MATRIZ_CUMPLIMIENTO_ISO9001.md",
];
for (const doc of isoDocs) {
  check(`SGC ISO 9001 ${doc}`, existsSync(join("docs/iso-9001", doc)));
}
const manual = read("docs/iso-9001/00-MANUAL_CALIDAD.md");
const matrix = read("docs/iso-9001/08-MATRIZ_CUMPLIMIENTO_ISO9001.md");
check("Manual cubre contexto, liderazgo, soporte, operación, evaluación y mejora (cláusulas 4–10)",
  ["## 2. Contexto", "## 3. Liderazgo", "## 4. Soporte", "## 5. Operación", "## 6. Evaluación", "## 7. Mejora"]
    .every((h) => manual.includes(h)));
check("Matriz de cumplimiento cubre todas las cláusulas 4–10",
  ["4", "5", "6", "7", "8", "9", "10"].every((c) =>
    new RegExp(`^\\| ${c}\\.\\d`, "m").test(matrix)));
check("Honestidad documental: distingue controles implementados de registros operativos pendientes",
  matrix.includes("Registro operativo pendiente") && matrix.includes("no sustituye"));
check("Objetivos de calidad medibles (SMART) y trazabilidad a KPIs",
  read("docs/iso-9001/01-POLITICA_Y_OBJETIVOS.md").includes("| O1 |") &&
  read("docs/iso-9001/01-POLITICA_Y_OBJETIVOS.md").includes("| O8 |"));
check("Registro de riesgos y CAPA vinculados al plan de brechas",
  read("docs/iso-9001/04-REGISTRO_RIESGOS.md").includes("R01") &&
  read("docs/iso-9001/07-ACCIONES_CORRECTIVAS.md").includes("PLAN_RESPUESTA_BRECHAS.md"));

// 5. Secuencia de migraciones y controles de seguridad
const migrations = readdirSync("supabase/migrations")
  .filter((name) => /^\d{4}_.*\.sql$/.test(name))
  .map((name) => Number(name.slice(0, 4)))
  .sort((a, b) => a - b);
const continuous = migrations.length > 0 && migrations.every((num, index) => num === index + 1);
check(`Migraciones SQL numeradas sin huecos (0001..${String(migrations.length).padStart(4, "0")})`,
  continuous, `${migrations.length} migraciones`);

const securityAudit = spawnSync(process.execPath, ["scripts/audit-security.mjs"], { encoding: "utf8" });
check("Auditoría de seguridad sin hallazgos", securityAudit.status === 0,
  securityAudit.stdout.trim().split("\n").at(-1) ?? securityAudit.stderr.trim());

const checklist = read("docs/LAUNCH_CHECKLIST.md");
check("Checklist de lanzamiento referencia 0025 y variables legales",
  checklist.includes("0025") && checklist.includes("NEXT_PUBLIC_LEGAL_CONTACT_EMAIL"));

console.log(`\nRESULTADO: ${passed} OK · ${failed} FAIL`);
if (failed > 0) process.exitCode = 1;
