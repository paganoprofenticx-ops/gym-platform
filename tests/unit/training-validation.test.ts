import { describe, expect, it } from "vitest";
import { bookTrainingSlotSchema, saveTrainingSlotSchema } from "@/lib/validation/training";

describe("validación de turnos", () => {
  it("acepta un horario válido con cupo y duración dentro de límites", () => {
    const result = saveTrainingSlotSchema.safeParse({
      title: "Funcional grupo A",
      modality: "group",
      weekday: 1,
      start_time: "18:30",
      duration_minutes: 60,
      capacity: 8,
      is_active: true,
    });
    expect(result.success).toBe(true);
  });

  it("rechaza cupos, horarios y días fuera de rango", () => {
    expect(
      saveTrainingSlotSchema.safeParse({
        title: "Turno",
        modality: "group",
        weekday: 7,
        start_time: "25:00",
        duration_minutes: 5,
        capacity: 0,
      }).success,
    ).toBe(false);
  });

  it("valida fecha AAAA-MM-DD y UUID al reservar", () => {
    expect(
      bookTrainingSlotSchema.safeParse({
        slotId: "11111111-1111-4111-8111-111111111111",
        bookingDate: "2026-12-25",
      }).success,
    ).toBe(true);
    expect(
      bookTrainingSlotSchema.safeParse({
        slotId: "no-uuid",
        bookingDate: "25/12/2026",
      }).success,
    ).toBe(false);
  });
});
