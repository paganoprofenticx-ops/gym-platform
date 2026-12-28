import { NextResponse, type NextRequest } from "next/server";
import { createMiddlewareClient } from "@/lib/supabase/middleware";
import { buildContentSecurityPolicy, sanitizeRedirectPath } from "@/lib/security";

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

function resolveSupabaseOrigin(): string | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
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

  const supabase = createMiddlewareClient(request, response);

  // getUser() valida y refresca el token con Supabase en cada navegación.
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const { pathname } = request.nextUrl;
  const isPublic = PUBLIC_PATHS.some(
    (path) => pathname === path || pathname.startsWith(`${path}/`),
  );

  // Las páginas privadas varían por sesión; el Service Worker solo las guarda
  // en caché offline cuando este header está presente (evita fuga entre usuarios).
  if (!isPublic) {
    // Next.js puede reemplazar Vary en respuestas RSC; la protección efectiva
    // es Cache-Control: private, no-store + el marcador X-Kinetic-Private.
    response.headers.set("Cache-Control", "private, no-store");
    response.headers.set("X-Kinetic-Private", "1");
  }

  if (!isPublic && !user) {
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
