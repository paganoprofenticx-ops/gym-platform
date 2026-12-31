/**
 * Resuelve la URL pública de la app en SERVIDOR (Server Actions / Route Handlers)
 * para construir links de Auth y de checkout.
 *
 * Prioridad: variable configurada (NEXT_PUBLIC_APP_URL / APP_URL) → dominio de
 * Vercel → origin del request actual → localhost para desarrollo local.
 * Así los correos de invitación y recuperación apuntan siempre al deploy real
 * aunque no se haya configurado `NEXT_PUBLIC_APP_URL`.
 */

import { headers } from "next/headers";
import { getAppUrl } from "@/lib/env";

const LOCAL_APP_URL = "http://localhost:3000";
const SAFE_HOST = /^[a-z0-9.-]+(:\d+)?$/i;

export async function resolveAppUrl(): Promise<string> {
  const configured = getAppUrl();
  if (configured) return configured.replace(/\/+$/, "");

  try {
    const requestHeaders = await headers();
    const host = (requestHeaders.get("x-forwarded-host") || requestHeaders.get("host") || "")
      .split(",")[0]
      ?.trim();
    if (host && SAFE_HOST.test(host)) {
      const proto = (
        requestHeaders.get("x-forwarded-proto") ||
        (/^(localhost|127\.0\.0\.1)(:|$)/i.test(host) ? "http" : "https")
      )
        .split(",")[0]
        ?.trim();
      return `${proto === "http" ? "http" : "https"}://${host}`;
    }
  } catch {
    // Fuera de un contexto de request (scripts o tests) caemos al default local.
  }

  return LOCAL_APP_URL;
}
