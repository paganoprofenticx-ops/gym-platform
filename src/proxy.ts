import { NextResponse, type NextRequest } from "next/server";
import { createMiddlewareClient } from "@/lib/supabase/middleware";
import { buildContentSecurityPolicy, sanitizeRedirectPath } from "@/lib/security";
import { getSupabaseUrl } from "@/lib/env";
import { getHostContext, isHostAccessAllowed, isPlatformAdminHost } from "@/lib/tenancy/host";

const PUBLIC_PATHS = [
  "/login",
  "/forgot-password",
  "/reset-password",
  "/legal",
  "/robots.txt",
  "/sitemap.xml",
  "/api/auth/callback",
  "/api/auth/hash-callback",
  "/auth/callback",
  "/api/webhooks",
  "/api/push",
  "/offline.html",
  "/sw.js",
];

/** Documentación legal y metadata pública: no dependen de sesión ni varían por cookie. */
const PUBLIC_STATIC_PATHS = ["/legal", "/robots.txt", "/sitemap.xml"];

/** Rutas que validan la sesión por su cuenta o peticiones de prefetch RSC. */
export function shouldSkipSessionCheck(
  pathname: string,
  headers: { get(name: string): string | null },
): boolean {
  return (
    pathname.startsWith("/api/") ||
    PUBLIC_STATIC_PATHS.some((path) => pathname === path || pathname.startsWith(`${path}/`)) ||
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

/**
 * `getSession()` decodifica el JWT local sin consultar GoTrue: un cookie con una
 * sesión revocada/rotada (frecuente al abrir la app en varios dispositivos o al
 * renovar tokens) sigue "autenticado" en el proxy, mientras `getAuthContext()`
 * lo rechaza y redirige a `/login`. Sin esta validación, `/login` devuelve a `/`
 * y el navegador entra en un bucle de redirecciones.
 */
export function canBounceFromLogin(
  user: { id: string } | null,
  hasAuthContext: boolean,
): boolean {
  return Boolean(user && hasAuthContext);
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
  const hostname = request.nextUrl.hostname;
  const hostContext = getHostContext(hostname);
  const hostRequiresSessionCheck =
    hostContext.kind === "tenant" || isPlatformAdminHost(hostname);
  const isPublic = PUBLIC_PATHS.some(
    (path) => pathname === path || pathname.startsWith(`${path}/`),
  );

  // Los endpoints /api/* validan la sesión en su propio handler y las peticiones
  // de prefetch no renderizan datos privados: evitar el chequeo de sesión aquí
  // quita viajes innecesarios a Supabase en segundo plano.
  const skipSessionCheck =
    shouldSkipSessionCheck(pathname, request.headers) && !hostRequiresSessionCheck;

  let user = null;
  let supabase: ReturnType<typeof createMiddlewareClient> | null = null;
  if (!skipSessionCheck) {
    supabase = createMiddlewareClient(request, response);
    // getSession() valida el JWT firmado localmente (sin HTTP a GoTrue en cada
    // navegación) y refresca el token solo si venció. La validación contra el
    // servidor de Auth se mantiene en getAuthContext() para páginas y acciones,
    // y al entrar a /login para no rebotar con una sesión huérfana.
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

  let hasHostAccess = !hostRequiresSessionCheck;
  let resolvedRole: string | null = null;
  if (user && supabase && hostRequiresSessionCheck) {
    const { data: contextRows } = await supabase.rpc("auth_context");
    const row = contextRows?.[0];
    resolvedRole = row?.role ?? null;
    if (hostContext.kind === "tenant" && row) {
      const { data: gym } = await supabase
        .from("gyms")
        .select("slug, is_active")
        .eq("id", row.gym_id)
        .maybeSingle();
      hasHostAccess = isHostAccessAllowed(hostname, resolvedRole, gym ?? null);
    } else if (isPlatformAdminHost(hostname)) {
      hasHostAccess = isHostAccessAllowed(hostname, resolvedRole, null);
    }
  }

  if (!isPublic && !skipSessionCheck && (!user || !hasHostAccess)) {
    if (pathname.startsWith("/api/")) {
      return copySecurityAndCookies(
        NextResponse.json({ error: "No encontrado" }, { status: 404 }),
        response,
        csp,
      );
    }
    const loginUrl = request.nextUrl.clone();
    loginUrl.pathname = "/login";
    loginUrl.search = "";
    const safeNext = sanitizeRedirectPath(pathname, "/");
    if (safeNext !== "/") loginUrl.searchParams.set("next", safeNext);
    return copySecurityAndCookies(NextResponse.redirect(loginUrl), response, csp);
  }

  if (user && supabase && (pathname === "/login" || pathname === "/forgot-password")) {
    const [{ data: { user: verifiedUser }, error: userError }, { data: contextRows, error: contextError }] =
      await Promise.all([supabase.auth.getUser(), supabase.rpc("auth_context")]);

    // Mismo fallback que getAuthContext() si la migración 0021 aún no se aplicó.
    const rpcMissing =
      contextError && ["42P01", "42883", "PGRST202"].includes(contextError.code ?? "");
    const hasContext = (contextRows?.length ?? 0) > 0 || Boolean(rpcMissing);

    if (
      canBounceFromLogin(
        userError ? null : verifiedUser,
        hasContext,
      ) &&
      hasHostAccess
    ) {
      const homeUrl = request.nextUrl.clone();
      homeUrl.pathname = "/";
      homeUrl.search = "";
      return copySecurityAndCookies(NextResponse.redirect(homeUrl), response, csp);
    }

    // Sesión local inválida o sin gimnasio activo: limpiamos las cookies para
    // que el formulario de login cargue en vez de rebotar indefinidamente.
    await supabase.auth.signOut({ scope: "local" }).catch(() => undefined);
    for (const cookie of request.cookies.getAll()) {
      if (cookie.name.startsWith("sb-") && cookie.name.includes("auth-token")) {
        response.cookies.delete(cookie.name);
      }
    }
  }

  return response;
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|offline.html|sw.js|robots.txt|sitemap.xml|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|webmanifest|html)$).*)",
  ],
};
