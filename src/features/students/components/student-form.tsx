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
import { saveStudentAction } from "@/features/students/actions";
import { studentSchema } from "@/lib/validation/gym";
import type { EntityStatus } from "@/types/database";

export type StudentFormValues = {
  first_name: string;
  last_name: string;
  dni: string;
  birth_date: string;
  phone: string;
  email: string;
  address: string;
  trainer_id: string;
  user_id: string;
  status: EntityStatus;
  notes: string;
};

type TrainerOption = { id: string; first_name: string; last_name: string };
type UserOption = { user_id: string; label: string };

const NONE = "__none__";

export function StudentForm({
  open,
  onOpenChange,
  student,
  trainers,
  users,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  student?: StudentFormValues & { id: string };
  trainers: TrainerOption[];
  users: UserOption[];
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
  } = useForm<StudentFormValues>({
    resolver: zodResolver(studentSchema) as Resolver<StudentFormValues>,
    defaultValues: {
      first_name: "",
      last_name: "",
      dni: "",
      birth_date: "",
      phone: "",
      email: "",
      address: "",
      trainer_id: "",
      user_id: "",
      status: "active",
      notes: "",
    },
  });

  const trainerId = useWatch({ control, name: "trainer_id" });
  const userId = useWatch({ control, name: "user_id" });
  const status = useWatch({ control, name: "status" });

  useEffect(() => {
    if (!open) return;
    reset(
      student ?? {
        first_name: "",
        last_name: "",
        dni: "",
        birth_date: "",
        phone: "",
        email: "",
        address: "",
        trainer_id: "",
        user_id: "",
        status: "active",
        notes: "",
      },
    );
  }, [student, reset, open]);

  async function onSubmit(values: StudentFormValues) {
    setServerError(null);
    const result = await saveStudentAction({
      ...values,
      ...(student ? { id: student.id } : {}),
    });
    if (!result.ok) {
      setServerError(result.error.message);
      return;
    }
    toast.success(student ? "Alumno actualizado" : "Alumno creado");
    onOpenChange(false);
    router.refresh();
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90dvh] max-w-2xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{student ? "Editar alumno" : "Nuevo alumno"}</DialogTitle>
          <DialogDescription>
            Los datos se guardan en el gimnasio activo y quedan sujetos a polÃ­ticas RLS.
          </DialogDescription>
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
            <FormField label="Fecha de nacimiento" htmlFor="birth_date" error={errors.birth_date?.message}>
              <Input id="birth_date" type="date" {...register("birth_date")} />
            </FormField>
            <FormField label="TelÃ©fono" htmlFor="phone" error={errors.phone?.message}>
              <Input id="phone" type="tel" placeholder="+54 9 11 ..." {...register("phone")} />
            </FormField>
            <FormField label="Correo electrÃ³nico" htmlFor="email" error={errors.email?.message}>
              <Input id="email" type="email" {...register("email")} />
            </FormField>
            <FormField label="Entrenador asignado" htmlFor="trainer_id" error={errors.trainer_id?.message}>
              <Select
                value={trainerId || NONE}
                onValueChange={(value) => setValue("trainer_id", value === NONE ? "" : value, { shouldDirty: true })}
              >
                <SelectTrigger id="trainer_id">
                  <SelectValue placeholder="Sin asignar" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={NONE}>Sin asignar</SelectItem>
                  {trainers.map((trainer) => (
                    <SelectItem key={trainer.id} value={trainer.id}>
                      {trainer.first_name} {trainer.last_name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </FormField>
            <FormField
              label="Usuario de la app"
              htmlFor="student_user_id"
              error={errors.user_id?.message}
              hint="Vincular a un usuario invitado con rol Alumno para que acceda a su rutina"
            >
              <Select
                value={userId || NONE}
                onValueChange={(value) => setValue("user_id", value === NONE ? "" : value, { shouldDirty: true })}
              >
                <SelectTrigger id="student_user_id">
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

          <FormField label="DirecciÃ³n" htmlFor="address" error={errors.address?.message}>
            <Input id="address" {...register("address")} />
          </FormField>
          <FormField label="Notas internas" htmlFor="notes" error={errors.notes?.message}>
            <textarea
              id="notes"
              rows={3}
              className="flex w-full rounded-lg border border-input bg-card px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              {...register("notes")}
            />
          </FormField>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={isSubmitting}>
              Cancelar
            </Button>
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting ? <Loader2 className="animate-spin" /> : null}
              {student ? "Guardar cambios" : "Crear alumno"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

