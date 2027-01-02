import { RoutineEditor } from "@/features/routines/components/routine-editor";
import { getEditorData } from "@/features/routines/queries";
import { requireRole } from "@/lib/auth/guards";

export const metadata = { title: "Nueva rutina" };

export default async function NewRoutinePage({
  searchParams,
}: {
  searchParams: Promise<{ alumno?: string }>;
}) {
  const context = await requireRole("admin", "trainer");
  const params = await searchParams;
  const { initial, students, trainers, exercises } = await getEditorData();

  // Al venir desde la ficha de un alumno, se preselecciona ese destinatario.
  if (
    params.alumno &&
    students.some((student) => student.id === params.alumno)
  ) {
    initial.student_id = params.alumno;
  }

  return (
    <RoutineEditor
      initial={initial}
      students={students}
      trainers={trainers}
      exercises={exercises}
      role={context.role}
    />
  );
}
