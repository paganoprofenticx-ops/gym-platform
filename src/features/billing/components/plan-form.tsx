"use client";

import { useState } from "react";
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
import { saveMembershipPlanAction } from "@/features/billing/actions";
import { membershipPlanSchema, type MembershipPlanInput } from "@/lib/validation/billing";
import type { BillingPlan } from "@/features/billing/queries";

export function PlanForm({
  onOpenChange,
  plan,
}: {
  onOpenChange: (open: boolean) => void;
  plan?: BillingPlan | null;
}) {
  const [benefitsText, setBenefitsText] = useState(() => plan?.benefits.join("\n") ?? "");
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<MembershipPlanInput>({
    resolver: zodResolver(membershipPlanSchema) as Resolver<MembershipPlanInput>,
    defaultValues: {
      name: plan?.name ?? "",
      description: plan?.description ?? "",
      price: plan?.price ?? 0,
      duration_days: plan?.duration_days ?? 30,
      training_frequency: plan?.training_frequency ?? null,
      benefits: plan?.benefits ?? [],
      is_active: plan?.is_active ?? true,
    },
  });

  async function onSubmit(values: MembershipPlanInput) {
    const result = await saveMembershipPlanAction({
      ...values,
      benefits: benefitsText
        .split("\n")
        .map((line) => line.trim())
        .filter(Boolean),
      id: plan?.id,
    });
    if (!result.ok) {
      if (result.error.fieldErrors) {
        for (const [field, messages] of Object.entries(result.error.fieldErrors)) {
          setError(field as keyof MembershipPlanInput, { message: messages[0] });
        }
      }
      toast.error(result.error.message);
      return;
    }
    toast.success(plan ? "Plan actualizado" : "Plan creado");
    onOpenChange(false);
  }

  return (
    <Dialog open onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>{plan ? "Editar plan" : "Nuevo plan"}</DialogTitle>
          <DialogDescription>Definí precio en ARS, duración y beneficios.</DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <FormField label="Nombre" htmlFor="plan-name" error={errors.name?.message}>
            <Input id="plan-name" placeholder="Mensual completo" {...register("name")} />
          </FormField>
          <div className="grid grid-cols-2 gap-3">
            <FormField label="Precio (ARS)" htmlFor="plan-price" error={errors.price?.message}>
              <Input id="plan-price" type="number" step="0.01" min="0" {...register("price", { valueAsNumber: true })} />
            </FormField>
            <FormField
              label="Duración (días)"
              htmlFor="plan-days"
              error={errors.duration_days?.message}
            >
              <Input
                id="plan-days"
                type="number"
                min="1"
                {...register("duration_days", { valueAsNumber: true })}
              />
            </FormField>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <FormField
              label="Frecuencia semanal"
              htmlFor="plan-frequency"
              error={errors.training_frequency?.message}
              hint="Opcional, de 1 a 7 días"
            >
              <Input
                id="plan-frequency"
                type="number"
                min="1"
                max="7"
                {...register("training_frequency", {
                  setValueAs: (value) => (value === "" || value == null ? null : Number(value)),
                })}
              />
            </FormField>
            <FormField label="Estado" htmlFor="plan-active">
              <select
                id="plan-active"
                className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-xs"
                {...register("is_active", { setValueAs: (value) => value === "true" })}
              >
                <option value="true">Activo</option>
                <option value="false">Inactivo</option>
              </select>
            </FormField>
          </div>
          <FormField label="Descripción" htmlFor="plan-description" error={errors.description?.message}>
            <Input id="plan-description" placeholder="Acceso libre a sala y clases" {...register("description")} />
          </FormField>
          <FormField
            label="Beneficios (uno por línea)"
            htmlFor="plan-benefits"
            hint="Se muestran al alumno al elegir plan"
          >
            <textarea
              id="plan-benefits"
              rows={3}
              value={benefitsText}
              onChange={(event) => setBenefitsText(event.target.value)}
              className="flex w-full rounded-md border border-input bg-transparent px-3 py-2 text-sm shadow-xs"
              placeholder={"Acceso a musculación\nClases grupales"}
            />
          </FormField>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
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
