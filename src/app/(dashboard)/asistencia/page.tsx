import {
  AttendanceScanner,
  type AttendanceLogItem,
  type StudentQuickOption,
} from "@/features/attendance/components/attendance-scanner";
import { requirePermission } from "@/lib/auth/guards";
import { createClient } from "@/lib/supabase/server";

export const metadata = { title: "Asistencia" };
export const dynamic = "force-dynamic";

export default async function AttendancePage() {
  const context = await requirePermission("attendance:scan");
  const supabase = await createClient();

  const startOfToday = new Date();
  startOfToday.setHours(0, 0, 0, 0);

  const [{ data: gym }, { data: studentRows }, logsResponse] = await Promise.all([
    supabase.from("gyms").select("name").eq("id", context.gymId).maybeSingle(),
    supabase
      .from("students")
      .select("id, first_name, last_name, dni, status")
      .eq("gym_id", context.gymId)
      .order("last_name")
      .order("first_name")
      .limit(200),
    supabase
      .from("attendance_logs")
      .select("id, student_id, method, status, membership_status, checked_in_at")
      .eq("gym_id", context.gymId)
      .gte("checked_in_at", startOfToday.toISOString())
      .order("checked_in_at", { ascending: false })
      .limit(100),
  ]);

  const migrationPending =
    logsResponse.error?.code === "42P01" || logsResponse.error?.code === "PGRST205";

  const studentList: StudentQuickOption[] = (studentRows ?? []).map((s) => ({
    id: s.id,
    name: `${s.first_name} ${s.last_name}`.trim(),
    dni: s.dni,
    status: s.status,
  }));
  const studentMap = new Map(studentList.map((s) => [s.id, s]));

  const initialLogs: AttendanceLogItem[] = migrationPending
    ? []
    : (logsResponse.data ?? []).map((row) => {
        const student = studentMap.get(row.student_id);
        return {
          id: row.id,
          studentName: student?.name ?? "Alumno",
          studentDni: student?.dni ?? "—",
          method: row.method,
          status: row.status,
          membershipStatus: row.membership_status,
          checkedInAt: row.checked_in_at,
        };
      });

  return (
    <AttendanceScanner
      initialLogs={initialLogs}
      students={studentList}
      gymName={gym?.name ?? "Gimnasio"}
      migrationPending={Boolean(migrationPending)}
    />
  );
}
