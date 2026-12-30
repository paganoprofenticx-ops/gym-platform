import { createClient } from "@supabase/supabase-js";
import { getSupabaseAnonKey, getSupabaseUrl } from "@/lib/env";

/**
 * Cliente anónimo sin sesión ni PKCE, exclusivo para enviar correos de Auth
 * (`resetPasswordForEmail`).
 *
 * `@supabase/ssr` fuerza `flowType: "pkce"` y guarda el `code_verifier` en las
 * cookies del navegador que ejecuta la Server Action (el del administrador).
 * Si se envía un enlace de recuperación con ese cliente, el correo contiene un
 * `?code=` que solo se puede canjear en ese mismo navegador; al abrirlo el
 * invitado en su propio dispositivo, `/api/auth/callback` falla y muestra
 * «El enlace de acceso es inválido o expiró».
 *
 * Con `flowType: "implicit"` no se envía `code_challenge`: el token se entrega
 * por `token_hash` o por fragmento `#access_token` y funciona en cualquier
 * navegador, sin depender de cookies del remitente.
 */
export function createAuthMailerClient() {
  const url = getSupabaseUrl();
  const anonKey = getSupabaseAnonKey();
  if (!url || !anonKey) {
    throw new Error("Faltan NEXT_PUBLIC_SUPABASE_URL (o SUPABASE_URL) o NEXT_PUBLIC_SUPABASE_ANON_KEY (o SUPABASE_ANON_KEY)");
  }

  return createClient(url, anonKey, {
    auth: {
      flowType: "implicit",
      autoRefreshToken: false,
      persistSession: false,
      detectSessionInUrl: false,
    },
  });
}
