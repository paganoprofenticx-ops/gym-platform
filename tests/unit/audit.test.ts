import { beforeEach, describe, expect, it, vi } from "vitest";
import { createAdminClient } from "@/lib/supabase/admin";
import { logSystemAudit } from "@/lib/audit";

vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: vi.fn(),
}));

describe("registro de auditoría", () => {
  beforeEach(() => {
    vi.mocked(createAdminClient).mockReset();
  });

  it("no interrumpe el flujo si no se puede inicializar el cliente administrativo", async () => {
    vi.mocked(createAdminClient).mockImplementation(() => {
      throw new Error("Falta SUPABASE_SERVICE_ROLE_KEY");
    });
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    await expect(
      logSystemAudit({
        gymId: "11111111-1111-4111-8111-111111111111",
        actorUserId: "22222222-2222-4222-8222-222222222222",
        action: "login",
        entityType: "auth.session",
      }),
    ).resolves.toBeUndefined();
    expect(errorSpy).toHaveBeenCalledWith(
      "[audit] No se pudo registrar el evento",
      "Falta SUPABASE_SERVICE_ROLE_KEY",
    );

    errorSpy.mockRestore();
  });
});
