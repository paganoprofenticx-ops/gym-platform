import { createClient } from "@/lib/supabase/server";
import { requireRole } from "@/lib/auth/guards";
import { getMemberIdentity } from "@/features/member/identity";
import { getVapidPublicKey, isPushConfigured } from "@/lib/push/config";
import { addDays, todayInTimeZone } from "@/lib/training/schedule";
import type {
  EntityStatus,
  ExecutionType,
  MediaType,
  MembershipStatus,
  NotificationType,
  TrainingBookingStatus,
  TrainingModality,
  WorkoutStatus,
} from "@/types/database";

export type MemberRoutineExercise = {
  id: string;
  position: number;
  sets: number;
  reps_target: string | null;
  weight_target: number | null;
  rest_seconds: number;
  execution_type: ExecutionType;
  notes: string | null;
  exercise_id: string;
  exercise_name: string;
  primary_muscle: string | null;
  media_path: string | null;
  media_type: MediaType | null;
};

export type MemberRoutineDay = {
  id: string;
  name: string;
  day_order: number;
  weekday: number | null;
  muscle_focus: string | null;
  exercises: MemberRoutineExercise[];
};

type EmbeddedExercise = {
  id: string;
  name: string;
  primary_muscle: string | null;
  media_path: string | null;
  media_type: MediaType | null;
};

type EmbeddedRoutineExercise = {
  id: string;
  position: number;
  sets: number;
  reps_target: string | null;
  weight_target: number | null;
  rest_seconds: number;
  execution_type: ExecutionType;
  notes: string | null;
  exercise_id: string;
  exercises: EmbeddedExercise | null;
};

type EmbeddedRoutineDay = {
  id: string;
  name: string;
  day_order: number;
  weekday: number | null;
  muscle_focus: string | null;
  routine_exercises: EmbeddedRoutineExercise[] | null;
};

type EmbeddedRoutine = {
  id: string;
  name: string;
  goal: string | null;
  version: number;
  published_at: string | null;
  start_date: string | null;
  end_date: string | null;
  routine_days: EmbeddedRoutineDay[] | null;
};

type EmbeddedSession = {
  id: string;
  status: WorkoutStatus;
  started_at: string;
  finished_at: string | null;
  routine_id: string | null;
  notes: string | null;
  workout_exercises: {
    id: string;
    workout_sets: { reps_done: number | null; weight: number | null; completed: boolean }[] | null;
  }[] | null;
};

export type MemberHomeData = {
  gymId: string;
  userId: string;
  displayName: string;
  student: { id: string; first_name: string; last_name: string; status: EntityStatus } | null;
  routine: {
    id: string;
    name: string;
    goal: string | null;
    version: number;
    published_at: string | null;
    start_date: string | null;
    end_date: string | null;
    days: MemberRoutineDay[];
  } | null;
  exercises: EmbeddedExercise[];
  membership: {
    id: string;
    plan_name: string;
    start_date: string;
    end_date: string;
    status: MembershipStatus;
  } | null;
  plans: {
    id: string;
    name: string;
    description: string | null;
    price: number;
    duration_days: number;
    benefits: string[];
  }[];
  payments: {
    id: string;
    amount: number;
    paid_at: string;
    status: string;
    provider: string | null;
    method: string;
  }[];
  pushPublicKey: string | null;
  pushEnabled: boolean;
  sessions: {
    id: string;
    status: WorkoutStatus;
    started_at: string;
    finished_at: string | null;
    routine_id: string | null;
    notes: string | null;
    completed_sets: number;
    total_sets: number;
    volume_kg: number;
    exercise_count: number;
  }[];
  attendances: {
    id: string;
    checked_in_at: string;
    method: "qr" | "manual";
    status: "granted" | "warning";
  }[];
  measurements: {
    id: string;
    measured_at: string;
    weight: number | null;
    height_cm: number | null;
    body_fat_pct: number | null;
    waist_cm: number | null;
    notes: string | null;
  }[];
  notifications: {
    id: string;
    type: NotificationType;
    title: string;
    body: string | null;
    read_at: string | null;
    created_at: string;
  }[];
  training: {
    gymTimezone: string;
    slots: {
      id: string;
      title: string;
      modality: TrainingModality;
      weekday: number;
      start_time: string;
      duration_minutes: number;
      capacity: number;
      trainer_name: string | null;
      plan_name: string | null;
      location: string | null;
      notes: string | null;
    }[];
    bookings: {
      id: string;
      slot_id: string;
      booking_date: string;
      status: TrainingBookingStatus;
    }[];
    availability: {
      slot_id: string;
      booking_date: string;
      reserved: number;
    }[];
  };
};

const ROUTINE_SELECT =
  "id, name, goal, version, published_at, start_date, end_date, " +
  "routine_days(id, name, day_order, weekday, muscle_focus, " +
  "routine_exercises(id, position, sets, reps_target, weight_target, rest_seconds, " +
  "execution_type, notes, exercise_id, exercises(id, name, primary_muscle, media_path, media_type)))";

const SESSION_SELECT =
  "id, status, started_at, finished_at, routine_id, notes, " +
  "workout_exercises(id, workout_sets(reps_done, weight, completed))";

/**
 * Todas las consultas del espacio del alumno son independientes y se lanzan en
 * una única ola paralela (las relaciones se resuelven con joins embebidos de
 * PostgREST), en vez de las 5 olas secuenciales originales.
 */
export async function getMemberHomeData(): Promise<MemberHomeData> {
  const context = await requireRole("student");
  const supabase = await createClient();
  const todayStr = todayInTimeZone();

  const [
    identity,
    routineRes,
    { data: exerciseRows },
    { data: membershipRow },
    { data: allPlanRows },
    { data: paymentRows },
    sessionRes,
    { data: attendanceRows },
    { data: measurementRows },
    { data: notificationRows },
    { data: pushRows },
    { data: gymRow },
    slotRowsRes,
    trainerRowsRes,
    bookingRowsRes,
    availabilityRes,
  ] = await Promise.all([
    // `cache()` comparte el resultado con `(member)/layout.tsx` dentro del request.
    getMemberIdentity(context.userId, context.gymId, context.email),
    supabase
      .from("routines")
      .select(ROUTINE_SELECT)
      .eq("status", "published")
      .order("published_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
    supabase
      .from("exercises")
      .select("id, name, primary_muscle, media_path, media_type")
      .eq("is_active", true)
      .order("name")
      .limit(200),
    supabase
      .from("memberships")
      .select("id, plan_id, start_date, end_date, status")
      .eq("status", "active")
      .order("end_date", { ascending: false })
      .limit(1)
      .maybeSingle(),
    supabase
      .from("membership_plans")
      .select("id, name, description, price, duration_days, benefits, is_active")
      .order("price"),
    supabase
      .from("payments")
      .select("id, amount, paid_at, status, provider, method")
      .eq("status", "confirmed")
      .order("paid_at", { ascending: false })
      .limit(20),
    supabase
      .from("workout_sessions")
      .select(SESSION_SELECT)
      .order("started_at", { ascending: false })
      .limit(25),
    // RLS limita los registros al alumno autenticado; los ingresos por pase QR
    // se muestran en «Progreso» junto a las sesiones de entrenamiento.
    supabase
      .from("attendance_logs")
      .select("id, checked_in_at, method, status")
      .order("checked_in_at", { ascending: false })
      .limit(100),
    supabase
      .from("body_measurements")
      .select("id, measured_at, weight, height_cm, body_fat_pct, waist_cm, notes")
      .order("measured_at", { ascending: false })
      .limit(40),
    supabase
      .from("notifications")
      .select("id, type, title, body, read_at, created_at")
      .order("created_at", { ascending: false })
      .limit(25),
    supabase.from("push_subscriptions").select("id").limit(1),
    supabase.from("gyms").select("timezone").eq("id", context.gymId).maybeSingle(),
    supabase
      .from("training_slots")
      .select(
        "id, title, modality, weekday, start_time, duration_minutes, capacity, trainer_id, plan_id, location, notes",
      )
      .eq("is_active", true)
      .order("weekday")
      .order("start_time"),
    supabase.from("trainers").select("id, first_name, last_name"),
    // RLS limita las reservas al alumno propio; se filtra por student.id al armar la respuesta.
    supabase
      .from("training_bookings")
      .select("id, slot_id, booking_date, status, student_id")
      .eq("gym_id", context.gymId)
      .neq("status", "cancelled")
      .gte("booking_date", todayStr)
      .order("booking_date"),
    supabase.rpc("training_slots_availability", {
      p_from_date: todayStr,
      p_to_date: addDays(todayStr, 6),
    }),
  ]);

  const exercises = (exerciseRows ?? []).map((row) => ({
    id: row.id,
    name: row.name,
    primary_muscle: row.primary_muscle,
    media_path: row.media_path,
    media_type: row.media_type,
  }));
  const exerciseNames = new Map<string, EmbeddedExercise>(
    exercises.map((item) => [item.id, item]),
  );

  const routineRow = routineRes.data as unknown as EmbeddedRoutine | null;
  let routine: MemberHomeData["routine"] = null;
  if (routineRow) {
    const daysBase = [...(routineRow.routine_days ?? [])].sort(
      (a, b) => a.day_order - b.day_order,
    );
    for (const extra of daysBase.flatMap((day) =>
      (day.routine_exercises ?? []).map((re) => re.exercises).filter((e): e is EmbeddedExercise => Boolean(e)),
    )) {
      if (!exerciseNames.has(extra.id)) exerciseNames.set(extra.id, extra);
    }

    routine = {
      id: routineRow.id,
      name: routineRow.name,
      goal: routineRow.goal,
      version: routineRow.version,
      published_at: routineRow.published_at,
      start_date: routineRow.start_date,
      end_date: routineRow.end_date,
      days: daysBase.map((day) => ({
        id: day.id,
        name: day.name,
        day_order: day.day_order,
        weekday: day.weekday,
        muscle_focus: day.muscle_focus,
        exercises: [...(day.routine_exercises ?? [])]
          .sort((a, b) => a.position - b.position)
          .map((row) => {
            const exercise = exerciseNames.get(row.exercise_id);
            return {
              id: row.id,
              position: row.position,
              sets: row.sets,
              reps_target: row.reps_target,
              weight_target: row.weight_target,
              rest_seconds: row.rest_seconds,
              execution_type: row.execution_type,
              notes: row.notes,
              exercise_id: row.exercise_id,
              exercise_name: exercise?.name ?? "Ejercicio",
              primary_muscle: exercise?.primary_muscle ?? null,
              media_path: exercise?.media_path ?? null,
              media_type: exercise?.media_type ?? null,
            };
          }),
      })),
    };
  }

  const sessions = (sessionRes.data as unknown as EmbeddedSession[] | null) ?? [];
  const allPlans = allPlanRows ?? [];
  const planNames = new Map(allPlans.map((plan) => [plan.id, plan.name]));

  // Si la migración 0019 aún no se aplicó, el resto del espacio del alumno sigue operativo.
  const migrationMissing = [slotRowsRes, bookingRowsRes, availabilityRes].some(
    (res) => res.error?.code === "42P01" || res.error?.code === "PGRST205",
  );
  const trainerNames = new Map(
    (trainerRowsRes.data ?? []).map((t) => [
      t.id,
      `${t.first_name} ${t.last_name}`.trim(),
    ]),
  );

  return {
    gymId: context.gymId,
    userId: context.userId,
    displayName: identity.displayName,
    student: identity.student,
    routine,
    exercises,
    membership: membershipRow
      ? {
          id: membershipRow.id,
          plan_name: planNames.get(membershipRow.plan_id) ?? "Membresía",
          start_date: membershipRow.start_date,
          end_date: membershipRow.end_date,
          status: membershipRow.status,
        }
      : null,
    plans: allPlans
      .filter((plan) => plan.is_active)
      .map((plan) => ({
        id: plan.id,
        name: plan.name,
        description: plan.description,
        price: Number(plan.price),
        duration_days: plan.duration_days,
        benefits: plan.benefits ?? [],
      })),
    payments: (paymentRows ?? []).map((payment) => ({
      id: payment.id,
      amount: Number(payment.amount),
      paid_at: payment.paid_at,
      status: payment.status,
      provider: payment.provider,
      method: payment.method,
    })),
    pushPublicKey: isPushConfigured() ? getVapidPublicKey() : null,
    pushEnabled: (pushRows?.length ?? 0) > 0,
    sessions: sessions.map((session) => {
      const weRows = session.workout_exercises ?? [];
      const sets = weRows.flatMap((we) => we.workout_sets ?? []);
      const volume = sets.reduce(
        (total, set) => total + (set.completed ? (set.reps_done ?? 0) * (set.weight ?? 0) : 0),
        0,
      );
      return {
        id: session.id,
        status: session.status,
        started_at: session.started_at,
        finished_at: session.finished_at,
        routine_id: session.routine_id,
        notes: session.notes,
        completed_sets: sets.filter((set) => set.completed).length,
        total_sets: sets.length,
        volume_kg: Math.round(volume * 100) / 100,
        exercise_count: weRows.length,
      };
    }),
    attendances: (attendanceRows ?? []).map((row) => ({
      id: row.id,
      checked_in_at: row.checked_in_at,
      method: row.method as "qr" | "manual",
      status: row.status as "granted" | "warning",
    })),
    measurements: (measurementRows ?? []).map((row) => ({
      id: row.id,
      measured_at: row.measured_at,
      weight: row.weight,
      height_cm: row.height_cm,
      body_fat_pct: row.body_fat_pct,
      waist_cm: row.waist_cm,
      notes: row.notes,
    })),
    notifications: (notificationRows ?? []).map((row) => ({
      id: row.id,
      type: row.type,
      title: row.title,
      body: row.body,
      read_at: row.read_at,
      created_at: row.created_at,
    })),
    training: {
      gymTimezone: gymRow?.timezone ?? "America/Argentina/Buenos_Aires",
      slots: migrationMissing
        ? []
        : (slotRowsRes.data ?? []).map((slot) => ({
            id: slot.id,
            title: slot.title,
            modality: slot.modality as TrainingModality,
            weekday: slot.weekday,
            start_time: slot.start_time,
            duration_minutes: slot.duration_minutes,
            capacity: slot.capacity,
            trainer_name: slot.trainer_id ? (trainerNames.get(slot.trainer_id) ?? null) : null,
            plan_name: slot.plan_id ? (planNames.get(slot.plan_id) ?? null) : null,
            location: slot.location,
            notes: slot.notes,
          })),
      bookings: migrationMissing
        ? []
        : (bookingRowsRes.data ?? [])
            .filter((booking) => !identity.student || booking.student_id === identity.student.id)
            .map((booking) => ({
              id: booking.id,
              slot_id: booking.slot_id,
              booking_date: booking.booking_date,
              status: booking.status as TrainingBookingStatus,
            })),
      availability: migrationMissing
        ? []
        : ((availabilityRes.data ?? []) as {
            slot_id: string;
            booking_date: string;
            reserved: number;
          }[]).map((row) => ({
            slot_id: row.slot_id,
            booking_date: row.booking_date,
            reserved: Number(row.reserved),
          })),
    },
  };
}
