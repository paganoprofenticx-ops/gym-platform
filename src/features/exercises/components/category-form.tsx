"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useForm, type Resolver } from "react-hook-form";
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
import { FormField } from "@/components/shared/form-field";
import { saveCategoryAction } from "@/features/exercises/actions";
import { exerciseCategorySchema, type ExerciseCategoryInput } from "@/lib/validation/gym";

export function CategoryForm({
  open,
  onOpenChange,
  category,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  category?: ExerciseCategoryInput & { id: string };
}) {
  const router = useRouter();
  const [serverError, setServerError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<ExerciseCategoryInput>({
    resolver: zodResolver(exerciseCategorySchema) as Resolver<ExerciseCategoryInput>,
    defaultValues: { name: "", icon: "", sort_order: 0 },
  });

  useEffect(() => {
    if (open) reset(category ?? { name: "", icon: "", sort_order: 0 });
  }, [category, reset, open]);

  async function onSubmit(values: ExerciseCategoryInput) {
    setServerError(null);
    const result = await saveCategoryAction({
      ...values,
      ...(category ? { id: category.id } : {}),
    });
    if (!result.ok) {
      setServerError(result.error.message);
      return;
    }
    toast.success(category ? "CategorÃ­a actualizada" : "CategorÃ­a creada");
    onOpenChange(false);
    router.refresh();
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>{category ? "Editar categorÃ­a" : "Nueva categorÃ­a"}</DialogTitle>
          <DialogDescription>OrganizÃ¡ la biblioteca de ejercicios del gimnasio.</DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
          {serverError ? <p className="text-sm text-destructive" role="alert">{serverError}</p> : null}
          <FormField label="Nombre" htmlFor="category_name" error={errors.name?.message}>
            <Input id="category_name" {...register("name")} />
          </FormField>
          <FormField label="Ãcono" htmlFor="category_icon" error={errors.icon?.message}>
            <Input id="category_icon" placeholder="dumbbell, heart, activity..." {...register("icon")} />
          </FormField>
          <FormField label="Orden" htmlFor="sort_order" error={errors.sort_order?.message}>
            <Input id="sort_order" type="number" min={0} {...register("sort_order", { valueAsNumber: true })} />
          </FormField>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={isSubmitting}>
              Cancelar
            </Button>
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting ? <Loader2 className="animate-spin" /> : null}
              Guardar
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}


