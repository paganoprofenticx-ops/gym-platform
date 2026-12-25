import { requirePermission } from "@/lib/auth/guards";
import { createClient } from "@/lib/supabase/server";
import { dateStringSchema } from "@/lib/validation/common";
import {
  addDays,
  todayInTimeZone,
  upcomingDates,
  weekdayOfDate,
} from "@/lib/training/schedule";
import {
  TrainingManager,
  type TrainingBookingView,
  type TrainingSlotView,
} from "@/features/training/components/training-manager";
import type { TrainingBookingStatus, TrainingModality } from "@/types/database";

export const metadata = { title: "Turnos" };
export const dynamic = "force-dynamic";

export default async function TrainingSlotsPage({
  searchParams,
}: {
  searchParams: Promise<{ fecha?: string }>;
}) {
  const context = await requirePermission("training_slots:write");
  const supabase = await createClient();
  const params = await searchParams;
  const today = todayInTimeZone();
  const parsedDate = dateStringSchema.safeParse(params.fecha);
  const agendaDate = parsedDate.success ? parsedDate.data : today;

  const [
    { data: gym },
    slotRowsRes,
    trainerRowsRes,
    planRowsRes,
    studentRowsRes,
    bookingRowsRes,
  ] = await Promise.all([
    supabase.from("gyms").select("timezone").eq("id", context.gymId).maybeSingle(),
    supabase
      .from("training_slots")
      .select(
        "id, title, modality, weekday, start_time, duration_minutes, capacity, trainer_id, plan_id, location, notes, is_active",
      )
      .order("weekday")
      .order("start_time"),
    supabase.from("trainers").select("id, first_name, last_name").order("last_name").limit(100),
    supabase.from("membership_plans").select("id, name").order("name").limit(100),
    supabase
      .from("students")
      .select("id, first_name, last_name, dni")
      .eq("status", "active")
      .order("last_name")
      .order("first_name")
      .limit(200),
    supabase
      .from("training_bookings")
      .select("id, slot_id, student_id, status")
      .eq("booking_date", agendaDate)
      .neq("status", "cancelled")
      .order("created_at")
      .limit(500),
  ]);

  const migrationMissing = [slotRowsRes, bookingRowsRes].some(
    (res) => res.error?.code === "42P01" || res.error?.code === "PGRST205",
  );
  const trainers = (trainerRowsRes.data ?? []).map((t) => ({
    id: t.id,
    name: `${t.first_name} ${t.last_name}`.trim(),
  }));
  const trainerNames = new Map(trainers.map((t) => [t.id, t.name]));
  const plans = (planRowsRes.data ?? []).map((p) => ({ id: p.id, name: p.name }));
  const planNames = new Map(plans.map((p) => [p.id, p.name]));
  const students = (studentRowsRes.data ?? []).map((s) => ({
    id: s.id,
    name: `${s.first_name} ${s.last_name}`.trim(),
    dni: s.dni,
  }));
  const studentMap = new Map(students.map((s) => [s.id, s]));

  const slots: TrainingSlotView[] = migrationMissing
    ? []
    : (slotRowsRes.data ?? []).map((slot) => ({
        id: slot.id,
        title: slot.title,
        modality: slot.modality as TrainingModality,
        weekday: slot.weekday,
        start_time: slot.start_time,
        duration_minutes: slot.duration_minutes,
        capacity: slot.capacity,
        trainer_id: slot.trainer_id,
        plan_id: slot.plan_id,
        location: slot.location,
        notes: slot.notes,
        is_active: slot.is_active,
        trainer_name: slot.trainer_id ? (trainerNames.get(slot.trainer_id) ?? null) : null,
        plan_name: slot.plan_id ? (planNames.get(slot.plan_id) ?? null) : null,
      }));

  const bookings: TrainingBookingView[] = migrationMissing
    ? []
    : (bookingRowsRes.data ?? []).map((booking) => ({
        id: booking.id,
        slot_id: booking.slot_id,
        student_id: booking.student_id,
        student_name: studentMap.get(booking.student_id)?.name ?? "Alumno",
        student_dni: studentMap.get(booking.student_id)?.dni ?? "—",
        status: booking.status as TrainingBookingStatus,
      }));

  const dates =
    weekdayOfDate(agendaDate) === weekdayOfDate(today)
      ? upcomingDates(7, gym?.timezone ?? undefined)
      : Array.from({ length: 7 }, (_, index) => addDays(agendaDate, index));

  return (
    <TrainingManager
      data={{
        slots,
        trainers,
        plans,
        students,
        agendaDate,
        dates,
        bookings,
      }}
    />
  );
}
