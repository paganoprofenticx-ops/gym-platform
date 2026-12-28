import { NextResponse } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { completeAuthSignIn, parseOtpType } from "@/lib/auth/callback";

const hashCallbackSchema = z.object({
  access_token: z.string().min(1),
  refresh_token: z.string().min(1),
  type: z.string().nullish(),
  next: z.string().nullish(),
});

/**
 * Completa el acceso cuando el correo usó la plantilla por defecto de Supabase
 * (`{{ .ConfirmationURL }}`), que devuelve `#access_token`/`#refresh_token` en
 * el fragmento de la URL (invisible para el Route Handler de /api/auth/callback).
 * El cliente envía esos tokens a este endpoint; la sesión se establece y valida
 * en el servidor con las mismas reglas de membresía y auditoría.
 */
export async function POST(request: Request) {
  const parsed = hashCallbackSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Tokens inválidos" }, { status: 400 });
  }

  const { access_token, refresh_token, type: rawType, next } = parsed.data;
  const supabase = await createClient();
  const { error } = await supabase.auth.setSession({ access_token, refresh_token });
  if (error) {
    return NextResponse.json({ error: "El enlace de acceso es inválido o expiró" }, { status: 401 });
  }

  const type = parseOtpType(rawType);
  const result = await completeAuthSignIn({
    type,
    next,
    via: type ? `implicit_${type}` : "implicit",
  });

  if (!result.ok) {
    return NextResponse.json({ error: "not_invited" }, { status: 403 });
  }
  return NextResponse.json({ redirectTo: result.target });
}
