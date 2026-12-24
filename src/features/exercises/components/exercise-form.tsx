"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useForm, useWatch, type Resolver } from "react-hook-form";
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
import { exerciseSchemaStrict } from "@/lib/validation/gym";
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

export function ExerciseForm({
  open,
  onOpenChange,
  exercise,
  categories,
  gymId,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  exercise?: ExerciseFormValues & { id: string };
  categories: CategoryOption[];
  gymId: string;
}) {
  const router = useRouter();
  const [serverError, setServerError] = useState<string | null>(null);
  const {
    control,
    register,
    handleSubmit,
    reset,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<ExerciseFormValues>({
    resolver: zodResolver(exerciseSchemaStrict) as unknown as Resolver<ExerciseFormValues>,
    defaultValues: DEFAULT_VALUES,
  });

  const categoryId = useWatch({ control, name: "category_id" });
  const exerciseType = useWatch({ control, name: "exercise_type" });
  const difficulty = useWatch({ control, name: "difficulty" });
  const mediaPath = useWatch({ control, name: "media_path" });
  const mediaType = useWatch({ control, name: "media_type" });
  const isActive = useWatch({ control, name: "is_active" });

  useEffect(() => {
    if (open) reset(exercise ?? DEFAULT_VALUES);
  }, [exercise, reset, open]);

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
            <FormField label="Nombre" htmlFor="exercise_name" error={errors.name?.message}>
              <Input id="exercise_name" {...register("name")} />
            </FormField>
            <FormField label="Categoría" htmlFor="category_id" error={errors.category_id?.message}>
              <Select
                value={categoryId || NONE}
                onValueChange={(value) => setValue("category_id", value === NONE ? "" : value)}
              >
                <SelectTrigger id="category_id">
                  <SelectValue placeholder="Sin categorÃ­a" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={NONE}>Sin categorÃ­a</SelectItem>
                  {categories.map((category) => (
                    <SelectItem key={category.id} value={category.id}>
                      {category.name}
                      {category.gym_id ? "" : " (base)"}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </FormField>
            <FormField label="Músculo principal" htmlFor="primary_muscle" error={errors.primary_muscle?.message}>
              <Input id="primary_muscle" placeholder="Pecho, Espalda, CuÃ¡driceps..." {...register("primary_muscle")} />
            </FormField>
            <FormField label="MÃºsculos secundarios" htmlFor="secondary_muscles" hint="Separados por comas">
              <Input id="secondary_muscles" {...register("secondary_muscles_text")} />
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
            <FormField label="Equipamiento" htmlFor="equipment" hint="Separado por comas">
              <Input id="equipment" placeholder="Barra, Mancuernas, Polea" {...register("equipment_text")} />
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
            gymId={gymId}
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



