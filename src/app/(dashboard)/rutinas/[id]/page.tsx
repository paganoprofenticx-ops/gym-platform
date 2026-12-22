import { notFound } from "next/navigation";
import { RoutineEditor } from "@/features/routines/components/routine-editor";
import { getEditorData } from "@/features/routines/queries";
import { requireRole } from "@/lib/auth/guards";
import { uuidSchema } from "@/lib/validation/common";

export default async function RoutineDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  if (!uuidSchema.safeParse(id).success) notFound();
  const context = await requireRole("admin", "trainer");
  const { routine, initial, students, trainers, exercises } = await getEditorData(id);
  if (!routine) notFound();

  return (
    <RoutineEditor
      initial={initial}
      routineId={routine.id}
      status={routine.status}
      version={routine.version}
      students={students}
      trainers={trainers}
      exercises={exercises}
      role={context.role === "admin" ? "admin" : "trainer"}
    />
  );
}
