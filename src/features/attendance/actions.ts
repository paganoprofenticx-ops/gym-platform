"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireActionPermission } from "@/lib/auth/guards";
import { logSystemAudit } from "@/lib/audit";
import { verifyAccessPassToken } from "@/lib/attendance/token";
import { summarizeStudentProgress, type StudentProgressSummary } from "@/lib/attendance/progress";
import { AppError, failure, success, type ActionResult } from "@/lib/errors";
import { DEFAULT_TIMEOUT_MS, withTimeout } from "@/lib/timeout";
import { todayInTimeZone } from "@/lib/training/schedule";
import { uuidSchema } from "@/lib/validation/common";

export type CheckInResult = {
  id: string;
  outcome: "granted" | "warning";
  duplicate: boolean;
  method: "qr" | "manual";
  student: {
    id: string;
    name: string;
    dni: string;
    status: string;
  };
  membership: {
    status: "active" | "expired" | "none";
    label: string;
    endDate: string | null;
  };
  checkedInAt: string;
  studentProgress: StudentProgressSummary;
  storageNotice?: string;
};

async function performCheckIn(params: {
  studentId: string;
  method: "qr" | "manual";
}): Promise<CheckInResult> {
  const context = await requireActionPermission("attendance:scan");
  const studentId = uuidSchema.parse(params.studentId);
  const supabase = await createClient();

  const { data: student, error: studentError } = await withTimeout(
    supabase
      .from("students")
      .select("id, first_name, last_name, dni, status")
      .eq("gym_id", context.gymId)
      .eq("id", studentId)
      .maybeSingle(),
    DEFAULT_TIMEOUT_MS,
    "No se pudo verificar al alumno a tiempo.",
  );
  if (studentError) throw studentError;
  if (!student) {
    throw new AppError("NOT_FOUND", "El alumno no pertenece a esta sede o no existe.");
  }

  const { data: membership } = await supabase
    .from("memberships")
    .select("status, end_date")
    .eq("gym_id", context.gymId)
    .eq("student_id", student.id)
    .order("end_date", { ascending: false })
    .limit(1)
    .maybeSingle();

  const nowIso = new Date().toISOString();
  const todayStr = nowIso.slice(0, 10);
  const isMembershipActive =
    Boolean(membership) && membership?.status === "active" && membership.end_date >= todayStr;

  const membershipStatus: "active" | "expired" | "none" = !membership
    ? "none"
    : isMembershipActive
      ? "active"
      : "expired";

  const membershipLabel =
    membershipStatus === "active"
      ? "Membresía al día"
      : membershipStatus === "expired"
        ? "Membresía vencida"
        : "Sin membresía activa";

  const outcome: "granted" | "warning" =
    student.status === "active" && membershipStatus === "active" ? "granted" : "warning";

  let recordId = crypto.randomUUID();
  let duplicate = false;
  let storageNotice: string | undefined;

  // Anti doble lectura accidental dentro de los últimos 60 segundos.
  const oneMinuteAgo = new Date(Date.now() - 60_000).toISOString();
  const { data: recent, error: recentError } = await supabase
    .from("attendance_logs")
    .select("id, checked_in_at")
    .eq("gym_id", context.gymId)
    .eq("student_id", student.id)
    .gte("checked_in_at", oneMinuteAgo)
    .order("checked_in_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (recentError?.code === "42P01" || recentError?.code === "PGRST205") {
    // La migración 0018 aún no fue aplicada: registramos el evento en audit_logs para no perder la asistencia.
    await logSystemAudit({
      gymId: context.gymId,
      actorUserId: context.userId,
      action: "insert",
      entityType: "attendance_logs",
      entityId: student.id,
      details: { method: params.method, outcome, membership_status: membershipStatus },
    });
    storageNotice =
      "Asistencia registrada en auditoría. Aplicá la migración 0018_attendance_and_isolation.sql para habilitar el historial completo.";
  } else if (recent) {
    recordId = recent.id;
    duplicate = true;
  } else {
    const { data: inserted, error: insertError } = await supabase
      .from("attendance_logs")
      .insert({
        gym_id: context.gymId,
        student_id: student.id,
        scanned_by: context.userId,
        method: params.method,
        status: outcome,
        membership_status: membershipStatus,
        checked_in_at: nowIso,
      })
      .select("id")
      .single();
    if (insertError) {
      if (insertError.code === "42P01" || insertError.code === "PGRST205") {
        await logSystemAudit({
          gymId: context.gymId,
          actorUserId: context.userId,
          action: "insert",
          entityType: "attendance_logs",
          entityId: student.id,
          details: { method: params.method, outcome, membership_status: membershipStatus },
        });
        storageNotice =
          "Asistencia registrada en auditoría. Aplicá la migración 0018_attendance_and_isolation.sql para habilitar el historial completo.";
      } else {
        throw insertError;
      }
    } else {
      recordId = inserted.id;
    }
  }

  const [{ data: attendanceRows }, { data: workoutRows }, { data: gymRow }] = await Promise.all([
    supabase
      .from("attendance_logs")
      .select("checked_in_at")
      .eq("gym_id", context.gymId)
      .eq("student_id", student.id)
      .order("checked_in_at", { ascending: false })
      .limit(100),
    supabase
      .from("workout_sessions")
      .select("started_at, status")
      .eq("gym_id", context.gymId)
      .eq("student_id", student.id)
      .order("started_at", { ascending: false })
      .limit(100),
    supabase.from("gyms").select("timezone").eq("id", context.gymId).maybeSingle(),
  ]);
  const timeZone = gymRow?.timezone ?? "America/Argentina/Buenos_Aires";
  const studentProgress = summarizeStudentProgress({
    attendances: (attendanceRows ?? []).map((row) => ({ at: row.checked_in_at })),
    workouts: (workoutRows ?? []).map((row) => ({ at: row.started_at, status: row.status })),
    today: todayInTimeZone(timeZone),
    timeZone,
  });

  revalidatePath("/asistencia");
  revalidatePath("/mi");
  return {
    id: recordId,
    outcome,
    duplicate,
    method: params.method,
    student: {
      id: student.id,
      name: `${student.first_name} ${student.last_name}`.trim(),
      dni: student.dni,
      status: student.status,
    },
    membership: {
      status: membershipStatus,
      label: membershipLabel,
      endDate: membership?.end_date ?? null,
    },
    checkedInAt: nowIso,
    studentProgress,
    storageNotice,
  };
}

/** Valida el pase QR rotativo (20s) y marca asistencia si corresponde a la sede activa. */
export async function checkInByQrAction(token: string): Promise<ActionResult<CheckInResult>> {
  try {
    const context = await requireActionPermission("attendance:scan");
    const trimmed = token.trim();
    if (!trimmed) {
      throw new AppError("VALIDATION_ERROR", "Ingresá o escaneá un código QR válido.");
    }

    const verification = verifyAccessPassToken({
      token: trimmed,
      expectedGymId: context.gymId,
    });

    if (!verification.ok) {
      switch (verification.reason) {
        case "expired":
          throw new AppError(
            "VALIDATION_ERROR",
            "El código QR venció. Pedile al alumno que muestre el código actualizado.",
          );
        case "wrong_gym":
          throw new AppError(
            "FORBIDDEN",
            "Este pase QR pertenece a otra sede y no es válido aquí.",
          );
        case "invalid_signature":
          throw new AppError("FORBIDDEN", "La firma del código QR no es válida.");
        default:
          throw new AppError("VALIDATION_ERROR", "El código escaneado no es un pase KINETIC válido.");
      }
    }

    const result = await performCheckIn({
      studentId: verification.studentId,
      method: "qr",
    });
    return success(result);
  } catch (error) {
    return failure(error);
  }
}

/** Marcado manual de asistencia por admin o entrenador (fallback sin cámara o sin batería). */
export async function checkInManualAction(studentId: string): Promise<ActionResult<CheckInResult>> {
  try {
    const result = await performCheckIn({ studentId, method: "manual" });
    return success(result);
  } catch (error) {
    return failure(error);
  }
}
