/** Utilidades de calendario para turnos en horario de Argentina (o el del gimnasio). */

export const GYM_TIMEZONE = "America/Argentina/Buenos_Aires";

export const WEEKDAY_LABELS = [
  "Domingo",
  "Lunes",
  "Martes",
  "Miércoles",
  "Jueves",
  "Viernes",
  "Sábado",
] as const;

export const WEEKDAY_SHORT = ["Dom", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"] as const;

/** Devuelve AAAA-MM-DD en la zona horaria indicada sin depender del reloj del navegador. */
export function todayInTimeZone(timeZone = GYM_TIMEZONE, now = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);
  const year = parts.find((p) => p.type === "year")?.value ?? "1970";
  const month = parts.find((p) => p.type === "month")?.value ?? "01";
  const day = parts.find((p) => p.type === "day")?.value ?? "01";
  return `${year}-${month}-${day}`;
}

/** Suma días a una fecha AAAA-MM-DD sin conversión UTC (evita desplazamientos). */
export function addDays(dateStr: string, days: number): string {
  const [y = 1970, m = 1, d = 1] = dateStr.split("-").map(Number);
  const date = new Date(Date.UTC(y, m - 1, d + days));
  return date.toISOString().slice(0, 10);
}

/** 0=domingo ... 6=sábado, consistente con `extract(dow from date)` de PostgreSQL. */
export function weekdayOfDate(dateStr: string): number {
  const [y = 1970, m = 1, d = 1] = dateStr.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

export function upcomingDates(count = 7, timeZone = GYM_TIMEZONE, now = new Date()): string[] {
  const start = todayInTimeZone(timeZone, now);
  return Array.from({ length: count }, (_, index) => addDays(start, index));
}

export function formatBookingDate(dateStr: string): string {
  const weekday = weekdayOfDate(dateStr);
  const [, month, day] = dateStr.split("-");
  return `${WEEKDAY_SHORT[weekday]} ${Number(day)}/${Number(month)}`;
}

/** Formatea HH:MM (24 h) a una hora legible, sin conversión de zona horaria. */
export function formatSlotTime(time: string): string {
  const [hours = "00", minutes = "00"] = time.slice(0, 5).split(":");
  const h = Number(hours);
  const suffix = h >= 12 ? "PM" : "AM";
  const display = h % 12 === 0 ? 12 : h % 12;
  return `${display}:${minutes} ${suffix}`;
}

export function slotEndTime(startTime: string, durationMinutes: number): string {
  const [hours = 0, minutes = 0] = startTime.slice(0, 5).split(":").map(Number);
  const total = hours * 60 + minutes + durationMinutes;
  const endHours = Math.floor(total / 60) % 24;
  const endMinutes = total % 60;
  return `${String(endHours).padStart(2, "0")}:${String(endMinutes).padStart(2, "0")}`;
}

export function currentTimeInTimeZone(timeZone = GYM_TIMEZONE, now = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone,
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(now);
  const hour = parts.find((p) => p.type === "hour")?.value ?? "00";
  const minute = parts.find((p) => p.type === "minute")?.value ?? "00";
  return `${hour === "24" ? "00" : hour}:${minute}`;
}
