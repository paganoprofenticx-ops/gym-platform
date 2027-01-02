"use client";

import { useMemo, useState } from "react";
import { Dumbbell, Pencil, Plus, Search, Tag, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { EmptyState } from "@/components/shared/empty-state";
import { ExerciseForm, type ExerciseFormValues } from "@/features/exercises/components/exercise-form";
import { CategoryForm } from "@/features/exercises/components/category-form";
import { deleteCategoryAction, deleteExerciseAction, seedExerciseCatalogAction } from "@/features/exercises/actions";
import { toast } from "sonner";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import type { Tables } from "@/types/database";

type Exercise = Tables<"exercises">;
type Category = Tables<"exercise_categories">;
type CategoryOption = { id: string; name: string; gym_id: string | null };

function toExerciseFormValues(exercise: Exercise): ExerciseFormValues & { id: string } {
  return {
    id: exercise.id,
    name: exercise.name,
    description: exercise.description ?? "",
    category_id: exercise.category_id ?? "",
    primary_muscle: exercise.primary_muscle,
    secondary_muscles_text: (exercise.secondary_muscles ?? []).join(", "),
    exercise_type: exercise.exercise_type,
    equipment_text: (exercise.equipment ?? []).join(", "),
    media_path: exercise.media_path ?? "",
    media_type: exercise.media_type ?? "",
    technical_cues: exercise.technical_cues ?? "",
    difficulty: exercise.difficulty,
    is_active: exercise.is_active,
  };
}

export function ExercisesManager({
  exercises,
  categories,
  canWrite,
}: {
  exercises: Exercise[];
  categories: Category[];
  canWrite: boolean;
}) {
  const router = useRouter();
  const [tab, setTab] = useState<"exercises" | "categories">("exercises");
  const [seeding, setSeeding] = useState(false);
  const [query, setQuery] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("");
  const [exerciseOpen, setExerciseOpen] = useState(false);
  const [editingExercise, setEditingExercise] = useState<(ExerciseFormValues & { id: string }) | undefined>();
  const [deleteExercise, setDeleteExercise] = useState<Exercise | null>(null);
  const [categoryOpen, setCategoryOpen] = useState(false);
  const [editingCategory, setEditingCategory] = useState<(Category & { id: string }) | undefined>();
  const [deleteCategory, setDeleteCategory] = useState<Category | null>(null);

  const categoryOptions: CategoryOption[] = categories.map((c) => ({
    id: c.id,
    name: c.name,
    gym_id: c.gym_id,
  }));
  const categoryNames = useMemo(
    () => new Map(categories.map((c) => [c.id, c.name])),
    [categories],
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return exercises.filter((exercise) => {
      if (categoryFilter && exercise.category_id !== categoryFilter) return false;
      if (!q) return true;
      return (
        exercise.name.toLowerCase().includes(q) ||
        exercise.primary_muscle.toLowerCase().includes(q) ||
        (exercise.secondary_muscles ?? []).some((m) => m.toLowerCase().includes(q))
      );
    });
  }, [exercises, query, categoryFilter]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Biblioteca de ejercicios</h1>
          <p className="text-sm text-muted-foreground">Catálogo disponible para armar rutinas.</p>
        </div>
        {canWrite ? (
          <div className="flex flex-wrap gap-2">
            {tab === "exercises" ? (
              <Button
                variant="outline"
                disabled={seeding}
                onClick={async () => {
                  setSeeding(true);
                  const result = await seedExerciseCatalogAction();
                  setSeeding(false);
                  if (!result.ok) {
                    toast.error(result.error.message);
                    return;
                  }
                  const {
                    categories: cats,
                    exercises: exs,
                    updatedExercises,
                    deactivatedExercises,
                  } = result.data;
                  if (cats === 0 && exs === 0 && updatedExercises === 0 && deactivatedExercises === 0) {
                    toast.info("El catálogo base ya estaba cargado");
                  } else {
                    toast.success(
                      `Catálogo actualizado: ${cats} categorías, ${exs} ejercicios nuevos, ` +
                      `${updatedExercises} imágenes y ${deactivatedExercises} ejercicios retirados`,
                    );
                  }
                  router.refresh();
                }}
              >
                {seeding ? <Loader2 className="animate-spin" /> : <Dumbbell />}
                Cargar catálogo base
              </Button>
            ) : null}
            <Button
              onClick={() => {
                if (tab === "exercises") {
                  setEditingExercise(undefined);
                  setExerciseOpen(true);
                } else {
                  setEditingCategory(undefined);
                  setCategoryOpen(true);
                }
              }}
            >
              <Plus />
              {tab === "exercises" ? "Nuevo ejercicio" : "Nueva categoría"}
            </Button>
          </div>
        ) : null}
      </div>

      <div className="flex gap-1 border-b border-border">
        <button
          type="button"
          onClick={() => setTab("exercises")}
          className={`flex items-center gap-2 border-b-2 px-4 py-2.5 text-sm font-medium ${
            tab === "exercises"
              ? "border-primary text-primary"
              : "border-transparent text-muted-foreground hover:text-foreground"
          }`}
        >
          <Dumbbell className="size-4" /> Ejercicios ({exercises.length})
        </button>
        <button
          type="button"
          onClick={() => setTab("categories")}
          className={`flex items-center gap-2 border-b-2 px-4 py-2.5 text-sm font-medium ${
            tab === "categories"
              ? "border-primary text-primary"
              : "border-transparent text-muted-foreground hover:text-foreground"
          }`}
        >
          <Tag className="size-4" /> Categorías ({categories.length})
        </button>
      </div>

      {tab === "exercises" ? (
        <>
          <div className="flex flex-wrap gap-2">
            <div className="relative w-full min-w-0 flex-1 sm:min-w-[200px]">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Buscar ejercicio o músculo"
                className="pl-9"
                aria-label="Buscar ejercicios"
              />
            </div>
            <select
              value={categoryFilter}
              onChange={(event) => setCategoryFilter(event.target.value)}
              aria-label="Filtrar por categoría"
              className="h-11 w-full rounded-lg border border-input bg-card px-3 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:w-auto"
            >
              <option value="">Todas las categorías</option>
              {categories.map((category) => (
                <option key={category.id} value={category.id}>
                  {category.name}
                </option>
              ))}
            </select>
          </div>

          {filtered.length === 0 ? (
            <EmptyState
              icon={Dumbbell}
              title="No hay ejercicios para mostrar"
              description="Cargá ejercicios o ajustá los filtros de búsqueda."
            />
          ) : (
            <div className="kinetic-mobile-cards overflow-visible rounded-xl border border-border bg-card sm:overflow-x-auto">
              <table className="w-full min-w-0 text-left text-sm sm:min-w-[640px]">
                <thead className="border-b border-border text-xs uppercase tracking-wider text-muted-foreground">
                  <tr>
                    <th className="px-4 py-3">Ejercicio</th>
                    <th className="px-4 py-3">Categoría</th>
                    <th className="px-4 py-3">Músculo principal</th>
                    <th className="px-4 py-3">Tipo</th>
                    <th className="px-4 py-3">Estado</th>
                    {canWrite ? <th className="px-4 py-3 text-right">Acciones</th> : null}
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {filtered.map((exercise) => (
                    <tr key={exercise.id} className="hover:bg-accent/40">
                      <td data-label="Ejercicio" className="px-4 py-3">
                        <p className="font-medium">{exercise.name}</p>
                        {exercise.equipment.length ? (
                          <p className="text-xs text-muted-foreground">{exercise.equipment.join(", ")}</p>
                        ) : null}
                      </td>
                      <td data-label="Categoría" className="px-4 py-3 text-muted-foreground">
                        {exercise.category_id ? (categoryNames.get(exercise.category_id) ?? "—") : "—"}
                      </td>
                      <td data-label="Músculo" className="px-4 py-3">{exercise.primary_muscle}</td>
                      <td data-label="Tipo" className="px-4 py-3 text-muted-foreground">{exercise.exercise_type}</td>
                      <td data-label="Estado" className="px-4 py-3">
                        <Badge variant={exercise.is_active ? "default" : "outline"}>
                          {exercise.is_active ? "Activo" : "Inactivo"}
                        </Badge>
                      </td>
                      {canWrite ? (
                        <td data-label="" className="px-4 py-3">
                          <div className="flex justify-end gap-1">
                            <Button
                              variant="ghost"
                              size="icon"
                              aria-label={`Editar ${exercise.name}`}
                              onClick={() => {
                                setEditingExercise(toExerciseFormValues(exercise));
                                setExerciseOpen(true);
                              }}
                            >
                              <Pencil />
                            </Button>
                            <Button
                              variant="ghost"
                              size="icon"
                              aria-label={`Eliminar ${exercise.name}`}
                              className="text-destructive hover:text-destructive"
                              onClick={() => setDeleteExercise(exercise)}
                            >
                              <Trash2 />
                            </Button>
                          </div>
                        </td>
                      ) : null}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {categories.map((category) => (
            <div key={category.id} className="flex items-center justify-between rounded-xl border border-border bg-card p-4">
              <div>
                <p className="font-medium">{category.name}</p>
                <p className="text-xs text-muted-foreground">
                  {category.gym_id ? "Categoría del gimnasio" : "Categoría base"}
                </p>
              </div>
              {canWrite ? (
                <div className="flex gap-1">
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label={`Editar categoría ${category.name}`}
                    onClick={() => {
                      setEditingCategory(category);
                      setCategoryOpen(true);
                    }}
                  >
                    <Pencil />
                  </Button>
                  {category.gym_id ? (
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label={`Eliminar categoría ${category.name}`}
                      className="text-destructive hover:text-destructive"
                      onClick={() => setDeleteCategory(category)}
                    >
                      <Trash2 />
                    </Button>
                  ) : null}
                </div>
              ) : null}
            </div>
          ))}
        </div>
      )}

      <ExerciseForm
        key={exerciseOpen ? (editingExercise?.id ?? "new-exercise") : "exercise-closed"}
        open={exerciseOpen}
        onOpenChange={(open) => {
          setExerciseOpen(open);
          if (!open) setEditingExercise(undefined);
        }}
        exercise={editingExercise}
        categories={categoryOptions}
      />
      <CategoryForm
        key={categoryOpen ? (editingCategory?.id ?? "new-category") : "category-closed"}
        open={categoryOpen}
        onOpenChange={(open) => {
          setCategoryOpen(open);
          if (!open) setEditingCategory(undefined);
        }}
        category={editingCategory}
      />
      <ConfirmDialog
        open={Boolean(deleteExercise)}
        onOpenChange={(open) => {
          if (!open) setDeleteExercise(null);
        }}
        title="Eliminar ejercicio"
        description={`¿Eliminar "${deleteExercise?.name ?? ""}"? Si ya está en una rutina no se podrá borrar; desactivalo en su lugar.`}
        confirmLabel="Eliminar"
        action={() => deleteExerciseAction(deleteExercise!.id)}
      />
      <ConfirmDialog
        open={Boolean(deleteCategory)}
        onOpenChange={(open) => {
          if (!open) setDeleteCategory(null);
        }}
        title="Eliminar categoría"
        description={`¿Eliminar la categoría "${deleteCategory?.name ?? ""}"? Los ejercicios conservarán su músculo principal.`}
        confirmLabel="Eliminar"
        action={() => deleteCategoryAction(deleteCategory!.id)}
      />
    </div>
  );
}
