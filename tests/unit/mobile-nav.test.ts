import { describe, expect, it } from "vitest";
import { getQuickNavItems } from "@/features/dashboard/components/mobile-nav";
import { getDashboardNavItems } from "@/features/dashboard/components/nav";

describe("accesos rápidos de la barra inferior móvil", () => {
  it("prioriza escáner QR, rutinas y ejercicios para admin y entrenador", () => {
    expect(getQuickNavItems("admin").map((item) => item.href)).toEqual([
      "/asistencia",
      "/rutinas",
      "/ejercicios",
      "/membresias",
    ]);
    expect(getQuickNavItems("trainer").map((item) => item.href)).toEqual([
      "/asistencia",
      "/rutinas",
      "/ejercicios",
      "/turnos",
    ]);
  });

  it("da acceso rápido a sedes al super administrador", () => {
    expect(getQuickNavItems("super_admin").map((item) => item.href)).toEqual([
      "/asistencia",
      "/alumnos",
      "/membresias",
      "/gimnasios",
    ]);
  });

  it("usa etiquetas cortas sin perder el nombre completo accesible", () => {
    const qr = getQuickNavItems("admin").find((item) => item.href === "/asistencia");
    expect(qr?.label).toBe("Asistencia");
    expect(qr?.fullLabel).toBe("Asistencia QR");
  });

  it("solo expone destinos permitidos para cada rol", () => {
    for (const role of ["super_admin", "admin", "trainer", "student"] as const) {
      const allowed = new Set(getDashboardNavItems(role).map((item) => item.href));
      for (const item of getQuickNavItems(role)) {
        expect(allowed.has(item.href)).toBe(true);
      }
    }
  });
});
