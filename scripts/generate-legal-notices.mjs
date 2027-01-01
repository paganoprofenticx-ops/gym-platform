// Genera el inventario de avisos legales y licencias de terceros a partir de
// package.json + node_modules. También puede verificar que esté al día:
//   node scripts/generate-legal-notices.mjs
//   node scripts/generate-legal-notices.mjs --check
import { existsSync, readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";

const ROOT = process.cwd();
const CHECK_ONLY = process.argv.includes("--check");
const GENERATED_HEADER = "// ARCHIVO GENERADO por scripts/generate-legal-notices.mjs — no editar a mano.\n";

const pkg = JSON.parse(readFileSync(join(ROOT, "package.json"), "utf8"));
const allDependencies = {
  ...pkg.dependencies,
  ...pkg.devDependencies,
};

const LICENSE_URLS = {
  MIT: "https://opensource.org/license/mit",
  "Apache-2.0": "https://www.apache.org/licenses/LICENSE-2.0",
  ISC: "https://opensource.org/license/isc-license-txt",
  "MPL-2.0": "https://www.mozilla.org/en-US/MPL/2.0/",
  "OFL-1.1": "https://openfontlicense.org/open-font-license-official-text/",
  "CC0-1.0": "https://creativecommons.org/publicdomain/zero/1.0/",
  BSD: "https://opensource.org/license/bsd-3-clause",
};

function readModuleLicense(name) {
  const file = join(ROOT, "node_modules", name, "package.json");
  if (!existsSync(file)) {
    return { version: allDependencies[name], license: "NO VERIFICADA", repository: "" };
  }
  const mod = JSON.parse(readFileSync(file, "utf8"));
  const rawLicense =
    typeof mod.license === "string"
      ? mod.license
      : typeof mod.license === "object" && typeof mod.license.type === "string"
        ? mod.license.type
        : "NO VERIFICADA";
  const normalized = rawLicense.split(" OR ")[0].split(" (")[0].trim();
  const repository =
    typeof mod.repository === "string"
      ? mod.repository
      : typeof mod.repository?.url === "string"
        ? mod.repository.url
        : mod.homepage ?? "";
  return { version: mod.version ?? allDependencies[name], license: normalized, repository };
}

const packages = Object.keys(allDependencies)
  .sort((a, b) => a.localeCompare(b))
  .map((name) => {
    const info = readModuleLicense(name);
    return {
      name,
      version: info.version,
      license: info.license,
      licenseUrl: LICENSE_URLS[info.license] ?? "",
      repository: info.repository.replace(/^git\+/, "").replace(/^git:\/\//, "https://"),
      dev: Boolean(pkg.devDependencies?.[name] && !pkg.dependencies?.[name]),
    };
  });

/** Servicios y recursos externos que no son paquetes npm pero sí intervienen en el tratamiento. */
export const EXTERNAL_SERVICES = [
  {
    name: "Supabase (PostgreSQL, Auth, Storage, Edge/Functions)",
    role: "Procesador de datos personales: base de datos, autenticación, archivos privados y correos transaccionales.",
    license: "Servicio contratado (DPA de Supabase)",
    url: "https://supabase.com/legal/privacy",
  },
  {
    name: "Vercel",
    role: "Alojamiento, CDN y ejecución de la aplicación (logs de acceso, IP y User-Agent).",
    license: "Servicio contratado (DPA de Vercel)",
    url: "https://vercel.com/legal/dpa",
  },
  {
    name: "Mercado Pago / MercadoLibre",
    role: "Procesador de pagos online preexistentes (webhook firmado y consulta de pagos). Los pagos en el local no pasan por este servicio.",
    license: "Servicio contratado (Términos y Política de Privacidad de Mercado Pago)",
    url: "https://www.mercadopago.com.ar/ayuda/terminos-y-politicas_194",
  },
  {
    name: "Proveedores de Web Push (FCM/Google, APNs/Apple, Mozilla, Windows, Opera, Yandex)",
    role: "Entrega de notificaciones push a los dispositivos que subscriben voluntariamente el usuario (VAPID).",
    license: "Servicios de plataforma del dispositivo/navegador",
    url: "https://developer.mozilla.org/en-US/docs/Web/API/Push_API",
  },
  {
    name: "Google Fonts (Space Grotesk, Plus Jakarta Sans, JetBrains Mono)",
    role: "Tipografías auto-alojadas en el build mediante next/font/google; sin peticiones a Google desde el navegador.",
    license: "SIL Open Font License 1.1",
    url: "https://openfontlicense.org/open-font-license-official-text/",
  },
];

const noticeData = { packages, externalServices: EXTERNAL_SERVICES };

const tsContent =
  GENERATED_HEADER +
  "export type ThirdPartyPackage = {\n" +
  "  name: string;\n" +
  "  version: string;\n" +
  "  license: string;\n" +
  "  licenseUrl: string;\n" +
  "  repository: string;\n" +
  "  dev: boolean;\n" +
  "};\n\n" +
  "export type ExternalService = {\n" +
  "  name: string;\n" +
  "  role: string;\n" +
  "  license: string;\n" +
  "  url: string;\n" +
  "};\n\n" +
  `export const THIRD_PARTY_PACKAGES: ThirdPartyPackage[] = ${JSON.stringify(packages, null, 2)};\n\n` +
  `export const EXTERNAL_SERVICES: ExternalService[] = ${JSON.stringify(EXTERNAL_SERVICES, null, 2)};\n`;

const mdLines = [
  "# Avisos de terceros y licencias",
  "",
  "> Documento generado automáticamente con `npm run legal:notices`. Versión de `package.json`: " +
    pkg.version +
    ". No editar a mano.",
  "",
  "KINETIC es software propietario. El uso de la plataforma no concede ningún derecho sobre el código",
  "ni sobre las marcas de terceros. Se respetan las licencias de cada dependencia incluida.",
  "",
  "## Servicios externos y recursos",
  "",
  "| Servicio | Función | Marco / licencia |",
  "|---|---|---|",
  ...EXTERNAL_SERVICES.map((s) => `| ${s.name} | ${s.role} | [${s.license}](${s.url}) |`),
  "",
  "## Dependencias npm (" + packages.length + " paquetes)",
  "",
  "| Paquete | Versión | Licencia | Uso |",
  "|---|---|---|---|",
  ...packages.map(
    (p) =>
      `| ${p.name} | ${p.version} | ${p.licenseUrl ? `[${p.license}](${p.licenseUrl})` : p.license} | ${p.dev ? "Desarrollo / pruebas" : "Producción"} |`,
  ),
  "",
  "## Nota sobre licencias copyleft débiles",
  "",
  "`web-push` se distribuye bajo **MPL-2.0**: si se modificaran sus archivos fuente, esas modificaciones",
  "deben publicarse bajo MPL-2.0. KINETIC lo consume sin modificar su código, por lo que no se distribuyen",
  "fuentes modificadas. El resto de las dependencias de producción son MIT, Apache-2.0 o ISC.",
  "",
  "Las tipografías de Google Fonts se sirven bajo SIL OFL 1.1 y se empaquetan en el build",
  "(`next/font/google`), por lo que el navegador no realiza solicitudes a Google.",
  "",
].join("\n");

const mdContent = mdLines;

const tsPath = join(ROOT, "src/lib/legal/notices.generated.ts");
const mdPath = join(ROOT, "docs/legal/TERCEROS_LICENCIAS.md");

if (CHECK_ONLY) {
  const tsOk = existsSync(tsPath) && readFileSync(tsPath, "utf8") === tsContent;
  const mdOk = existsSync(mdPath) && readFileSync(mdPath, "utf8") === mdContent;
  if (!tsOk || !mdOk) {
    console.error("FALLÓ: los avisos de licencias están desactualizados. Ejecutá `npm run legal:notices`.");
    process.exitCode = 1;
  } else {
    console.log(`OK: avisos de licencias al día (${packages.length} paquetes, ${EXTERNAL_SERVICES.length} servicios).`);
  }
} else {
  mkdirSync(dirname(tsPath), { recursive: true });
  mkdirSync(dirname(mdPath), { recursive: true });
  writeFileSync(tsPath, tsContent, "utf8");
  writeFileSync(mdPath, mdContent, "utf8");
  console.log(`Generados: ${tsPath} y ${mdPath} (${packages.length} paquetes).`);
}

export { noticeData };
