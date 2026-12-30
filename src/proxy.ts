import { NextResponse, type NextRequest } from "next/server";
import { createMiddlewareClient } from "@/lib/supabase/middleware";
import { buildContentSecurityPolicy, sanitizeRedirectPath } from "@/lib/security";
import { getSupabaseUrl } from "@/lib/env";

const PUBLIC_PATHS = [
  "/login",
  "/forgot-password",
  "/reset-password",
  "/api/auth/callback",
  "/api/auth/hash-callback",
  "/auth/callback",
  "/api/webhooks",
  "/api/push",
  "/offline.html",
  "/sw.js",
];

/** Rutas que validan la sesión por su cuenta o peticiones de prefetch RSC. */
export function shouldSkipSessionCheck(
  pathname: string,
  headers: { get(name: string): string | null },
): boolean {
  return (
    pathname.startsWith("/api/") ||
    headers.get("next-router-prefetch") === "1" ||
    headers.get("purpose") === "prefetch"
  );
}

function resolveSupabaseOrigin(): string | null {
  const url = getSupabaseUrl();
  if (!url) return null;
  try {
    return new URL(url).origin;
  } catch {
    return null;
  }
}

function copySecurityAndCookies(target: NextResponse, source: NextResponse, csp: string): NextResponse {
  for (const cookie of source.cookies.getAll()) {
    target.cookies.set(cookie);
  }
  target.headers.set("Content-Security-Policy", csp);
  target.headers.set("Cache-Control", "private, no-store");
  target.headers.set("Vary", "Cookie");
  return target;
}

export async function proxy(request: NextRequest) {
  const nonce = Buffer.from(crypto.randomUUID()).toString("base64");
  const isDev = process.env.NODE_ENV === "development";
  const csp = buildContentSecurityPolicy({
    nonce,
    isDev,
    supabaseOrigin: resolveSupabaseOrigin(),
  });

  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-nonce", nonce);
  requestHeaders.set("Content-Security-Policy", csp);

  const response = NextResponse.next({
    request: { headers: requestHeaders },
  });
  response.headers.set("Content-Security-Policy", csp);

  const { pathname } = request.nextUrl;
  const isPublic = PUBLIC_PATHS.some(
    (path) => pathname === path || pathname.startsWith(`${path}/`),
  );

  // Los endpoints /api/* validan la sesión en su propio handler y las peticiones
  // de prefetch no renderizan datos privados: evitar el chequeo de sesión aquí
  // quita viajes innecesarios a Supabase en segundo plano.
  const skipSessionCheck = shouldSkipSessionCheck(pathname, request.headers);

  let user = null;
  if (!skipSessionCheck) {
    const supabase = createMiddlewareClient(request, response);
    // getSession() valida el JWT firmado localmente (sin HTTP a GoTrue en cada
    // navegación) y refresca el token solo si venció. La validación contra el
    // servidor de Auth se mantiene en getAuthContext() para páginas y acciones.
    const {
      data: { session },
    } = await supabase.auth.getSession();
    user = session?.user ?? null;
  }

  // Las páginas privadas varían por sesión; el Service Worker solo las guarda
  // en caché offline cuando este header está presente (evita fuga entre usuarios).
  if (!isPublic) {
    // Next.js puede reemplazar Vary en respuestas RSC; la protección efectiva
    // es Cache-Control: private, no-store + el marcador X-Kinetic-Private.
    response.headers.set("Cache-Control", "private, no-store");
    response.headers.set("X-Kinetic-Private", "1");
  }

  // Los /api/* y los prefetch validan sesión en su propio destino; no los
  // redirigimos desde el proxy cuando omitimos el chequeo de sesión.
  if (!isPublic && !skipSessionCheck && !user) {
    const loginUrl = request.nextUrl.clone();
    loginUrl.pathname = "/login";
    loginUrl.search = "";
    const safeNext = sanitizeRedirectPath(pathname, "/");
    if (safeNext !== "/") loginUrl.searchParams.set("next", safeNext);
    return copySecurityAndCookies(NextResponse.redirect(loginUrl), response, csp);
  }

  if (user && (pathname === "/login" || pathname === "/forgot-password")) {
    const homeUrl = request.nextUrl.clone();
    homeUrl.pathname = "/";
    homeUrl.search = "";
    return copySecurityAndCookies(NextResponse.redirect(homeUrl), response, csp);
  }

  return response;
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|offline.html|sw.js|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|webmanifest|html)$).*)",
  ],
};
