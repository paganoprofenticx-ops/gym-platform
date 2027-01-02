import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { checkRateLimit, getClientIpFromHeaders, getTrustedAppOrigin } from "@/lib/security";
import {
  completeAuthSignIn,
  hasExplicitAuthError,
  parseOtpType,
  verifyOtpByHash,
} from "@/lib/auth/callback";

export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  const trustedOrigin = getTrustedAppOrigin(origin, request.headers.get("host"));
  const code = searchParams.get("code");
  const tokenHash = searchParams.get("token_hash");
  const type = parseOtpType(searchParams.get("type"));
  const next = searchParams.get("next");
  // GoTrue puede redirigir aquí con `?error=otp_expired&error_code=...` tras un
  // reenvío; en ese caso no hay `code`/`token_hash` y el manejador de fragmento
  // del layout de auth se encarga del flujo `#access_token` si correspondiera.
  const explicitError = hasExplicitAuthError(searchParams);

  if (code || tokenHash) {
    const rate = checkRateLimit({
      key: `auth:callback:${getClientIpFromHeaders(request.headers)}`,
      limit: 30,
      windowMs: 60_000,
    });
    if (!rate.allowed) {
      return NextResponse.json(
        { error: "Demasiados intentos" },
        { status: 429, headers: { "Cache-Control": "no-store", "Retry-After": String(rate.retryAfterSeconds) } },
      );
    }
  }

  const fail = (reason: "auth" | "not_invited") =>
    NextResponse.redirect(
      `${trustedOrigin}/login?error=${reason}${explicitError ? "&reason=expired" : ""}`,
      { headers: { "Cache-Control": "no-store" } },
    );

  if (code || tokenHash) {
    const supabase = await createClient();
    let verifiedUserId: string | null = null;
    let via = "otp";

    if (code) {
      // PKCE iniciado en el navegador (OAuth o flujos con verificador disponible).
      const { data, error } = await supabase.auth.exchangeCodeForSession(code);
      if (!error && data.user) {
        verifiedUserId = data.user.id;
        via = "oauth_or_pkce";
      }
    }

    // token_hash + verifyOtp funciona en cualquier navegador/dispositivo y sin
    // verificador PKCE (necesario para invitaciones y recuperaciones creadas en el servidor).
    if (!verifiedUserId && (tokenHash || code)) {
      const result = await verifyOtpByHash(supabase, tokenHash ?? code!, type);
      if (!result.error && result.data?.user) {
        verifiedUserId = result.data.user.id;
        via = result.matchedType ? `otp_${result.matchedType}` : "otp";
      }
    }

    if (verifiedUserId) {
      const result = await completeAuthSignIn({ type, next, via, userId: verifiedUserId });
      if (result.ok) {
        return NextResponse.redirect(`${trustedOrigin}${result.target}`, {
          headers: { "Cache-Control": "no-store" },
        });
      }
      return fail(result.reason);
    }
  }

  // Si el correo usó la plantilla por defecto de Supabase, los tokens llegan en
  // el fragmento `#access_token` (el servidor no lo recibe). El manejador cliente
  // en el layout de auth los reenvía a /api/auth/hash-callback.
  return fail("auth");
}
