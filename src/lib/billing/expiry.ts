/** Utilidades de vencimiento de membresías sobre fechas calendarizadas AAAA-MM-DD. */

const DAY_MS = 86_400_000;

function parseCalendarDate(value: string): number | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value.slice(0, 10));
  if (!match) return null;
  return Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
}

/** Diferencia en días entre dos fechas AAAA-MM-DD, sin conversiones de zona horaria. */
export function daysUntilDate(endDate: string, today: string): number {
  const end = parseCalendarDate(endDate);
  const start = parseCalendarDate(today);
  if (end === null || start === null) return 0;
  return Math.round((end - start) / DAY_MS);
}

/** Texto de aviso de vencimiento para mostrar al titular de la membresía. */
export function describeMembershipExpiry(
  endDate: string,
  today: string,
  formattedEndDate: string,
): string {
  const days = daysUntilDate(endDate, today);
  if (days < 0) return `Tu plan venció el ${formattedEndDate}.`;
  if (days === 0) return `Tu plan vence hoy (${formattedEndDate}).`;
  if (days === 1) return `Mañana vence tu plan (${formattedEndDate}).`;
  return `En ${days} días vence tu plan (${formattedEndDate}).`;
}

/** Texto breve para la ficha de la membresía, con o sin cuenta regresiva. */
export function describeExpiryDate(
  endDate: string,
  today: string,
  formattedEndDate: string,
  warningDays = 7,
): string {
  const days = daysUntilDate(endDate, today);
  if (days < 0) return `Venció el ${formattedEndDate}`;
  if (days === 0) return `Vence hoy (${formattedEndDate})`;
  if (days <= warningDays) {
    return `Vence en ${days} ${days === 1 ? "día" : "días"} (${formattedEndDate})`;
  }
  return `Vence el ${formattedEndDate}`;
}
