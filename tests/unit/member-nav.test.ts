import { describe, expect, it } from "vitest";
import { getMemberNavItems, parseMemberTab } from "@/features/member/nav";

describe("navegación del alumno", () => {
  it("reemplaza Plan por Rutinas en la barra inferior", () => {
    const items = getMemberNavItems({ hasActiveMembership: true });
    expect(items.map((item) => item.label)).toEqual([
      "Entrenar",
      "Turnos",
      "Pase",
      "Progreso",
      "Rutinas",
      "Avisos",
    ]);
    expect(items.some((item) => item.id === "membership")).toBe(false);
    expect(items.find((item) => item.id === "rutinas")?.label).toBe("Rutinas");
  });

  it("muestra Rutinas también sin membresía activa", () => {
    const items = getMemberNavItems({ hasActiveMembership: false, unread: 2 });
    expect(items.map((item) => item.id)).toEqual(["history", "rutinas", "notifications"]);
    expect(items[2]?.badge).toBe(2);
  });

  it("parsea el tab de la URL y descarta valores inválidos", () => {
    expect(parseMemberTab("membership")).toBe("membership");
    expect(parseMemberTab("rutinas")).toBe("rutinas");
    expect(parseMemberTab("desconocido")).toBeNull();
    expect(parseMemberTab(undefined)).toBeNull();
  });
});
