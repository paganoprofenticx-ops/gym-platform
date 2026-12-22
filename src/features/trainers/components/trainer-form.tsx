"use client";

import { useState } from "react";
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
import { saveTrainerAction } from "@/features/trainers/actions";
import { trainerSchema } from "@/lib/validation/gym";
import type { EntityStatus } from "@/types/database";

export type TrainerFormValues = {
  first_name: string;
  last_name: string;
  dni: string;
  phone: string;
  email: string;
  specialties: string[];
  bio: string;
  user_id: string;
  status: EntityStatus;
  hired_at: string;
};

type UserOption = { user_id: string; label: string };
const NONE = "__none__";

const DEFAULT_VALUES: TrainerFormValues = {
  first_name: "",
  last_name: "",
  dni: "",
  phone: "",
  email: "",
  specialties: [],
  bio: "",
  user_id: "",
  status: "active",
  hired_at: "",
};

export function TrainerForm(props: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  trainer?: TrainerFormValues & { id: string };
  users: UserOption[];
}) {
  // Remount al abrir o cambiar de entrenador para inicializar el formulario sin efectos.
  return (
    <TrainerFormContent
      key={`${props.open ? "open" : "closed"}-${props.trainer?.id ?? "new"}`}
      {...props}
    />
  );
}

function TrainerFormContent({
  open,
  onOpenChange,
  trainer,
  users,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  trainer?: TrainerFormValues & { id: string };
  users: UserOption[];
}) {
  const router = useRouter();
  const initialValues = trainer ?? DEFAULT_VALUES;
  const [serverError, setServerError] = useState<string | null>(null);
  const [specialtiesText, setSpecialtiesText] = useState(initialValues.specialties.join(", "));
  const {
    control,
    register,
    handleSubmit,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<TrainerFormValues>({
    resolver: zodResolver(trainerSchema) as Resolver<TrainerFormValues>,
    defaultValues: initialValues,
  });

  const status = useWatch({ control, name: "status" });
  const userId = useWatch({ control, name: "user_id" });

  async function onSubmit(values: TrainerFormValues) {
    setServerError(null);
    const result = await saveTrainerAction({
      ...values,
      specialties: specialtiesText
        .split(",")
        .map((item) => item.trim())
        .filter(Boolean),
      ...(trainer ? { id: trainer.id } : {}),
    });
    if (!result.ok) {
      setServerError(result.error.message);
      return;
    }
    toast.success(trainer ? "Entrenador actualizado" : "Entrenador creado");
    onOpenChange(false);
    router.refresh();
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90dvh] max-w-2xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{trainer ? "Editar entrenador" : "Nuevo entrenador"}</DialogTitle>
          <DialogDescription>Alta y vinculaciÃ³n con el equipo del gimnasio.</DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
          {serverError ? <p className="text-sm text-destructive" role="alert">{serverError}</p> : null}

          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Nombre" htmlFor="first_name" error={errors.first_name?.message}>
              <Input id="first_name" autoComplete="given-name" {...register("first_name")} />
            </FormField>
            <FormField label="Apellido" htmlFor="last_name" error={errors.last_name?.message}>
              <Input id="last_name" autoComplete="family-name" {...register("last_name")} />
            </FormField>
            <FormField label="DNI" htmlFor="dni" error={errors.dni?.message}>
              <Input id="dni" inputMode="numeric" {...register("dni")} />
            </FormField>
            <FormField label="TelÃ©fono" htmlFor="phone" error={errors.phone?.message}>
              <Input id="phone" type="tel" {...register("phone")} />
            </FormField>
            <FormField label="Correo electrÃ³nico" htmlFor="email" error={errors.email?.message}>
              <Input id="email" type="email" {...register("email")} />
            </FormField>
            <FormField label="Fecha de ingreso" htmlFor="hired_at" error={errors.hired_at?.message}>
              <Input id="hired_at" type="date" {...register("hired_at")} />
            </FormField>
            <FormField label="Usuario de la app" htmlFor="trainer_user_id" error={errors.user_id?.message}>
              <Select
                value={userId || NONE}
                onValueChange={(value) => setValue("user_id", value === NONE ? "" : value, { shouldDirty: true })}
              >
                <SelectTrigger id="trainer_user_id">
                  <SelectValue placeholder="Sin vincular" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={NONE}>Sin vincular</SelectItem>
                  {users.map((user) => (
                    <SelectItem key={user.user_id} value={user.user_id}>
                      {user.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </FormField>
            <FormField label="Estado" htmlFor="status" error={errors.status?.message}>
              <Select
                value={status}
                onValueChange={(value) => setValue("status", value as EntityStatus, { shouldDirty: true })}
              >
                <SelectTrigger id="status">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="active">Activo</SelectItem>
                  <SelectItem value="inactive">Inactivo</SelectItem>
                  <SelectItem value="suspended">Suspendido</SelectItem>
                </SelectContent>
              </Select>
            </FormField>
          </div>

          <FormField
            label="Especialidades"
            htmlFor="specialties"
            hint="Separalas con comas (ej.: Fuerza, Hipertrofia, Funcional)"
          >
            <Input
              id="specialties"
              value={specialtiesText}
              onChange={(event) => setSpecialtiesText(event.target.value)}
              placeholder="Fuerza, Hipertrofia, Movilidad"
            />
          </FormField>
          <FormField label="Bio" htmlFor="bio" error={errors.bio?.message}>
            <textarea
              id="bio"
              rows={3}
              className="flex w-full rounded-lg border border-input bg-card px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              {...register("bio")}
            />
          </FormField>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={isSubmitting}>
              Cancelar
            </Button>
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting ? <Loader2 className="animate-spin" /> : null}
              {trainer ? "Guardar cambios" : "Crear entrenador"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

