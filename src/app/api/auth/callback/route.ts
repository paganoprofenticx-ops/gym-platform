import { NextResponse } from "next/server";
import type { EmailOtpType } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";
import { getTrustedAppOrigin, sanitizeRedirectPath } from "@/lib/security";

const OTP_TYPES = new Set<EmailOtpType>([
  "signup",
  "invite",
  "magiclink",
  "recovery",
  "email_change",
  "email",
]);

export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  const trustedOrigin = getTrustedAppOrigin(origin);
  const code = searchParams.get("code");
  const tokenHash = searchParams.get("token_hash");
  const rawType = searchParams.get("type");
  const type = OTP_TYPES.has(rawType as EmailOtpType) ? (rawType as EmailOtpType) : null;
  const next = searchParams.get("next");

  if (code || (tokenHash && type)) {
    const supabase = await createClient();
    // token_hash + verifyOtp funciona en cualquier navegador/dispositivo y sin
    // verificador PKCE (necesario para invitaciones creadas desde el servidor).
    // code + exchangeCodeForSession se conserva para flujos PKCE iniciados en el browser.
    const { error } = code
      ? await supabase.auth.exchangeCodeForSession(code)
      : await supabase.auth.verifyOtp({ token_hash: tokenHash ?? "", type: type ?? "email" });
    if (!error) {
      const safeNext = sanitizeRedirectPath(next, "/");
      const target = type === "invite" || type === "recovery" ? "/reset-password" : safeNext;
      return NextResponse.redirect(`${trustedOrigin}${target}`);
    }
  }

  return NextResponse.redirect(`${trustedOrigin}/login?error=auth`);
}
