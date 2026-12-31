import { afterEach, describe, expect, it, vi } from "vitest";
import { resolveAppUrl } from "@/lib/app-url";
import { getAppUrl } from "@/lib/env";

describe("resolución de URL pública en Vercel", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("prioriza NEXT_PUBLIC_APP_URL por sobre las variables de Vercel", () => {
    vi.stubEnv("NEXT_PUBLIC_APP_URL", "https://gym-platform-omega.vercel.app");
    vi.stubEnv("APP_URL", "");
    vi.stubEnv("VERCEL_PROJECT_PRODUCTION_URL", "otro-dominio.vercel.app");
    vi.stubEnv("VERCEL_URL", "preview.vercel.app");
    expect(getAppUrl()).toBe("https://gym-platform-omega.vercel.app");
  });

  it("deriva la URL de producción de VERCEL_PROJECT_PRODUCTION_URL", () => {
    vi.stubEnv("NEXT_PUBLIC_APP_URL", "");
    vi.stubEnv("APP_URL", "");
    vi.stubEnv("VERCEL_PROJECT_PRODUCTION_URL", "gym-platform-omega.vercel.app");
    vi.stubEnv("VERCEL_URL", "gym-platform-omega-git-main.vercel.app");
    expect(getAppUrl()).toBe("https://gym-platform-omega.vercel.app");
  });

  it("deriva la URL de VERCEL_URL y normaliza protocolo y slash final", () => {
    vi.stubEnv("NEXT_PUBLIC_APP_URL", "");
    vi.stubEnv("APP_URL", "");
    vi.stubEnv("VERCEL_PROJECT_PRODUCTION_URL", "");
    vi.stubEnv("VERCEL_URL", "https://preview.vercel.app/");
    expect(getAppUrl()).toBe("https://preview.vercel.app");
  });

  it("cae a localhost fuera de un request sin variables configuradas", async () => {
    vi.stubEnv("NEXT_PUBLIC_APP_URL", "");
    vi.stubEnv("APP_URL", "");
    vi.stubEnv("VERCEL_PROJECT_PRODUCTION_URL", "");
    vi.stubEnv("VERCEL_URL", "");
    await expect(resolveAppUrl()).resolves.toBe("http://localhost:3000");
  });
});
