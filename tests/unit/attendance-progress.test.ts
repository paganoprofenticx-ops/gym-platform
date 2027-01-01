import { describe, expect, it } from "vitest";
import {
  calculateStreak,
  dayKeyInTimeZone,
  summarizeStudentProgress,
} from "@/lib/attendance/progress";

const TZ = "America/Argentina/Buenos_Aires";

describe("progreso a partir de ingresos y sesiones", () => {
  it("agrupa los días en la zona horaria del gimnasio", () => {
    // 02:00 UTC del 8/1 son las 23:00 del 7/1 en Buenos Aires (UTC-3).
    expect(dayKeyInTimeZone("2027-01-08T02:00:00.000Z", TZ)).toBe("2027-01-07");
    expect(dayKeyInTimeZone("2027-01-10T15:00:00.000Z", TZ)).toBe("2027-01-10");
  });

  it("calcula la racha combinando ingresos y sesiones, tolerando hoy sin actividad", () => {
    expect(
      calculateStreak(new Set(["2027-01-08", "2027-01-09"]), "2027-01-10"),
    ).toBe(2);
    expect(
      calculateStreak(new Set(["2027-01-10", "2027-01-09", "2027-01-08"]), "2027-01-10"),
    ).toBe(3);
    expect(calculateStreak(new Set(["2027-01-01"]), "2027-01-10")).toBe(0);
  });

  it("resume visitas del mes, sesiones completadas y último ingreso", () => {
    const summary = summarizeStudentProgress({
      attendances: [
        { at: "2027-01-08T15:00:00.000Z" },
        { at: "2027-01-10T15:00:00.000Z" },
        { at: "2026-12-30T15:00:00.000Z" },
      ],
      workouts: [
        { at: "2027-01-09T15:00:00.000Z", status: "completed" },
        { at: "2027-01-10T16:00:00.000Z", status: "in_progress" },
      ],
      today: "2027-01-10",
      timeZone: TZ,
    });

    expect(summary).toEqual({
      visitsThisMonth: 2,
      totalVisits: 3,
      workoutSessions: 1,
      streakDays: 3,
      lastVisitAt: "2027-01-10T15:00:00.000Z",
    });
  });
});
