/** Resumen de actividad del alumno a partir de ingresos y sesiones de entrenamiento. */

import { todayInTimeZone } from "@/lib/training/schedule";

export type ActivityEntry = { at: string; status?: string };

export type StudentProgressSummary = {
  visitsThisMonth: number;
  totalVisits: number;
  workoutSessions: number;
  streakDays: number;
  lastVisitAt: string | null;
};

/** Clave AAAA-MM-DD en la zona horaria del gimnasio, sin desplazamientos UTC. */
export function dayKeyInTimeZone(value: string | Date, timeZone: string): string {
  return todayInTimeZone(timeZone, new Date(value));
}

export function shiftCalendarDay(date: string, deltaDays: number): string {
  const [year = 1970, month = 1, day = 1] = date.split("-").map(Number);
  const utc = new Date(Date.UTC(year, month - 1, day + deltaDays));
  return utc.toISOString().slice(0, 10);
}

/** Racha de días con actividad (ingreso o sesión), tolerando que hoy aún no haya entrenado. */
export function calculateStreak(activeDays: Set<string>, today: string): number {
  let streak = 0;
  for (let offset = 0; offset < 60; offset++) {
    const key = shiftCalendarDay(today, -offset);
    if (activeDays.has(key)) {
      streak += 1;
    } else if (offset > 0) {
      break;
    }
  }
  return streak;
}

export function summarizeStudentProgress({
  attendances,
  workouts,
  today,
  timeZone,
}: {
  attendances: ActivityEntry[];
  workouts: ActivityEntry[];
  today: string;
  timeZone: string;
}): StudentProgressSummary {
  const attendanceDays = attendances.map((item) => dayKeyInTimeZone(item.at, timeZone));
  const completedWorkouts = workouts.filter((w) => w.status === "completed");
  const workoutDays = completedWorkouts.map((w) => dayKeyInTimeZone(w.at, timeZone));
  const activeDays = new Set([...attendanceDays, ...workoutDays]);
  const currentMonth = today.slice(0, 7);

  const lastVisit = attendances.reduce<string | null>(
    (latest, item) => (!latest || item.at > latest ? item.at : latest),
    null,
  );

  return {
    visitsThisMonth: attendanceDays.filter((key) => key.startsWith(currentMonth)).length,
    totalVisits: attendances.length,
    workoutSessions: completedWorkouts.length,
    streakDays: calculateStreak(activeDays, today),
    lastVisitAt: lastVisit,
  };
}
