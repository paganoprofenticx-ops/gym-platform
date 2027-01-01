"use client";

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
import { saveMembershipAction } from "@/features/billing/actions";
import { isMonthlyPlan, nextCutoffDate } from "@/lib/billing/cutoff";
import { addDays, todayInTimeZone } from "@/lib/training/schedule";
import { membershipSchema, type MembershipInput } from "@/lib/validation/billing";
import type { BillingData } from "@/features/billing/queries";

export function MembershipForm({
  onOpenChange,
  students,
  plans,
  billingCutoffDay,
  defaultStudentId,
}: {
  onOpenChange: (open: boolean) => void;
  students: BillingData["students"];
  plans: BillingData["plans"];
  billingCutoffDay: number;
  defaultStudentId?: string;
}) {
  const today = todayInTimeZone();
  const activePlans = plans.filter((plan) => plan.is_active);
  const initialPlan = activePlans[0];
  const endDateFor = (start: string, durationDays: number) =>
    isMonthlyPlan(durationDays)
      ? nextCutoffDate(start, billingCutoffDay)
      : addDays(start, durationDays - 1);
  const {
    register,
    handleSubmit,
    control,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<MembershipInput>({
    resolver: zodResolver(membershipSchema) as Resolver<MembershipInput>,
    defaultValues: {
      student_id: defaultStudentId ?? "",
      plan_id: initialPlan?.id ?? "",
      start_date: today,
      end_date: endDateFor(today, initialPlan?.duration_days ?? 30),
      auto_renew: false,
    },
  });

  const studentId = useWatch({ control, name: "student_id" });
  const planId = useWatch({ control, name: "plan_id" });
  const startDate = useWatch({ control, name: "start_date" });
  const selectedPlan = activePlans.find((plan) => plan.id === planId);

  async function onSubmit(values: MembershipInput) {
    const result = await saveMembershipAction(values);
    if (!result.ok) {
      toast.error(result.error.message);
      return;
    }
    toast.success("Membresía guardada");
    onOpenChange(false);
  }

  return (
    <Dialog open onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Asignar membresía</DialogTitle>
          <DialogDescription>Alta manual de un plan para un alumno del gimnasio.</DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <FormField label="Alumno" htmlFor="membership-student" error={errors.student_id?.message}>
            <Select
              value={studentId}
              onValueChange={(value) => setValue("student_id", value, { shouldValidate: true })}
            >
              <SelectTrigger id="membership-student">
                <SelectValue placeholder="Seleccioná un alumno" />
              </SelectTrigger>
              <SelectContent>
                {students.map((student) => (
                  <SelectItem key={student.id} value={student.id}>
                    {student.first_name} {student.last_name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </FormField>
          <FormField label="Plan" htmlFor="membership-plan" error={errors.plan_id?.message}>
            <Select
              value={planId}
              onValueChange={(value) => {
                setValue("plan_id", value, { shouldValidate: true });
                const plan = activePlans.find((item) => item.id === value);
                if (plan) {
                  const start = startDate || today;
                  setValue("end_date", endDateFor(start, plan.duration_days), {
                    shouldValidate: true,
                  });
                }
              }}
            >
              <SelectTrigger id="membership-plan">
                <SelectValue placeholder="Seleccioná un plan" />
              </SelectTrigger>
              <SelectContent>
                {activePlans.map((plan) => (
                  <SelectItem key={plan.id} value={plan.id}>
                    {plan.name} · ${plan.price} / {plan.duration_days} días
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </FormField>
          <div className="grid grid-cols-2 gap-3">
            <FormField label="Inicio" htmlFor="membership-start" error={errors.start_date?.message}>
              <Input id="membership-start" type="date" {...register("start_date")} />
            </FormField>
            <FormField
              label="Vencimiento"
              htmlFor="membership-end"
              error={errors.end_date?.message}
              hint={selectedPlan ? `${selectedPlan.duration_days} días` : undefined}
            >
              <Input id="membership-end" type="date" {...register("end_date")} />
            </FormField>
          </div>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" {...register("auto_renew")} className="size-4 accent-primary" />
            Renovación automática habilitada
          </label>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancelar
            </Button>
            <Button type="submit" disabled={isSubmitting || !activePlans.length}>
              {isSubmitting ? <Loader2 className="animate-spin" /> : null}
              Guardar
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
