"use client";

import { useEffect } from "react";
import { toast } from "sonner";

/**
 * Soporta las plantillas por defecto de Supabase (`{{ .ConfirmationURL }}`),
 * que entregan `#access_token` y `#refresh_token` en el fragmento de la URL.
 * El fragmento nunca llega al servidor, así que este componente lo reenvía a
 * /api/auth/hash-callback para que la sesión se establezca y valide server-side.
 */
export function AuthHashHandler() {
  useEffect(() => {
    const fragment = new URLSearchParams(window.location.hash.replace(/^#/, ""));
    const accessToken = fragment.get("access_token");
    const refreshToken = fragment.get("refresh_token");
    if (!accessToken || !refreshToken) return;

    const search = new URLSearchParams(window.location.search);
    const type = fragment.get("type") ?? search.get("type");
    const next = search.get("next");

    // Limpiamos el fragmento y el aviso de error antes de procesar los tokens.
    window.history.replaceState(null, "", window.location.pathname);
    window.dispatchEvent(new CustomEvent("kinetic:auth-hash-detected"));

    void (async () => {
      try {
        const response = await fetch("/api/auth/hash-callback", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            access_token: accessToken,
            refresh_token: refreshToken,
            type,
            next,
          }),
        });
        const data = (await response.json().catch(() => ({}))) as { redirectTo?: string };
        if (!response.ok || !data.redirectTo) {
          toast.error("El enlace de acceso es inválido o expiró. Pedile al administrador que te reenvíe la invitación.");
          return;
        }
        window.location.assign(data.redirectTo);
      } catch {
        toast.error("No se pudo validar el enlace de acceso. Reintentá o pedí una nueva invitación.");
      }
    })();
  }, []);

  return null;
}
