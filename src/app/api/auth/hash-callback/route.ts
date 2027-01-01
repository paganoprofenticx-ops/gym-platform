import { NextResponse } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { checkRateLimit, getClientIpFromHeaders } from "@/lib/security";
import { completeAuthSignIn, parseOtpType } from "@/lib/auth/callback";

const MAX_BODY_BYTES = 8192;

const hashCallbackSchema = z.object({
  access_token: z.string().min(1),
  refresh_token: z.string().min(1),
  type: z.string().nullish(),
  next: z.string().nullish(),
});

/** Toda respuesta de autenticación debe impedir cacheo por navegador o CDN. */
function authJson(body: unknown, status: number, extraHeaders?: Record<string, string>) {
  return NextResponse.json(body, {
    status,
    headers: { "Cache-Control": "no-store", ...extraHeaders },
  });
}

/**
 * Completa el acceso cuando el correo usó la plantilla por defecto de Supabase
 * (`{{ .ConfirmationURL }}`), que devuelve `#access_token`/`#refresh_token` en
 * el fragmento de la URL (invisible para el Route Handler de /api/auth/callback).
 * El cliente envía esos tokens a este endpoint; la sesión se establece y valida
 * en el servidor con las mismas reglas de membresía y auditoría.
 */
export async function POST(request: Request) {
  const rate = checkRateLimit({
    key: `auth:hash-callback:${getClientIpFromHeaders(request.headers)}`,
    limit: 20,
    windowMs: 60_000,
  });
  if (!rate.allowed) {
    return authJson(
      { error: "Demasiados intentos" },
      429,
      { "Retry-After": String(rate.retryAfterSeconds) },
    );
  }

  const rawBody = await request.text();
  if (rawBody.length > MAX_BODY_BYTES) {
    return authJson({ error: "Payload demasiado grande" }, 413);
  }
  let body: unknown;
  try {
    body = JSON.parse(rawBody) as unknown;
  } catch {
    return authJson({ error: "Payload inválido" }, 400);
  }
  const parsed = hashCallbackSchema.safeParse(body);
  if (!parsed.success) {
    return authJson({ error: "Tokens inválidos" }, 400);
  }

  const { access_token, refresh_token, type: rawType, next } = parsed.data;
  const supabase = await createClient();
  const { error } = await supabase.auth.setSession({ access_token, refresh_token });
  if (error) {
    return authJson({ error: "El enlace de acceso es inválido o expiró" }, 401);
  }

  const type = parseOtpType(rawType);
  const result = await completeAuthSignIn({
    type,
    next,
    via: type ? `implicit_${type}` : "implicit",
  });

  if (!result.ok) {
    return authJson({ error: "not_invited" }, 403);
  }
  return authJson({ redirectTo: result.target }, 200);
}
