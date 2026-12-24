import { ExercisesManager } from "@/features/exercises/components/exercises-manager";
import { requireRole } from "@/lib/auth/guards";
import { can } from "@/lib/auth/permissions";
import { createClient } from "@/lib/supabase/server";

export const metadata = { title: "Ejercicios" };

export default async function ExercisesPage() {
  const context = await requireRole("admin", "trainer");
  const supabase = await createClient();
  const [{ data: exercises }, { data: categories }] = await Promise.all([
    supabase
      .from("exercises")
      .select("*")
      .order("name")
      .limit(500),
    supabase
      .from("exercise_categories")
      .select("*")
      .order("sort_order")
      .order("name"),
  ]);

  return (
    <ExercisesManager
      exercises={exercises ?? []}
      categories={categories ?? []}
      canWrite={can(context.role, "exercises:write")}
      gymId={context.gymId}
    />
  );
}
