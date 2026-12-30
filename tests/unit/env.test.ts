import { afterEach, describe, expect, it, vi } from "vitest";
import {
  getAppUrl,
  getSupabaseAnonKey,
  getSupabaseServiceRoleKey,
  getSupabaseUrl,
} from "@/lib/env";

describe("resolución de entorno en servidor", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("acepta variables con prefijo NEXT_PUBLIC_", () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://public.supabase.co");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "public-key");
    vi.stubEnv("NEXT_PUBLIC_APP_URL", "https://app.vercel.app");
    expect(getSupabaseUrl()).toBe("https://public.supabase.co");
    expect(getSupabaseAnonKey()).toBe("public-key");
    expect(getAppUrl()).toBe("https://app.vercel.app");
  });

  it("acepta las mismas variables sin prefijo (Vercel Sensitive)", () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "");
    vi.stubEnv("NEXT_PUBLIC_APP_URL", "");
    vi.stubEnv("SUPABASE_URL", "https://plain.supabase.co");
    vi.stubEnv("SUPABASE_ANON_KEY", "plain-key");
    vi.stubEnv("APP_URL", "https://plain.vercel.app");
    expect(getSupabaseUrl()).toBe("https://plain.supabase.co");
    expect(getSupabaseAnonKey()).toBe("plain-key");
    expect(getAppUrl()).toBe("https://plain.vercel.app");
  });

  it("prioriza la variable con prefijo cuando ambas están presentes", () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://public.supabase.co");
    vi.stubEnv("SUPABASE_URL", "https://plain.supabase.co");
    expect(getSupabaseUrl()).toBe("https://public.supabase.co");
  });

  it("devuelve cadena vacía si falta la clave de servicio", () => {
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "");
    expect(getSupabaseServiceRoleKey()).toBe("");
  });
});
