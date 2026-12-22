import { RoutineEditor } from "@/features/routines/components/routine-editor";
import { getEditorData } from "@/features/routines/queries";
import { requireRole } from "@/lib/auth/guards";

export const metadata = { title: "Nueva rutina" };

export default async function NewRoutinePage() {
  const context = await requireRole("admin", "trainer");
  const { initial, students, trainers, exercises } = await getEditorData();

  return (
    <RoutineEditor
      initial={initial}
      students={students}
      trainers={trainers}
      exercises={exercises}
      role={context.role === "admin" ? "admin" : "trainer"}
    />
  );
}
