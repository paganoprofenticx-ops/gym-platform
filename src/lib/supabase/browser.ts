"use client";

import { createBrowserClient } from "@supabase/ssr";
import type { Database } from "@/types/database";

function env(name: "NEXT_PUBLIC_SUPABASE_URL" | "NEXT_PUBLIC_SUPABASE_ANON_KEY"): string {
  // Referencia literal: Next.js reemplaza NEXT_PUBLIC_* solo en `process.env.NOMBRE`,
  // nunca en búsquedas dinámicas `process.env[name]`.
  const value = name === "NEXT_PUBLIC_SUPABASE_URL"
    ? process.env.NEXT_PUBLIC_SUPABASE_URL
    : process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!value) throw new Error(`Variable de entorno faltante: ${name}`);
  return value;
}

let client: ReturnType<typeof createBrowserClient<Database>> | undefined;

export function createClient() {
  if (client) return client;
  client = createBrowserClient<Database>(
    env("NEXT_PUBLIC_SUPABASE_URL"),
    env("NEXT_PUBLIC_SUPABASE_ANON_KEY"),
  );
  return client;
}
