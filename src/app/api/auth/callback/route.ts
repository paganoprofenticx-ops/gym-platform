import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getTrustedAppOrigin, sanitizeRedirectPath } from "@/lib/security";

export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  const trustedOrigin = getTrustedAppOrigin(origin);
  const code = searchParams.get("code");
  const type = searchParams.get("type");
  const next = searchParams.get("next");

  if (code) {
    const supabase = await createClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) {
      const safeNext = sanitizeRedirectPath(next, "/");
      const target = type === "invite" || type === "recovery" ? "/reset-password" : safeNext;
      return NextResponse.redirect(`${trustedOrigin}${target}`);
    }
  }

  return NextResponse.redirect(`${trustedOrigin}/login?error=auth`);
}
