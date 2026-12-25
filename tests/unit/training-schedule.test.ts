import { describe, expect, it } from "vitest";
import {
  addDays,
  currentTimeInTimeZone,
  formatBookingDate,
  formatSlotTime,
  slotEndTime,
  todayInTimeZone,
  upcomingDates,
  weekdayOfDate,
} from "@/lib/training/schedule";

describe("calendario de turnos", () => {
  it("calcula días sin desplazarse por zonas horarias", () => {
    expect(addDays("2026-12-25", 1)).toBe("2026-12-26");
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2026-03-01", -1)).toBe("2026-02-28");
    expect(upcomingDates(3, "America/Argentina/Buenos_Aires", new Date("2026-12-25T03:30:00Z"))).toEqual([
      "2026-12-25",
      "2026-12-26",
      "2026-12-27",
    ]);
    expect(todayInTimeZone("America/Argentina/Buenos_Aires", new Date("2026-12-25T02:30:00Z"))).toBe(
      "2026-12-24",
    );
  });

  it("usa domingo=0 ... sábado=6 igual que PostgreSQL extract(dow)", () => {
    expect(weekdayOfDate("2026-12-27")).toBe(0);
    expect(weekdayOfDate("2026-12-28")).toBe(1);
    expect(weekdayOfDate("2026-12-25")).toBe(5);
    expect(formatBookingDate("2026-12-25")).toBe("Vie 25/12");
  });

  it("formatea horarios y calcula el fin del turno", () => {
    expect(formatSlotTime("18:30:00")).toBe("6:30 PM");
    expect(formatSlotTime("09:00")).toBe("9:00 AM");
    expect(formatSlotTime("12:00")).toBe("12:00 PM");
    expect(slotEndTime("18:30", 45)).toBe("19:15");
    expect(slotEndTime("23:30", 60)).toBe("00:30");
    expect(currentTimeInTimeZone("America/Argentina/Buenos_Aires", new Date("2026-12-25T03:30:00Z"))).toBe(
      "00:30",
    );
  });
});
