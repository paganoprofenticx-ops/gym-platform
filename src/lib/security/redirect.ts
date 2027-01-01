const CONTROL_CHARS = /[\u0000-\u001f\u007f]/;

/** Permite solo rutas relativas internas seguras (ej. `/mi`, `/panel?tab=1`). */
export function sanitizeRedirectPath(raw: string | null | undefined, fallback = "/"): string {
  if (!raw || typeof raw !== "string") return fallback;
  const trimmed = raw.trim();
  if (!trimmed.startsWith("/") || trimmed.startsWith("//")) return fallback;
  if (trimmed.includes("\\") || CONTROL_CHARS.test(trimmed)) return fallback;

  try {
    const parsed = new URL(trimmed, "http://kinetic.local");
    if (parsed.origin !== "http://kinetic.local") return fallback;
    return `${parsed.pathname}${parsed.search}${parsed.hash}`;
  } catch {
    return fallback;
  }
}
