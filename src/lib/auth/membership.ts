import { createClient } from "@/lib/supabase/server";
import { todayInTimeZone } from "@/lib/training/schedule";

/** Verifica que el alumno tenga una membresía vigente en el gimnasio activo. */
export async function hasActiveStudentMembership(
  supabase: Awaited<ReturnType<typeof createClient>>,
  gymId: string,
  studentId: string,
  timeZone?: string,
): Promise<boolean> {
  const { data } = await supabase
    .from("memberships")
    .select("id")
    .eq("gym_id", gymId)
    .eq("student_id", studentId)
    .eq("status", "active")
    .gte("end_date", todayInTimeZone(timeZone))
    .limit(1)
    .maybeSingle();
  return Boolean(data);
}
