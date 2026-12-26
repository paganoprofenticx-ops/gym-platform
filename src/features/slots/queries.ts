import { createClient } from "@/lib/supabase/server";
import type { TrainingBookingStatus, TrainingModality } from "@/types/database";

const TZ = "America/Argentina/Buenos_Aires";

/** Devuelve YYYY-MM-DD en zona horaria Argentina. */
export function localDateString(date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    timeZone: TZ,
  }).format(date);
}

/** ISO weekday 1 (Lunes) .. 7 (Domingo) para una fecha YYYY-MM-DD. */
export function isoWeekday(dateStr: string): number {
  const [y, m, d] = dateStr.split("-").map(Number);
  const dt = new Date(Date.UTC(y ?? 2026, (m ?? 1) - 1, d ?? 1, 12, 0, 0));
  const day = dt.getUTCDay();
  return day === 0 ? 7 : day;
}

export function upcomingWeekDates(): { date: string; weekday: number; label: string }[] {
  const now = new Date();
  const fmt = new Intl.DateTimeFormat("es-AR", {
    weekday: "short",
    day: "2-digit",
    month: "short",
    timeZone: TZ,
  });
  const days: { date: string; weekday: number; label: string }[] = [];
  for (let offset = 0; offset < 7; offset++) {
    const d = new Date(now.getTime() + offset * 86_400_000);
    const date = localDateString(d);
    days.push({
      date,
      weekday: isoWeekday(date),
      label: offset === 0 ? `Hoy · ${fmt.format(d)}` : fmt.format(d),
    });
  }
  return days;
}

export type StaffSlotItem = {
  id: string;
  title: string;
  modality: TrainingModality;
  weekday: number;
  start_time: string;
  duration_minutes: number;
  capacity: number;
  trainer_id: string | null;
  trainer_name: string | null;
  plan_id: string | null;
  plan_name: string | null;
  location: string | null;
  notes: string | null;
  is_active: boolean;
};

export type StaffBookingItem = {
  id: string;
  slot_id: string;
  student_id: string;
  student_name: string;
  student_dni: string;
  booking_date: string;
  status: TrainingBookingStatus;
};

export type StaffSlotsData = {
  migrationPending: boolean;
  slots: StaffSlotItem[];
  bookings: StaffBookingItem[];
  trainers: { id: string; name: string }[];
  plans: { id: string; name: string }[];
  students: { id: string; name: string; dni: string }[];
};

export async function getStaffSlotsData(gymId: string): Promise<StaffSlotsData> {
  const supabase = await createClient();
  const week = upcomingWeekDates();
  const fromDate = week[0]!.date;
  const toDate = week[week.length - 1]!.date;

  const [slotsRes, bookingsRes, trainersRes, plansRes, studentsRes] = await Promise.all([
    supabase
      .from("training_slots")
      .select("*")
      .eq("gym_id", gymId)
      .order("weekday")
      .order("start_time"),
    supabase
      .from("training_bookings")
      .select("id, slot_id, student_id, booking_date, status")
      .eq("gym_id", gymId)
      .gte("booking_date", fromDate)
      .lte("booking_date", toDate)
      .in("status", ["booked", "attended"]),
    supabase
      .from("trainers")
      .select("id, first_name, last_name")
      .eq("gym_id", gymId)
      .eq("status", "active")
      .order("last_name"),
    supabase
      .from("membership_plans")
      .select("id, name")
      .eq("gym_id", gymId)
      .eq("is_active", true)
      .order("name"),
    supabase
      .from("students")
      .select("id, first_name, last_name, dni")
      .eq("gym_id", gymId)
      .eq("status", "active")
      .order("last_name")
      .order("first_name")
      .limit(200),
  ]);

  const migrationPending =
    slotsRes.error?.code === "42P01" ||
    slotsRes.error?.code === "PGRST205" ||
    bookingsRes.error?.code === "42P01" ||
    bookingsRes.error?.code === "PGRST205";

  const trainers = (trainersRes.data ?? []).map((t) => ({
    id: t.id,
    name: `${t.first_name} ${t.last_name}`.trim(),
  }));
  const trainerMap = new Map(trainers.map((t) => [t.id, t.name]));

  const plans = (plansRes.data ?? []).map((p) => ({ id: p.id, name: p.name }));
  const planMap = new Map(plans.map((p) => [p.id, p.name]));

  const students = (studentsRes.data ?? []).map((s) => ({
    id: s.id,
    name: `${s.first_name} ${s.last_name}`.trim(),
    dni: s.dni,
  }));
  const studentMap = new Map(students.map((s) => [s.id, s]));

  if (migrationPending) {
    return { migrationPending: true, slots: [], bookings: [], trainers, plans, students };
  }

  return {
    migrationPending: false,
    slots: (slotsRes.data ?? []).map((row) => ({
      id: row.id,
      title: row.title,
      modality: row.modality,
      weekday: row.weekday,
      start_time: row.start_time.slice(0, 5),
      duration_minutes: row.duration_minutes,
      capacity: row.capacity,
      trainer_id: row.trainer_id,
      trainer_name: row.trainer_id ? (trainerMap.get(row.trainer_id) ?? null) : null,
      plan_id: row.plan_id,
      plan_name: row.plan_id ? (planMap.get(row.plan_id) ?? null) : null,
      location: row.location,
      notes: row.notes,
      is_active: row.is_active,
    })),
    bookings: (bookingsRes.data ?? []).map((b) => {
      const student = studentMap.get(b.student_id);
      return {
        id: b.id,
        slot_id: b.slot_id,
        student_id: b.student_id,
        student_name: student?.name ?? "Alumno",
        student_dni: student?.dni ?? "—",
        booking_date: b.booking_date,
        status: b.status,
      };
    }),
    trainers,
    plans,
    students,
  };
}

export type MemberSlotOption = {
  id: string;
  title: string;
  modality: TrainingModality;
  weekday: number;
  start_time: string;
  duration_minutes: number;
  capacity: number;
  trainer_name: string | null;
  location: string | null;
  notes: string | null;
};

export type MemberBookingItem = {
  id: string;
  slot_id: string;
  booking_date: string;
  status: TrainingBookingStatus;
};

export type MemberSlotsPayload = {
  migrationPending: boolean;
  days: { date: string; weekday: number; label: string }[];
  slots: MemberSlotOption[];
  availability: Record<string, number>; // `${slot_id}:${booking_date}` -> reserved count
  myBookings: MemberBookingItem[];
};

export async function getMemberSlotsData(
  gymId: string,
  studentId: string | null,
): Promise<MemberSlotsPayload> {
  const days = upcomingWeekDates();
  const fromDate = days[0]!.date;
  const toDate = days[days.length - 1]!.date;
  const supabase = await createClient();

  const [slotsRes, availRes, trainersRes, myBookingsRes] = await Promise.all([
    supabase
      .from("training_slots")
      .select("id, title, modality, weekday, start_time, duration_minutes, capacity, trainer_id, location, notes")
      .eq("gym_id", gymId)
      .eq("is_active", true)
      .order("weekday")
      .order("start_time"),
    supabase.rpc("training_slots_availability", {
      p_from_date: fromDate,
      p_to_date: toDate,
    }),
    supabase.from("trainers").select("id, first_name, last_name").eq("gym_id", gymId),
    studentId
      ? supabase
          .from("training_bookings")
          .select("id, slot_id, booking_date, status")
          .eq("gym_id", gymId)
          .eq("student_id", studentId)
          .gte("booking_date", fromDate)
          .lte("booking_date", toDate)
          .in("status", ["booked", "attended"])
      : Promise.resolve({ data: [], error: null }),
  ]);

  const migrationPending =
    slotsRes.error?.code === "42P01" ||
    slotsRes.error?.code === "PGRST205" ||
    availRes.error?.code === "PGRST202";

  if (migrationPending) {
    return { migrationPending: true, days, slots: [], availability: {}, myBookings: [] };
  }

  const trainerMap = new Map(
    (trainersRes.data ?? []).map((t) => [t.id, `${t.first_name} ${t.last_name}`.trim()]),
  );
  const availability: Record<string, number> = {};
  for (const row of availRes.data ?? []) {
    availability[`${row.slot_id}:${row.booking_date}`] = Number(row.reserved ?? 0);
  }

  return {
    migrationPending: false,
    days,
    slots: (slotsRes.data ?? []).map((s) => ({
      id: s.id,
      title: s.title,
      modality: s.modality,
      weekday: s.weekday,
      start_time: s.start_time.slice(0, 5),
      duration_minutes: s.duration_minutes,
      capacity: s.capacity,
      trainer_name: s.trainer_id ? (trainerMap.get(s.trainer_id) ?? null) : null,
      location: s.location,
      notes: s.notes,
    })),
    availability,
    myBookings: (myBookingsRes.data ?? []).map((b) => ({
      id: b.id,
      slot_id: b.slot_id,
      booking_date: b.booking_date,
      status: b.status,
    })),
  };
}
