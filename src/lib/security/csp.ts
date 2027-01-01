/** Construye la cabecera CSP siguiendo la guía oficial de Next.js 16 (nonce por request). */
export function buildContentSecurityPolicy(params: {
  nonce: string;
  isDev: boolean;
  supabaseOrigin?: string | null;
}): string {
  const { nonce, isDev, supabaseOrigin } = params;
  const connectSources = ["'self'", "https://*.supabase.co", "wss://*.supabase.co"];
  const mediaSources = ["'self'", "blob:", "https://*.supabase.co"];
  const imgSources = ["'self'", "blob:", "data:", "https://*.supabase.co"];

  if (supabaseOrigin) {
    connectSources.push(supabaseOrigin);
    try {
      const ws = new URL(supabaseOrigin);
      ws.protocol = ws.protocol === "https:" ? "wss:" : "ws:";
      connectSources.push(ws.origin);
    } catch {
      // Ignoramos origen inválido.
    }
    mediaSources.push(supabaseOrigin);
    imgSources.push(supabaseOrigin);
  }

  if (isDev) {
    connectSources.push("http://127.0.0.1:*", "http://localhost:*", "ws://127.0.0.1:*", "ws://localhost:*");
    mediaSources.push("http://127.0.0.1:*", "http://localhost:*");
    imgSources.push("http://127.0.0.1:*", "http://localhost:*");
  }

  const directives = [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${isDev ? " 'unsafe-eval'" : ""}`,
    // Radix UI / Recharts / Tailwind v4 usan estilos inline dinámicos para posicionamiento.
    "style-src 'self' 'unsafe-inline'",
    `img-src ${Array.from(new Set(imgSources)).join(" ")}`,
    `media-src ${Array.from(new Set(mediaSources)).join(" ")}`,
    "font-src 'self' data:",
    `connect-src ${Array.from(new Set(connectSources)).join(" ")}`,
    "worker-src 'self'",
    "manifest-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self' https://www.mercadopago.com.ar https://www.mercadopago.com",
    "frame-ancestors 'none'",
    ...(isDev ? [] : ["upgrade-insecure-requests"]),
  ];

  return directives.join("; ");
}
