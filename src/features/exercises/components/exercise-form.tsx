"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { FormField } from "@/components/shared/form-field";
import { ExerciseMediaUpload } from "@/features/exercises/components/exercise-media-upload";
import { saveExerciseAction } from "@/features/exercises/actions";
import { exerciseFormSchema } from "@/lib/validation/gym";
import { EQUIPMENT_OPTIONS, MUSCLE_GROUPS } from "@/lib/catalog/exercise-catalog";
import type { DifficultyLevel, ExerciseType, MediaType } from "@/types/database";

export type ExerciseFormValues = {
  name: string;
  description: string;
  category_id: string;
  primary_muscle: string;
  secondary_muscles_text: string;
  exercise_type: ExerciseType;
  equipment_text: string;
  media_path: string;
  media_type: MediaType | "";
  technical_cues: string;
  difficulty: DifficultyLevel;
  is_active: boolean;
};

type CategoryOption = { id: string; name: string; gym_id: string | null };
const NONE = "__none__";

const DEFAULT_VALUES: ExerciseFormValues = {
  name: "",
  description: "",
  category_id: "",
  primary_muscle: "",
  secondary_muscles_text: "",
  exercise_type: "strength",
  equipment_text: "",
  media_path: "",
  media_type: "",
  technical_cues: "",
  difficulty: "beginner",
  is_active: true,
};

function parseCsv(value: string): string[] {
  return value
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
}

function toggleCsvValue(current: string, value: string): string {
  const items = parseCsv(current);
  const exists = items.some((item) => item.toLowerCase() === value.toLowerCase());
  const next = exists
    ? items.filter((item) => item.toLowerCase() !== value.toLowerCase())
    : [...items, value];
  return next.join(", ");
}

export function ExerciseForm({
  open,
  onOpenChange,
  exercise,
  categories,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  exercise?: ExerciseFormValues & { id: string };
  categories: CategoryOption[];
}) {
  const router = useRouter();
  const [serverError, setServerError] = useState<string | null>(null);
  const defaults = exercise ?? DEFAULT_VALUES;
  const {
    control,
    register,
    handleSubmit,
    reset,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<ExerciseFormValues>({
    resolver: zodResolver(exerciseFormSchema),
    defaultValues: defaults,
  });

  const categoryId = useWatch({ control, name: "category_id" });
  const exerciseType = useWatch({ control, name: "exercise_type" });
  const difficulty = useWatch({ control, name: "difficulty" });
  const mediaPath = useWatch({ control, name: "media_path" });
  const mediaType = useWatch({ control, name: "media_type" });
  const isActive = useWatch({ control, name: "is_active" });
  const equipmentText = useWatch({ control, name: "equipment_text" }) ?? "";
  const secondaryText = useWatch({ control, name: "secondary_muscles_text" }) ?? "";

  useEffect(() => {
    if (open) reset(exercise ?? DEFAULT_VALUES);
  }, [exercise, open, reset]);

  async function onSubmit(values: ExerciseFormValues) {
    setServerError(null);
    const result = await saveExerciseAction({
      ...values,
      secondary_muscles: values.secondary_muscles_text
        .split(",")
        .map((item) => item.trim())
        .filter(Boolean),
      equipment: values.equipment_text
        .split(",")
        .map((item) => item.trim())
        .filter(Boolean),
      media_type: values.media_type === "" ? null : values.media_type,
      ...(exercise ? { id: exercise.id } : {}),
    });
    if (!result.ok) {
      setServerError(result.error.message);
      return;
    }
    toast.success(exercise ? "Ejercicio actualizado" : "Ejercicio creado");
    onOpenChange(false);
    router.refresh();
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90dvh] max-w-2xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{exercise ? "Editar ejercicio" : "Nuevo ejercicio"}</DialogTitle>
          <DialogDescription>
            La biblioteca de ejercicios alimenta el editor visual de rutinas.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
          {serverError ? <p className="text-sm text-destructive" role="alert">{serverError}</p> : null}

          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Nombre" htmlFor="exercise_name" required error={errors.name?.message}>
              <Input id="exercise_name" {...register("name")} />
            </FormField>
            <FormField label="Categoría" htmlFor="category_id" error={errors.category_id?.message}>
              <Select
                value={categoryId || NONE}
                onValueChange={(value) => setValue("category_id", value === NONE ? "" : value)}
              >
                <SelectTrigger id="category_id">
                  <SelectValue placeholder="Sin categoría" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={NONE}>Sin categoría</SelectItem>
                  {categories.map((category) => (
                    <SelectItem key={category.id} value={category.id}>
                      {category.name}
                      {category.gym_id ? "" : " (base)"}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </FormField>
            <FormField label="Músculo principal" htmlFor="primary_muscle" required error={errors.primary_muscle?.message}>
              <Input
                id="primary_muscle"
                list="muscle-groups"
                placeholder="Ej: Pecho, Espalda, Cuádriceps..."
                {...register("primary_muscle")}
              />
            </FormField>
            <FormField label="Músculos secundarios" htmlFor="secondary_muscles" hint="Separados por comas. Tocá una sugerencia para agregarla.">
              <Input id="secondary_muscles" placeholder="Ej: Tríceps, Hombros" {...register("secondary_muscles_text")} />
              <div className="flex flex-wrap gap-1 pt-1">
                {MUSCLE_GROUPS.slice(0, 12).map((muscle) => {
                  const selected = parseCsv(secondaryText).some((item) => item.toLowerCase() === muscle.toLowerCase());
                  return (
                    <button
                      key={muscle}
                      type="button"
                      onClick={() => setValue("secondary_muscles_text", toggleCsvValue(secondaryText, muscle), { shouldDirty: true })}
                      className={`rounded-full border px-2 py-0.5 text-[10px] font-medium transition-colors ${
                        selected
                          ? "border-primary/40 bg-primary/15 text-primary"
                          : "border-white/[0.1] text-muted-foreground hover:text-foreground"
                      }`}
                    >
                      {muscle}
                    </button>
                  );
                })}
              </div>
            </FormField>
            <FormField label="Tipo" htmlFor="exercise_type" error={errors.exercise_type?.message}>
              <Select
                value={exerciseType}
                onValueChange={(value) => setValue("exercise_type", value as ExerciseType)}
              >
                <SelectTrigger id="exercise_type"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="strength">Fuerza</SelectItem>
                  <SelectItem value="cardio">Cardio</SelectItem>
                  <SelectItem value="mobility">Movilidad</SelectItem>
                  <SelectItem value="bodyweight">Peso corporal</SelectItem>
                  <SelectItem value="functional">Funcional</SelectItem>
                </SelectContent>
              </Select>
            </FormField>
            <FormField label="Dificultad" htmlFor="difficulty" error={errors.difficulty?.message}>
              <Select
                value={difficulty}
                onValueChange={(value) => setValue("difficulty", value as DifficultyLevel)}
              >
                <SelectTrigger id="difficulty"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="beginner">Principiante</SelectItem>
                  <SelectItem value="intermediate">Intermedio</SelectItem>
                  <SelectItem value="advanced">Avanzado</SelectItem>
                </SelectContent>
              </Select>
            </FormField>
            <FormField label="Equipamiento" htmlFor="equipment" hint="Separado por comas. Tocá una sugerencia para agregarla.">
              <Input id="equipment" list="equipment-options" placeholder="Ej: Barra, Mancuernas, Polea" {...register("equipment_text")} />
              <div className="flex flex-wrap gap-1 pt-1">
                {EQUIPMENT_OPTIONS.slice(0, 10).map((item) => {
                  const selected = parseCsv(equipmentText).some((v) => v.toLowerCase() === item.toLowerCase());
                  return (
                    <button
                      key={item}
                      type="button"
                      onClick={() => setValue("equipment_text", toggleCsvValue(equipmentText, item), { shouldDirty: true })}
                      className={`rounded-full border px-2 py-0.5 text-[10px] font-medium transition-colors ${
                        selected
                          ? "border-primary/40 bg-primary/15 text-primary"
                          : "border-white/[0.1] text-muted-foreground hover:text-foreground"
                      }`}
                    >
                      {item}
                    </button>
                  );
                })}
              </div>
            </FormField>
            <FormField label="Activo" htmlFor="is_active">
              <Select
                value={isActive ? "yes" : "no"}
                onValueChange={(value) => setValue("is_active", value === "yes")}
              >
                <SelectTrigger id="is_active"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="yes">Sí</SelectItem>
                  <SelectItem value="no">No</SelectItem>
                </SelectContent>
              </Select>
            </FormField>
          </div>

          <input type="hidden" {...register("media_path")} />
          <input type="hidden" {...register("media_type")} />
          <ExerciseMediaUpload
            mediaPath={mediaPath ?? ""}
            mediaType={mediaType ?? ""}
            onMediaChange={(value) => {
              setValue("media_path", value?.media_path ?? "", { shouldValidate: true });
              setValue("media_type", value?.media_type ?? "", { shouldValidate: true });
            }}
          />
          {errors.media_path?.message ? (
            <p className="text-sm text-destructive">{errors.media_path.message}</p>
          ) : null}
          {errors.media_type?.message ? (
            <p className="text-sm text-destructive">{errors.media_type.message}</p>
          ) : null}

          <FormField label="Descripción" htmlFor="description" error={errors.description?.message}>
            <textarea
              id="description"
              rows={2}
              className="flex w-full rounded-lg border border-input bg-card px-3 py-2 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              {...register("description")}
            />
          </FormField>
          <FormField label="Claves técnicas" htmlFor="technical_cues" error={errors.technical_cues?.message}>
            <textarea
              id="technical_cues"
              rows={2}
              className="flex w-full rounded-lg border border-input bg-card px-3 py-2 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              {...register("technical_cues")}
            />
          </FormField>

          <datalist id="muscle-groups">
            {MUSCLE_GROUPS.map((muscle) => (
              <option key={muscle} value={muscle} />
            ))}
          </datalist>
          <datalist id="equipment-options">
            {EQUIPMENT_OPTIONS.map((item) => (
              <option key={item} value={item} />
            ))}
          </datalist>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={isSubmitting}>
              Cancelar
            </Button>
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting ? <Loader2 className="animate-spin" /> : null}
              {exercise ? "Guardar cambios" : "Crear ejercicio"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}



