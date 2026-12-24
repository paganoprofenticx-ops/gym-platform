import { NextResponse, type NextRequest } from "next/server";
import { createMiddlewareClient } from "@/lib/supabase/middleware";

const PUBLIC_PATHS = [
  "/login",
  "/forgot-password",
  "/reset-password",
  "/auth/callback",
  "/api/webhooks",
  "/api/push",
  "/offline.html",
  "/sw.js",
];

function redirectWithCookies(
  target: URL,
  source: NextResponse,
): NextResponse {
  const response = NextResponse.redirect(target);
  for (const cookie of source.cookies.getAll()) {
    response.cookies.set(cookie);
  }
  return response;
}

export async function proxy(request: NextRequest) {
  const response = NextResponse.next({ request });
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
    const vary = response.headers.get("vary");
    if (!vary || !/\bcookie\b/i.test(vary)) {
      response.headers.append("Vary", "Cookie");
    }
  }

  if (!isPublic && !user) {
    const loginUrl = request.nextUrl.clone();
    loginUrl.pathname = "/login";
    loginUrl.search = "";
    loginUrl.searchParams.set("next", pathname);
    return redirectWithCookies(loginUrl, response);
  }

  if (
    user &&
    (pathname === "/login" || pathname === "/forgot-password")
  ) {
    const homeUrl = request.nextUrl.clone();
    homeUrl.pathname = "/";
    homeUrl.search = "";
    return redirectWithCookies(homeUrl, response);
  }

  return response;
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|offline.html|sw.js|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|webmanifest|html)$).*)",
  ],
};
