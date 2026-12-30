/**
 * Resolución de variables de entorno en SERVIDOR (proxy, RSC, Server Actions y
 * Route Handlers). No importar desde Client Components.
 *
 * Vercel no permite marcar variables `NEXT_PUBLIC_*` como "Sensitive", por lo
 * que en algunos deploys se configuran sin ese prefijo. Aceptamos ambos nombres
 * para que la app funcione con cualquiera de las dos convenciones.
 */

export function getSupabaseUrl(): string {
  return (
    process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() ||
    process.env.SUPABASE_URL?.trim() ||
    ""
  );
}

export function getSupabaseAnonKey(): string {
  return (
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim() ||
    process.env.SUPABASE_ANON_KEY?.trim() ||
    ""
  );
}

export function getSupabaseServiceRoleKey(): string {
  return process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() || "";
}

export function getAppUrl(): string {
  return (
    process.env.NEXT_PUBLIC_APP_URL?.trim() ||
    process.env.APP_URL?.trim() ||
    ""
  );
}
